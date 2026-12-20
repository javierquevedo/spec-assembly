import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync, symlinkSync, statSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inspect, snapshot } from './git.mjs';

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
}

function fixture(t) {
  const original = process.cwd();
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'factory-git-')));
  const root = join(temp, 'repo');
  mkdirSync(root);
  t.after(() => {
    process.chdir(original);
    rmSync(temp, { recursive: true, force: true });
  });
  git(root, 'init', '-b', 'feature/example');
  git(root, 'config', 'user.name', 'Factory Test');
  git(root, 'config', 'user.email', 'factory@example.invalid');
  git(root, 'config', 'core.filemode', 'true');
  git(root, 'config', 'core.autocrlf', 'false');
  git(root, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(root, 'initial.txt'), 'original\n');
  writeFileSync(join(root, 'deleted.txt'), 'delete me\n');
  writeFileSync(join(root, '.gitignore'), '*.log\n');
  mkdirSync(join(root, 'nested'));
  writeFileSync(join(root, 'nested', 'original.txt'), 'nested\n');
  git(root, 'add', '.');
  git(root, 'commit', '-m', 'Initial fixture');
  process.chdir(root);
  return { root, temp };
}

test('inspect resolves the worktree and branch without writing to the index', t => {
  const { root } = fixture(t);
  const index = join(root, '.git', 'index');
  const originalIndex = readFileSync(index);
  const originalMtime = statSync(index).mtimeMs;
  writeFileSync(join(root, 'initial.txt'), 'edited\n');
  process.chdir(join(root, 'nested'));
  assert.deepEqual(inspect(), {
    root, gitDir: join(root, '.git'), branch: 'feature/example',
    head: git(root, 'rev-parse', 'HEAD'), dirty: true,
  });
  assert.deepEqual(snapshot().changed, ['initial.txt']);
  assert.deepEqual(readFileSync(index), originalIndex);
  assert.equal(statSync(index).mtimeMs, originalMtime);
});

test('digest binds worktree bytes and is stable when the same files are staged or unstaged', t => {
  const { root } = fixture(t);
  const clean = snapshot();
  assert.equal(clean.dirty, false);
  assert.deepEqual(clean.changed, []);
  writeFileSync(join(root, 'initial.txt'), 'edited\n');
  rmSync(join(root, 'deleted.txt'));
  const unusual = '-new\nfile.txt';
  writeFileSync(join(root, unusual), Buffer.from([0, 255, 17]));
  writeFileSync(join(root, 'ignore.log'), 'ignored');
  const edited = snapshot();
  const changed = [unusual, 'deleted.txt', 'initial.txt'];
  assert.notEqual(edited.digest, clean.digest);
  assert.deepEqual(edited.changed, changed);
  assert.deepEqual(edited.unstaged, changed);
  assert.deepEqual(edited.staged, []);
  git(root, 'add', '-A');
  const staged = snapshot();
  assert.equal(staged.digest, edited.digest);
  assert.deepEqual(staged.changed, changed);
  assert.deepEqual(staged.staged, changed);
  assert.deepEqual(staged.unstaged, []);
  writeFileSync(join(root, 'initial.txt'), 'modified again\n');
  const mixed = snapshot();
  assert.notEqual(mixed.digest, staged.digest);
  assert.deepEqual(mixed.staged, changed);
  assert.deepEqual(mixed.unstaged, ['initial.txt']);
  writeFileSync(join(root, 'initial.txt'), 'edited\n');
  git(root, 'reset', 'HEAD', '--', '.');
  assert.equal(snapshot().digest, edited.digest);
});

test('staging an intermediate value that is absent from the worktree leaves the content digest unchanged', t => {
  const { root } = fixture(t);
  const clean = snapshot();
  writeFileSync(join(root, 'initial.txt'), 'transient edit\n');
  git(root, 'add', 'initial.txt');
  writeFileSync(join(root, 'initial.txt'), 'original\n');
  writeFileSync(join(root, 'temporary.txt'), 'new file\n');
  git(root, 'add', 'temporary.txt');
  rmSync(join(root, 'temporary.txt'));
  const mixed = snapshot();
  assert.equal(mixed.digest, clean.digest);
  assert.deepEqual(mixed.staged, ['initial.txt', 'temporary.txt']);
  assert.deepEqual(mixed.unstaged, ['initial.txt', 'temporary.txt']);
});

test('digest includes executable modes and symlink targets without following the links', t => {
  const { root, temp } = fixture(t);
  const regularFile = join(root, 'initial.txt');
  const clean = snapshot();
  chmodSync(regularFile, 0o755);
  const executable = snapshot();
  assert.notEqual(executable.digest, clean.digest);
  git(root, 'add', 'initial.txt');
  assert.equal(snapshot().digest, executable.digest);
  const external = join(temp, 'outside.txt');
  writeFileSync(external, 'outside content');
  const link = join(root, 'link');
  symlinkSync(external, link);
  const linked = snapshot();
  assert.notEqual(linked.digest, executable.digest);
  writeFileSync(external, 'outside content changed');
  assert.equal(snapshot().digest, linked.digest);
  git(root, 'add', 'link');
  assert.equal(snapshot().digest, linked.digest);
  rmSync(link);
  symlinkSync('initial.txt', link);
  assert.notEqual(snapshot().digest, linked.digest);
});

test('tracked children replaced by a symlink ancestor are treated as deleted', t => {
  const { root, temp } = fixture(t);
  const external = join(temp, 'outside-dir');
  mkdirSync(external);
  const externalFile = join(external, 'original.txt');
  writeFileSync(externalFile, 'outside content');
  rmSync(join(root, 'nested'), { recursive: true });
  symlinkSync(external, join(root, 'nested'));
  const changed = snapshot();
  assert.deepEqual(changed.changed, ['nested', 'nested/original.txt']);
  writeFileSync(externalFile, 'outside content changed');
  assert.equal(snapshot().digest, changed.digest);
  git(root, 'add', '-A');
  assert.equal(snapshot().digest, changed.digest);
});

test('linked worktrees resolve their own Git directory and detached HEAD', t => {
  const { root, temp } = fixture(t);
  const original = snapshot();
  const linked = join(temp, 'linked');
  git(root, 'worktree', 'add', '--detach', linked);
  process.chdir(linked);
  const result = snapshot();
  assert.equal(result.root, linked);
  assert.equal(result.branch, '');
  assert.equal(result.head, original.head);
  assert.equal(result.gitDir, git(linked, 'rev-parse', '--absolute-git-dir'));
  assert.notEqual(result.gitDir, original.gitDir);
  assert.equal(result.digest, original.digest);
});

test('rejects hidden index paths and unsupported nested repositories', t => {
  const { root } = fixture(t);
  git(root, 'update-index', '--assume-unchanged', 'initial.txt');
  assert.throws(snapshot, /Unsupported index entry/);
  git(root, 'update-index', '--no-assume-unchanged', 'initial.txt');
  mkdirSync(join(root, 'embedded'));
  git(join(root, 'embedded'), 'init');
  writeFileSync(join(root, 'embedded', 'file.txt'), 'embedded');
  assert.throws(snapshot, /Unsupported Git path/);
});

test('a staged deletion cannot hide a retained ignored file', t => {
  const { root } = fixture(t);
  writeFileSync(join(root, '.gitignore'), 'initial.txt\n');
  git(root, 'add', '.gitignore');
  git(root, 'rm', '--cached', 'initial.txt');
  assert.deepEqual(snapshot().unstaged, ['initial.txt']);
});
