import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';
import * as prettier from 'prettier';

const wrapper = fileURLToPath(new URL('./fallow.mjs', import.meta.url));
const args = process.argv.slice(2);
const baselinePath = '.prettier-baseline.json';
const normalize = (text) => text.replace(/\r\n/g, '\n');
const digest = (text) => createHash('sha256').update(normalize(text)).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', ...options });
}

function audit(extraArgs, capture = false) {
  const result = spawnSync(process.execPath, [wrapper, 'audit', ...extraArgs], {
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return { status: result.status ?? 2, stdout: result.stdout };
}

function explicitBase() {
  if (args.length === 0) return process.env.FALLOW_AUDIT_BASE;
  // Preserve all other direct Fallow options without changing their comparison mode.
  return /^(?:--base|--changed-since)(?:=| )([^ ]+)$/.exec(args.join(' '))?.[1];
}

function readBase(base, file) {
  return git(['show', base + ':' + file]);
}

function sameFormatter(base) {
  const configFiles = ['.prettierrc.json', '.prettierignore', '.fallowrc.json'];
  if (!configFiles.every((file) => normalize(readBase(base, file)) === normalize(readFileSync(file, 'utf8')))) {
    return false;
  }
  const oldPackage = JSON.parse(readBase(base, 'package.json'));
  const currentPackage = readJson('package.json');
  const pin = oldPackage.devDependencies.prettier;
  const oldLock = JSON.parse(readBase(base, 'package-lock.json'));
  const currentLock = readJson('package-lock.json');
  const lockKey = 'node_modules/prettier';
  return (
    [pin, currentPackage.devDependencies.prettier, oldLock.packages[lockKey].version].every(
      (version) => version === prettier.version,
    ) && JSON.stringify(oldLock.packages[lockKey]) === JSON.stringify(currentLock.packages[lockKey])
  );
}

function retiredFingerprints(base) {
  const previous = JSON.parse(readBase(base, baselinePath));
  const current = readJson(baselinePath);
  if (Object.keys(current).some((file) => previous[file] !== current[file])) {
    throw new Error('Prettier baseline additions or changed fingerprints prevent normalized comparison');
  }
  return Object.entries(previous).filter(([file]) => !Object.hasOwn(current, file));
}

function validRelativePath(file) {
  return typeof file === 'string' && !isAbsolute(file) && !file.split(/[\\/]/).includes('..');
}

function insideRoot(file) {
  const resolved = relative(realpathSync('.'), realpathSync(file));
  return !isAbsolute(resolved) && !resolved.split(sep).includes('..');
}

function regularFile(file) {
  if (!validRelativePath(file)) throw new Error('Invalid baseline path: ' + file);
  if (!existsSync(file)) return false;
  return lstatSync(file).isFile() && insideRoot(file);
}

function verifiedBaseFile(base, file, fingerprint) {
  const entry = git(['--literal-pathspecs', 'ls-tree', '-z', base, '--', file]);
  const mode = /^(100644|100755) blob [0-9a-f]{40}\t/.exec(entry)?.[1];
  if (!mode) return null;
  const original = readBase(base, file);
  if (digest(original) !== fingerprint) throw new Error('Base fingerprint mismatch: ' + file);
  return { file, mode, original };
}

async function optionsFor(file, config) {
  const { ignored, inferredParser } = await prettier.getFileInfo(file, { ignorePath: '.prettierignore' });
  return ignored || !inferredParser ? null : { ...config, filepath: file };
}

async function formatCandidate(candidate, config) {
  const { file, mode, original } = candidate;
  const options = await optionsFor(file, config);
  if (!options) return null;
  if (!(await prettier.check(normalize(readFileSync(file, 'utf8')), options))) return null;
  const formatted = await prettier.format(normalize(original), options);
  return formatted !== normalize(original) ? { file, mode, formatted } : null;
}

async function formattedBaseFiles(base) {
  if (!sameFormatter(base)) return [];
  const config = readJson('.prettierrc.json');
  const candidates = retiredFingerprints(base)
    .filter(([file]) => regularFile(file))
    .map(([file, fingerprint]) => verifiedBaseFile(base, file, fingerprint))
    .filter(Boolean);
  return (await Promise.all(candidates.map((candidate) => formatCandidate(candidate, config)))).filter(Boolean);
}

function matchesFields(actual, expected) {
  return Object.entries(expected).every(([key, value]) => actual?.[key] === value);
}

function rawCategoriesMatch(report, base) {
  return (
    matchesFields(report, { kind: 'audit', schema_version: 15, verdict: 'fail', base_ref: base }) &&
    matchesFields(report.gate_outcomes['audit-verdict'], { status: 'fail', enforced: true }) &&
    matchesFields(report.attribution, {
      gate: 'new-only',
      worsened: 'error',
      dead_code_introduced: 0,
      styling_introduced: 0,
      diff_risk_introduced: 0,
    })
  );
}

function otherGateFailed(report) {
  return Object.entries(report.gate_outcomes ?? {}).some(
    ([key, gate]) => key !== 'audit-verdict' && gate.status === 'fail',
  );
}

function findingsInFormattedFiles(report, files) {
  const eligible = new Set(files.map(({ file }) => file));
  const complexity = report.complexity.findings;
  const clones = report.duplication.clone_groups;
  const changedComplexity = complexity.filter(({ attribution }) => ['introduced', 'worsened'].includes(attribution));
  const introducedClones = clones.filter(({ introduced }) => introduced === true);
  return (
    changedComplexity.length + introducedClones.length > 0 &&
    changedComplexity.every(({ path }) => eligible.has(path)) &&
    introducedClones.every(({ instances }) => instances.some(({ file }) => eligible.has(file)))
  );
}

export function mayCompareFormattedBase(report, base, files) {
  // Other new audit categories must still fail on the original PR base.
  return rawCategoriesMatch(report, base) && !otherGateFailed(report) && findingsInFormattedFiles(report, files);
}

function createFormattedBase(base, files) {
  // A private temporary index preserves the real index, worktree and all branch refs.
  // Git objects are local and unreferenced; no commit is added to the working branch.
  const directory = mkdtempSync(join(tmpdir(), 'indoorstats-audit-'));
  const index = join(directory, 'index');
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    git(['read-tree', base], { env });
    for (const { file, mode, formatted } of files) {
      const blob = git(['hash-object', '-w', '--no-filters', '--stdin'], { env, input: formatted }).trim();
      git(['update-index', '--cacheinfo', mode, blob, file], { env });
    }
    const tree = git(['write-tree'], { env }).trim();
    const date = git(['show', '-s', '--format=%cI', base]).trim();
    return git(
      ['-c', 'commit.gpgsign=false', 'commit-tree', tree, '-p', base, '-m', 'Ephemeral formatted audit base'],
      {
        env: {
          ...env,
          GIT_AUTHOR_NAME: 'IndoorStats Audit',
          GIT_AUTHOR_EMAIL: 'audit@localhost',
          GIT_COMMITTER_NAME: 'IndoorStats Audit',
          GIT_COMMITTER_EMAIL: 'audit@localhost',
          GIT_AUTHOR_DATE: date,
          GIT_COMMITTER_DATE: date,
        },
      },
    ).trim();
  } finally {
    rmSync(index, { force: true });
    rmSync(index + '.lock', { force: true });
    rmdirSync(directory);
  }
}

function originalFailureMatches(base, files) {
  const evidence = audit(args.concat('--format', 'json'), true);
  return evidence.status === 1 && mayCompareFormattedBase(JSON.parse(evidence.stdout), base, files);
}

async function retryWithFormattedBase() {
  const ref = explicitBase();
  if (!ref) return 1;
  const base = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim();
  const files = await formattedBaseFiles(base);
  if (!files.length) return 1;

  // The original audit is never hidden. Require a machine-readable verdict before
  // attributing an otherwise failing audit to format-baseline retirement.
  if (!originalFailureMatches(base, files)) return 1;

  const formattedBase = createFormattedBase(base, files);
  console.log('Fallow: original PR base ' + base);
  console.log('Fallow: normalized comparison base ' + formattedBase);
  console.log('Fallow: formatted only retired baseline files: ' + files.map(({ file }) => file).join(', '));
  // All original rules and severities remain active on this equivalent base.
  return audit(['--base', formattedBase]).status;
}

async function main() {
  const raw = audit(args);
  return raw.status === 1 ? retryWithFormattedBase() : raw.status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error('Fallow audit normalization failed:', error.message);
    process.exitCode = 2;
  }
}
