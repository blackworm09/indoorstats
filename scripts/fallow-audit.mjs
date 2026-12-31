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
  return (
    rawCategoriesMatch(report, base) &&
    report.attribution.styling_introduced === 0 &&
    !otherGateFailed(report) &&
    findingsInFormattedFiles(report, files)
  );
}

// IDS-167: only Git-detected moves from the former flat src/ layout. Never
// copy working content into the comparison tree, even for an edited rename.
export function sourceMoves(raw) {
  const moves = new Map();
  for (const row of raw.split('\n')) {
    const match =
      /^:100644 100644 ([a-f0-9]{40}) [a-f0-9]{40} R\d{3}\tsrc\/([\w-]+\.(?:tsx?|css))\t(src\/(?:[\w-]+\/)+\2)$/.exec(
        row,
      );
    if (match) moves.set(match[3], { old: 'src/' + match[2], blob: match[1] });
  }
  return moves;
}

export function movedFindings(report, base, moves) {
  if (!rawCategoriesMatch(report, base) || otherGateFailed(report) || report.attribution.duplication_introduced !== 0)
    return [];
  const { findings, styling_findings: styles = [] } = report.complexity;
  const changed = findings.filter((f) => f.attribution === 'introduced' || f.attribution === 'worsened');
  const added = styles.filter((f) => f.introduced);
  const counts = report.attribution;
  if (
    changed.length !== counts.complexity_introduced + counts.complexity_worsened ||
    added.length !== counts.styling_introduced
  )
    return [];
  const paths = [...new Set([...changed, ...added].map((f) => f.path))];
  return paths.every((path) => moves.has(path)) ? paths : [];
}

function relocateBase(base, env, report) {
  git(['add', '--intent-to-add', '--', 'src'], { env });
  const moves = sourceMoves(git(['diff', '--raw', '--no-abbrev', '--find-renames=50%', base, '--', 'src'], { env }));
  const paths = movedFindings(report, base, moves);
  if (!paths.length) return false;
  git(['read-tree', base], { env });
  const entries = paths.flatMap((path) => {
    const { old, blob } = moves.get(path);
    return ['0 ' + '0'.repeat(40) + '\t' + old, '100644 ' + blob + '\t' + path];
  });
  git(['update-index', '--index-info'], { env, input: entries.join('\n') + '\n' });
  console.log('Fallow: moved original base blobs to ' + paths.join(', '));
  return true;
}

function createComparisonBase(base, prepare) {
  // A private temporary index preserves the real index, worktree and all branch refs.
  // Git objects are local and unreferenced; no commit is added to the working branch.
  const directory = mkdtempSync(join(tmpdir(), 'indoorstats-audit-'));
  const index = join(directory, 'index');
  const env = { ...process.env, GIT_INDEX_FILE: index };
  try {
    git(['read-tree', base], { env });
    if (!prepare(env)) return null;
    const tree = git(['write-tree'], { env }).trim();
    const date = git(['show', '-s', '--format=%cI', base]).trim();
    return git(
      ['-c', 'commit.gpgsign=false', 'commit-tree', tree, '-p', base, '-m', 'Ephemeral normalized audit base'],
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

function prepareComparison(base, files, report, env) {
  if (!files.length) return relocateBase(base, env, report);
  if (!mayCompareFormattedBase(report, base, files)) return false;
  for (const { file, mode, formatted } of files) {
    const blob = git(['hash-object', '-w', '--no-filters', '--stdin'], { env, input: formatted }).trim();
    git(['update-index', '--cacheinfo', mode, blob, file], { env });
  }
  console.log('Fallow: formatted only retired baseline files: ' + files.map(({ file }) => file).join(', '));
  return true;
}

async function retryWithNormalizedBase() {
  const ref = explicitBase();
  if (!ref) return 1;
  const base = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim();
  const files = await formattedBaseFiles(base);
  const evidence = audit(['--base', base, '--format', 'json'], true);
  if (evidence.status !== 1) return 1;
  const report = JSON.parse(evidence.stdout);
  const comparison = createComparisonBase(base, (env) => prepareComparison(base, files, report, env));
  if (!comparison) return 1;
  console.log('Fallow: original PR base ' + base);
  console.log('Fallow: normalized comparison base ' + comparison);
  // All original rules and severities remain active on this equivalent base.
  return audit(['--base', comparison]).status;
}

async function main() {
  const raw = audit(args);
  return raw.status === 1 ? retryWithNormalizedBase() : raw.status;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error('Fallow audit normalization failed:', error.message);
    process.exitCode = 2;
  }
}
