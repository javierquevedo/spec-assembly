import { randomUUID } from 'node:crypto';
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

function runPaths(gitDir, id) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) {
    throw new Error('Invalid run ID');
  }
  const directory = join(gitDir, 'factory-runs');
  return {
    directory,
    statePath: join(directory, `${id}.json`),
    lockPath: join(directory, `${id}.lock`),
  };
}

export function load(gitDir, id, validate) {
  const { statePath } = runPaths(gitDir, id);
  let content;
  try {
    content = readFileSync(statePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }

  let state;
  try {
    state = JSON.parse(content);
  } catch {
    throw new Error(`Run ${id} contains invalid JSON`);
  }
  validate(state);
  return state;
}

function replaceState(statePath, state) {
  const temporaryPath = `${statePath}.${randomUUID()}.tmp`;
  const content = `${JSON.stringify(state, null, 2)}\n`;
  const descriptor = openSync(temporaryPath, 'wx', 0o600);
  try {
    try {
      writeFileSync(descriptor, content);
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    renameSync(temporaryPath, statePath);
  } catch (error) {
    unlinkSync(temporaryPath);
    throw error;
  }
}

export async function update(gitDir, id, validate, fn, { reset = false } = {}) {
  const { directory, statePath, lockPath } = runPaths(gitDir, id);
  try {
    mkdirSync(directory, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }

  let descriptor;
  try {
    descriptor = openSync(lockPath, 'wx', 0o600);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw new Error(`Run ${id} is locked (${lockPath}). Retry when the update finishes. If interrupted, inspect the lock and remove it only after confirming its owner exited.`);
  }

  try {
    try {
      writeFileSync(descriptor, `${process.pid}\n`);
    } finally {
      closeSync(descriptor);
    }
    const next = await fn(reset ? null : load(gitDir, id, validate));
    validate(next);
    replaceState(statePath, next);
    return next;
  } finally {
    unlinkSync(lockPath);
  }
}
