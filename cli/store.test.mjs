import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { load, update } from './store.mjs';

const validate = (state) => {
  assert.equal(state?.version, 1, 'Invalid version');
  assert.equal(typeof state.count, 'number', 'Invalid count');
};
const initial = { version: 1, count: 0 };
const moduleUrl = new URL('./store.mjs', import.meta.url).href;

function fixture(t) {
  const path = mkdtempSync(join(tmpdir(), 'factory-store-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function childScript(script) {
  return `import { load, update } from ${JSON.stringify(moduleUrl)};
    const [gitDir, id] = process.argv.slice(1);
    const validate = ${validate.toString()};
    import assert from 'node:assert/strict';
    ${script}`;
}

test('missing runs and malformed IDs do not create storage', async (t) => {
  const gitDir = fixture(t);
  assert.equal(load(gitDir, 'division', validate), null);
  for (const id of ['', '.', '../run', 'a/b', 'a\\b', 'UPPER', 'two words', 'a'.repeat(65), null, ['run']]) {
    assert.throws(() => load(gitDir, id, validate), /Invalid run ID/);
    await assert.rejects(update(gitDir, id, validate, () => initial), /Invalid run ID/);
  }
  assert.deepEqual(readdirSync(gitDir), []);
});

test('updates validate, persist and recover in a fresh process', async (t) => {
  const gitDir = fixture(t);
  const id = 'a'.repeat(64);
  assert.deepEqual(await update(gitDir, id, validate, (current) => {
    assert.equal(current, null);
    return initial;
  }), initial);
  const script = childScript(`const next = await update(gitDir, id, validate, current => ({ ...current, count: current.count + 1 })); console.log(next.count);`);
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', script, gitDir, id], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), '1');
  assert.deepEqual(load(gitDir, id, validate), { version: 1, count: 1 });
  assert.deepEqual(readdirSync(join(gitDir, 'factory-runs')), [`${id}.json`]);
});

test('failed updates and corrupt state preserve on-disk contents', async (t) => {
  const gitDir = fixture(t);
  await update(gitDir, 'division', validate, () => initial);
  const statePath = join(gitDir, 'factory-runs', 'division.json');
  const original = readFileSync(statePath, 'utf8');
  await assert.rejects(update(gitDir, 'division', validate, (current) => {
    current.count = 5;
    throw new Error('interrupted');
  }), /interrupted/);
  await assert.rejects(update(gitDir, 'division', validate, () => ({ version: 2 })), /Invalid version/);
  assert.equal(readFileSync(statePath, 'utf8'), original);
  for (const [content, error] of [['{', /invalid JSON/], ['{"version":2}', /Invalid version/]]) {
    writeFileSync(statePath, content);
    assert.throws(() => load(gitDir, 'division', validate), error);
    await assert.rejects(update(gitDir, 'division', validate, () => initial), error);
    assert.equal(readFileSync(statePath, 'utf8'), content);
  }
  assert.deepEqual(readdirSync(join(gitDir, 'factory-runs')), ['division.json']);
});

test('updates fail fast under the same run lock and isolate other runs', async (t) => {
  const gitDir = fixture(t);
  await update(gitDir, 'division', validate, () => initial);
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const first = update(gitDir, 'division', validate, async (current) => {
    await gate;
    return { ...current, count: 1 };
  });
  try {
    assert.deepEqual(load(gitDir, 'division', validate), initial);
    await assert.rejects(update(gitDir, 'division', validate, () => initial), /is locked/);
    await update(gitDir, 'clock', validate, () => initial);
  } finally {
    release();
    await first;
  }
  assert.deepEqual(load(gitDir, 'division', validate), { version: 1, count: 1 });
  assert.deepEqual(load(gitDir, 'clock', validate), initial);
});

test('an interrupted writer leaves readable state and an explicit recovery lock', { timeout: 5000 }, async (t) => {
  const gitDir = fixture(t);
  await update(gitDir, 'division', validate, () => initial);
  const script = childScript(`await update(gitDir, id, validate, async () => {
    console.log('locked');
    await new Promise(resolve => setTimeout(resolve, 60000));
  });`);
  const child = spawn(process.execPath, ['--input-type=module', '--eval', script, gitDir, 'division'], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill('SIGKILL'));
  const exited = once(child, 'exit');
  await Promise.race([
    once(child.stdout, 'data'),
    exited.then(() => { throw new Error('Writer exited before locking'); }),
  ]);
  assert.equal(load(gitDir, 'division', validate).count, 0);
  await assert.rejects(update(gitDir, 'division', validate, () => initial), /is locked/);
  child.kill('SIGKILL');
  await exited;

  const directory = join(gitDir, 'factory-runs');
  const lockPath = join(directory, 'division.lock');
  assert.equal(readFileSync(lockPath, 'utf8').trim(), String(child.pid));
  // Simulate a process interrupted after starting its temporary write.
  const orphanPath = join(directory, 'division.json.interrupted.tmp');
  writeFileSync(orphanPath, '{');
  assert.deepEqual(load(gitDir, 'division', validate), initial);
  await assert.rejects(update(gitDir, 'division', validate, () => initial), /is locked/);
  unlinkSync(lockPath);
  await update(gitDir, 'division', validate, () => ({ version: 1, count: 2 }));
  assert.deepEqual(load(gitDir, 'division', validate), { version: 1, count: 2 });
  assert.equal(existsSync(orphanPath), true);
});

test('linked worktrees keep independent runs with the same ID', async (t) => {
  const root = fixture(t);
  const main = join(root, 'main');
  const linked = join(root, 'linked');
  function git(args) {
    const result = spawnSync('git', args, { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  git(['init', main]);
  git(['-C', main, '-c', 'user.name=Factory Test', '-c', 'user.email=test@example.com', 'commit', '--allow-empty', '-m', 'Initial']);
  git(['-C', main, 'worktree', 'add', '--detach', linked, 'HEAD']);
  const mainGitDir = git(['-C', main, 'rev-parse', '--absolute-git-dir']);
  const linkedGitDir = git(['-C', linked, 'rev-parse', '--absolute-git-dir']);
  await update(mainGitDir, 'division', validate, () => initial);
  assert.equal(load(linkedGitDir, 'division', validate), null);
  await update(linkedGitDir, 'division', validate, () => ({ version: 1, count: 3 }));
  assert.equal(load(mainGitDir, 'division', validate).count, 0);
  assert.equal(load(linkedGitDir, 'division', validate).count, 3);
});
