import { spawnSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { snapshot } from './git.mjs'

const policyPath = '.spec-assembly/impact.json'
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const full = reason => ({scope:'full', reason, checks:['full']})
const validId = id => typeof id === 'string' && id !== 'full' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(id)
const validPath = path => typeof path === 'string' && !/[\x00-\x1f\\]/.test(path) &&
  !path.replace(/\/$/, '').split('/').some(part => ['', '.', '..', '.git'].includes(part))
const validList = (items, valid) => Array.isArray(items) && items.every(valid)

function git(root, args) {
  const result = spawnSync('git', [
    '--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', ...args,
  ], {cwd:root, maxBuffer:64 * 1024 * 1024})
  if (result.status !== 0 || result.error) throw new Error('Git query failed')
  return decoder.decode(result.stdout)
}

function changedPaths(repo, base) {
  const target = git(repo.root, ['rev-parse', '--verify', '--end-of-options', `${base}^{commit}`]).trim()
  const ancestor = git(repo.root, ['merge-base', '--all', target, repo.head]).trim()
  if (!/^[0-9a-f]{40,64}$/.test(ancestor)) throw new Error('Ambiguous merge base')
  // Disable rename detection so both the source and destination appear.
  const output = git(repo.root, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff',
    '--ignore-submodules=none', ancestor, repo.head, '--'])
  if (output && !output.endsWith('\0')) throw new Error('Invalid Git paths')
  const committed = output ? output.slice(0, -1).split('\0') : []
  return new Set([...committed, ...repo.changed])
}

function loadPolicy(root) {
  const filename = join(root, policyPath)
  if (!lstatSync(join(root, '.spec-assembly')).isDirectory() || !lstatSync(filename).isFile()) {
    throw new Error('Unsupported policy file')
  }
  const policy = JSON.parse(decoder.decode(readFileSync(filename)))
  if (policy?.version !== 1 || !validList(policy.mandatory, validId) ||
    !Array.isArray(policy.rules) || !policy.rules.length || !policy.rules.every(rule =>
      validList(rule?.paths, validPath) && rule.paths.length &&
      validList(rule.checks, validId) && rule.checks.length)) throw new Error('Invalid policy')
  return policy
}

export function impact(base) {
  if (!base) return full('missing base')
  let repo, paths
  try {
    repo = snapshot()
    paths = changedPaths(repo, base)
  } catch {
    return full('invalid base or ambiguous Git changes')
  }
  if (paths.has(policyPath) || paths.has('.spec-assembly')) return full('policy changed')
  if (!paths.size) return full('no changes')
  let policy
  try {
    // Ignored local files must not silently supply a policy.
    git(repo.root, ['ls-files', '--error-unmatch', '--', policyPath])
    policy = loadPolicy(repo.root)
  } catch {
    return full('missing or invalid policy')
  }
  const checks = new Set(policy.mandatory)
  for (const path of paths) {
    if (!validPath(path) || path.endsWith('/')) return full('ambiguous path')
    const matches = policy.rules.filter(rule => rule.paths.some(pattern =>
      pattern.endsWith('/') ? path.startsWith(pattern) : path === pattern))
    if (!matches.length) return full('unmatched path')
    for (const rule of matches) for (const check of rule.checks) checks.add(check)
  }
  return {scope:'focused', reason:'matched policy', checks:[...checks].sort()}
}
