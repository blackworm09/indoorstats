import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { preflight } from '../../scripts/dev-preflight.mjs';

let root: string;
let base: string;

function git(...args: string[]) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function commit() {
  git(
    '-c',
    'user.name=Toolkit Test',
    '-c',
    'user.email=toolkit-test@localhost',
    'commit',
    '--no-gpg-sign',
    '-m',
    'fixture',
  );
}

function args(...allowed: string[]) {
  return [
    '--branch',
    'ids-210/fixture',
    '--base',
    base,
    '--head',
    git('rev-parse', 'HEAD'),
    ...allowed.flatMap((path) => ['--allow', path]),
  ];
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'indoorstats-preflight-'));
  git('init', '--template=', '--initial-branch=main');
  git('config', 'core.hooksPath', join(root, 'no-hooks'));
  git('remote', 'add', 'origin', 'https://github.com/blackworm09/indoorstats.git');
  writeFileSync(join(root, 'old.txt'), 'fixture\n');
  git('add', 'old.txt');
  commit();
  base = git('rev-parse', 'HEAD');
  git('switch', '-c', 'ids-210/fixture');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('developer preflight', () => {
  it('accepts a clean, expected worktree and reports the verified revision', () => {
    expect(preflight(args(), root)).toMatchObject({
      gate: 'pass',
      base,
      head: base,
      changes: { committed: [], staged: [], unstaged: [], untracked: [] },
      unexpected: [],
    });
  });

  it('includes both rename paths, staged and unstaged changes, and untracked files', () => {
    git('mv', 'old.txt', 'new.txt');
    commit();
    writeFileSync(join(root, 'staged.txt'), 'staged');
    git('add', 'staged.txt');
    writeFileSync(join(root, 'new.txt'), 'unstaged');
    writeFileSync(join(root, 'untracked.txt'), 'untracked');
    const allowed = ['old.txt', 'new.txt', 'staged.txt', 'untracked.txt'];
    expect(preflight(args(...allowed), root)).toMatchObject({
      gate: 'pass',
      changes: {
        committed: ['new.txt', 'old.txt'],
        staged: ['staged.txt'],
        unstaged: ['new.txt'],
        untracked: ['untracked.txt'],
      },
    });
    expect(preflight(args('new.txt', 'staged.txt'), root)).toMatchObject({
      gate: 'blocked',
      unexpected: ['old.txt', 'untracked.txt'],
    });
  });

  it('rejects a wrong branch, head, base and unsafe paths', () => {
    expect(() => preflight([...args(), '--branch', 'ids-210/other'], root)).toThrow('Unexpected branch');
    expect(() => preflight([...args(), '--head', '0'.repeat(40)], root)).toThrow('Unexpected HEAD');
    expect(() => preflight([...args(), '--base', '0'.repeat(40)], root)).toThrow();
    expect(() => preflight(args('../outside'), root)).toThrow('repository-relative');
  });

  it('rejects a wrong origin and hidden index changes', () => {
    git('update-index', '--assume-unchanged', 'old.txt');
    expect(() => preflight(args(), root)).toThrow('assume-unchanged');
    git('update-index', '--no-assume-unchanged', 'old.txt');
    git('remote', 'set-url', 'origin', 'https://github.com/another/repo.git');
    expect(() => preflight(args(), root)).toThrow('Unexpected origin');
  });
});
