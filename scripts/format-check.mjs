import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import * as prettier from 'prettier';
import process from 'node:process';
import console from 'node:console';

const baselinePath = '.prettier-baseline.json';
const config = JSON.parse(readFileSync('.prettierrc.json', 'utf8'));
const normalize = (text) => text.replace(/\r\n/g, '\n');
const fingerprint = (text) => createHash('sha256').update(normalize(text)).digest('hex');

function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  });
  return [...new Set(output.split('\0').filter(Boolean))].sort();
}

async function canFormat(file) {
  const { ignored, inferredParser } = await prettier.getFileInfo(file, { ignorePath: '.prettierignore' });
  return !ignored && Boolean(inferredParser);
}

async function inspect(file) {
  if (!(await canFormat(file))) return null;
  const text = normalize(readFileSync(file, 'utf8'));
  if (await prettier.check(text, { ...config, filepath: file })) return null;
  return [file, fingerprint(text)];
}

function readBaseFile(base, file) {
  const result = spawnSync('git', ['show', base + ':' + file], { encoding: 'utf8' });
  return result.status === 0 ? result.stdout : null;
}

function baselineChanges(base, baseline) {
  if (!base) return [];
  if (!/^[0-9a-f]{40}$/i.test(base)) throw new Error('FORMAT_BASE must be a full Git commit SHA');
  const previous = readBaseFile(base, baselinePath);
  if (previous !== null) {
    const accepted = JSON.parse(previous);
    return Object.keys(baseline).filter((file) => accepted[file] !== baseline[file]);
  }
  // The initial inventory may only accept unchanged content present on its base.
  return Object.keys(baseline).filter((file) => {
    const original = readBaseFile(base, file);
    return original === null || fingerprint(original) !== baseline[file];
  });
}

const findings = Object.fromEntries(
  (
    await Promise.all(
      trackedFiles()
        .filter((file) => existsSync(file) && lstatSync(file).isFile())
        .map(inspect),
    )
  ).filter(Boolean),
);
if (process.argv.includes('--inventory')) {
  console.log(JSON.stringify(findings, null, 2));
} else {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
  const introduced = Object.keys(findings).filter((file) => findings[file] !== baseline[file]);
  const stale = Object.keys(baseline).filter((file) => !Object.hasOwn(findings, file));
  const addedBaseline = baselineChanges(process.env.FORMAT_BASE, baseline);

  for (const file of introduced) console.error('Format required:', file);
  for (const file of stale) console.error('Remove stale format baseline entry:', file);
  for (const file of addedBaseline) console.error('New or changed baseline entry rejected:', file);

  console.log(
    'Prettier: ' +
      Object.keys(findings).length +
      ' current formatting findings, ' +
      introduced.length +
      ' introduced or changed.',
  );
  if (introduced.length || stale.length || addedBaseline.length) process.exitCode = 1;
}
