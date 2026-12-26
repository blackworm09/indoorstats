import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const help =
  'node scripts/dev-preflight.mjs --branch <branch> --base <SHA> --head <SHA> [--allow <file> ...]\n' +
  'Run at the worktree root. Supply the verified base, expected head and exact authorized paths. Output is local Git scope evidence only.';

function git(cwd, args) {
  try {
    return execFileSync('git', ['-c', 'core.fsmonitor=false', ...args], {
      cwd,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    throw new Error('Git check failed: ' + args[0]);
  }
}

function paths(text) {
  return text.split('\0').filter(Boolean).sort();
}

function validPath(path) {
  return (
    path &&
    !isAbsolute(path) &&
    !path.includes('\\') &&
    !/^[A-Za-z]:/.test(path) &&
    path.split('/').every((part) => part && part !== '.' && part !== '..')
  );
}

function argumentsFor(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      branch: { type: 'string' },
      base: { type: 'string' },
      head: { type: 'string' },
      allow: { type: 'string', multiple: true, default: [] },
    },
  });
  assert(values.branch && values.branch !== 'main', 'An expected non-main branch is required');
  assert(/^[a-f0-9]{40}$/i.test(values.base ?? ''), 'A full base commit SHA is required');
  assert(/^[a-f0-9]{40}$/i.test(values.head ?? ''), 'A full head commit SHA is required');
  assert(values.allow.every(validPath), 'Allowed paths must be exact repository-relative file paths');
  return values;
}

function verifyHead(cwd, expected) {
  assert(git(cwd, ['symbolic-ref', '--short', 'HEAD']).trim() === expected.branch, 'Unexpected branch');
  assert(git(cwd, ['rev-parse', 'HEAD']).trim() === expected.head.toLowerCase(), 'Unexpected HEAD');
}

function verifyRepository(cwd, expected) {
  assert(
    !['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'].some((key) => process.env[key]),
    'Git environment redirects the repository or index',
  );
  assert(
    realpathSync(git(cwd, ['rev-parse', '--show-toplevel']).trim()) === realpathSync(cwd),
    'Run at the worktree root',
  );
  const origin = git(cwd, ['remote', 'get-url', 'origin']).trim();
  assert(
    /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)blackworm09\/indoorstats(?:\.git)?$/i.test(
      origin,
    ),
    'Unexpected origin repository',
  );
  verifyHead(cwd, expected);
  assert(
    git(cwd, ['rev-parse', '--verify', expected.base + '^{commit}']).trim() === expected.base.toLowerCase(),
    'Unexpected base commit',
  );
  git(cwd, ['merge-base', '--is-ancestor', expected.base, expected.head]);
}

function verifyGitState(cwd) {
  const operations = [
    'MERGE_HEAD',
    'CHERRY_PICK_HEAD',
    'REVERT_HEAD',
    'REBASE_HEAD',
    'rebase-merge',
    'rebase-apply',
    'sequencer',
    'BISECT_LOG',
    'index.lock',
  ];
  const operationPaths = git(cwd, ['rev-parse', ...operations.flatMap((operation) => ['--git-path', operation])])
    .trimEnd()
    .split('\n');
  for (const [index, path] of operationPaths.entries()) {
    assert(!existsSync(resolve(cwd, path.trimEnd())), 'Git operation in progress: ' + operations[index]);
  }
  assert(!git(cwd, ['ls-files', '--unmerged', '-z']), 'Unmerged entries');
  assert(
    !paths(git(cwd, ['ls-files', '-v', '-z'])).some((entry) => /^[a-zS] /.test(entry)),
    'Index contains assume-unchanged or skip-worktree entries',
  );
}

function changedFiles(cwd, expected) {
  const diff = ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--ignore-submodules=none'];
  return {
    committed: paths(git(cwd, [...diff, expected.base, expected.head, '--'])),
    staged: paths(git(cwd, [...diff, '--cached', '--'])),
    unstaged: paths(git(cwd, [...diff, '--'])),
    untracked: paths(git(cwd, ['ls-files', '--others', '--exclude-standard', '-z'])),
  };
}

export function preflight(argv, cwd = process.cwd()) {
  const expected = argumentsFor(argv);
  verifyRepository(cwd, expected);
  verifyGitState(cwd);
  const changes = changedFiles(cwd, expected);
  const allowed = new Set(expected.allow);
  const unexpected = [...new Set(Object.values(changes).flat())].filter((path) => !allowed.has(path)).sort();
  verifyHead(cwd, expected);
  return {
    gate: unexpected.length ? 'blocked' : 'pass',
    repo: 'blackworm09/indoorstats',
    branch: expected.branch,
    base: expected.base,
    head: expected.head,
    changes,
    unexpected,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (process.argv.length === 3 && process.argv[2] === '--help') {
    console.log(help);
  } else {
    try {
      const result = preflight(process.argv.slice(2));
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.gate === 'pass' ? 0 : 2;
    } catch (error) {
      console.log(JSON.stringify({ gate: 'blocked', reason: error.message }));
      process.exitCode = 2;
    }
  }
}
