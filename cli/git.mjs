import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { constants, lstatSync, openSync, closeSync, fstatSync, readFileSync, readlinkSync } from 'node:fs';
import { isAbsolute, join, sep } from 'node:path';

// Keep Git from refreshing the index on read-only status queries or invoking a
// configured filesystem monitor. Paths are read as NUL-separated UTF-8 records.
function git(args, cwd = process.cwd(), allowDetached = false) {
  const result = spawnSync('git', [
    '--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', ...args,
  ], { cwd, maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (allowDetached && result.status === 1) return null;
  if (result.status !== 0) {
    throw new Error(`Git ${args[0]} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout;
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function line(output) {
  const value = decoder.decode(output);
  if (!value.endsWith('\n')) throw new Error('Invalid Git response');
  return value.slice(0, -1);
}

function records(output) {
  if (!output.length) return [];
  const value = decoder.decode(output);
  if (!value.endsWith('\0')) throw new Error('Invalid Git path response');
  return value.slice(0, -1).split('\0');
}

function repository() {
  const root = line(git(['rev-parse', '--show-toplevel']));
  const gitDir = line(git(['rev-parse', '--absolute-git-dir'], root));
  if (!isAbsolute(root) || !isAbsolute(gitDir)) throw new Error('Invalid Git directory');
  const ref = git(['symbolic-ref', '--quiet', 'HEAD'], root, true);
  const branch = ref === null ? '' : line(ref);
  if (branch && !branch.startsWith('refs/heads/')) throw new Error('Unsupported HEAD reference');
  const head = line(git(['rev-parse', '--verify', 'HEAD^{commit}'], root));
  return { root, gitDir, branch: branch.slice('refs/heads/'.length), head };
}

function status(root) {
  return records(git(['-c', 'core.filemode=true', 'status', '--porcelain=v1', '-z', '--untracked-files=all',
    '--no-renames', '--ignore-submodules=none'], root));
}

export function inspect() {
  const repo = repository();
  return { ...repo, dirty: status(repo.root).length > 0 };
}

function validatePath(path) {
  if (isAbsolute(path) || (sep !== '/' && path.includes('\\')) ||
    path.split('/').some(part => part === '' || part === '.' || part === '..')) {
    throw new Error(`Unsupported Git path: ${JSON.stringify(path)}`);
  }
  return path;
}

function statusPaths(entries, root) {
  const changed = new Set();
  const staged = new Set();
  const unstaged = new Set();
  for (const entry of entries) {
    const code = entry.slice(0, 2);
    if (entry[2] !== ' ' || !/^(\?\?|[ MADT][ MADT])$/.test(code) || code === '  ') {
      throw new Error(`Unsupported Git status: ${JSON.stringify(code)}`);
    }
    const path = validatePath(entry.slice(3));
    changed.add(path);
    if (code === '??') {
      unstaged.add(path);
    } else {
      if (code[0] !== ' ') staged.add(path);
      // An ignored copy left behind by rm --cached still affected verification.
      if (code[1] !== ' ' || (code[0] === 'D' && worktreeEntry(root, path))) unstaged.add(path);
    }
  }
  return {
    changed: [...changed].sort(),
    staged: [...staged].sort(),
    unstaged: [...unstaged].sort(),
  };
}

function trackedPaths(root, head) {
  const paths = new Set();
  for (const entry of records(git(['ls-tree', '-r', '-z', head], root))) {
    const tab = entry.indexOf('\t');
    if (!/^(100644|100755|120000) blob [0-9a-f]+$/.test(entry.slice(0, tab))) {
      throw new Error('Unsupported tracked file type');
    }
    paths.add(validatePath(entry.slice(tab + 1)));
  }
  for (const entry of records(git(['ls-files', '-v', '--stage', '-z'], root))) {
    const tab = entry.indexOf('\t');
    if (!/^H (100644|100755|120000) [0-9a-f]+ 0$/.test(entry.slice(0, tab))) {
      throw new Error('Unsupported index entry (conflict, hidden path or file type)');
    }
    paths.add(validatePath(entry.slice(tab + 1)));
  }
  return paths;
}

function statIfPresent(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

// Never follow a symlink ancestor. If a directory has been replaced by a file
// or a symlink its former children are absent from this worktree.
function worktreeEntry(root, path) {
  const parts = path.split('/');
  let filename = root;
  for (const part of parts.slice(0, -1)) {
    filename = join(filename, part);
    if (!statIfPresent(filename)?.isDirectory()) return null;
  }
  filename = join(filename, parts.at(-1));
  const stat = statIfPresent(filename);
  if (!stat || stat.isDirectory()) return null;
  return { filename, stat };
}

function readRegularFile(filename, stat) {
  const fd = openSync(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const before = fstatSync(fd);
    if (!before.isFile() || before.ino !== stat.ino || before.dev !== stat.dev) {
      throw new Error('Worktree path changed while taking snapshot');
    }
    const contents = readFileSync(fd);
    const after = fstatSync(fd);
    if (before.mode !== stat.mode || before.mtimeMs !== stat.mtimeMs || before.ctimeMs !== stat.ctimeMs ||
      before.mode !== after.mode || before.size !== after.size ||
      before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
      throw new Error('Worktree file changed while taking snapshot');
    }
    return contents;
  } finally {
    closeSync(fd);
  }
}

function digest(root, paths) {
  const hash = createHash('sha256');
  for (const path of [...paths].sort()) {
    const entry = worktreeEntry(root, path);
    if (!entry) continue;
    const { filename, stat } = entry;
    let contents;
    let type;
    if (stat.isSymbolicLink()) {
      contents = readlinkSync(filename, { encoding: 'buffer' });
      type = 'symlink';
    } else if (stat.isFile()) {
      contents = readRegularFile(filename, stat);
      type = 'file';
    } else {
      throw new Error(`Unsupported worktree file type: ${JSON.stringify(path)}`);
    }
    // Frame paths and bytes to avoid ambiguous concatenation. Hash the actual
    // worktree, so staging the same content does not invalidate verification.
    hash.update(JSON.stringify([path, type, stat.mode & 0o7777, contents.length]));
    hash.update('\0');
    hash.update(contents);
  }
  return hash.digest('hex');
}

export function snapshot() {
  const repo = repository();
  const entries = status(repo.root);
  const paths = statusPaths(entries, repo.root);
  const files = trackedPaths(repo.root, repo.head);
  for (const path of paths.changed) files.add(path);
  return { ...repo, dirty: entries.length > 0, digest: digest(repo.root, files), ...paths };
}
