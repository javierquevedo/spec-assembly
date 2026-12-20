import { createHash, randomUUID } from 'node:crypto'
import { posix } from 'node:path'

export class Blocked extends Error {}
export function requireInput(ok, message = 'Invalid run or arguments') {
  if (!ok) throw new Error(message)
}
export function gate(ok, message) {
  if (!ok) throw new Blocked(message)
}

const name = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/
const hash = /^[a-f0-9]{64}$/
const revisions = ['design', 'plan']
const validList = (items, valid) => Array.isArray(items) && items.length === new Set(items).size &&
  items.every(x => typeof x === 'string' && valid(x))
const safePath = p => p && !/[\x00-\x1f]/.test(p) && !posix.isAbsolute(p) &&
  !p.split('/').some(part => ['.', '..', '', '.git'].includes(part))
const token = s => typeof s === 'string' && name.test(s)
const count = (x, max) => Number.isInteger(x) && x >= 0 && x <= max
export const manual = id => /^AC[0-9]+$/.test(id)

export function validate(r) {
  requireInput(r?.version === 1 && typeof r.id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(r.id)
    && r.branch === 'feature/' + r.id && typeof r.base === 'string' && /^[a-f0-9]{40,64}$/.test(r.base)
    && ['fast','standard','full','critical'].includes(r.mode) && token(r.owner)
    && validList(r.paths, safePath) && Number.isSafeInteger(r.epoch) && r.epoch >= 0,
    'Invalid state header, scope or version')
  for (const key of revisions) {
    const d = r[key]
    requireInput(token(d?.revision) && ['pending','approved','exempt'].includes(d.decision)
      && (d.decision !== 'exempt' || token(d.reason)), 'Invalid approval')
  }
  requireInput(Array.isArray(r.checks) && r.checks.length && validList(r.checks.map(c => c.id), token),
    'Declare distinct required checks')
  for (const c of r.checks) {
    requireInput(['pending','running','passed','failed','blocked'].includes(c.status)
      && count(c.repairs, 2) && count(c.retries, 1)
      && (c.status === 'pending' || (typeof c.key === 'string' && hash.test(c.key)))
      && (c.status !== 'running' || (token(c.attempt) && Number.isSafeInteger(c.pid) && c.pid > 0))
      && (c.status !== 'passed' || !manual(c.id) || token(c.reference)), 'Invalid check state')
  }
}

export function init(repo, id, options) {
  gate(repo.branch === 'feature/' + id, 'Use the matching feature/<id> branch')
  const decision = revision => ({ revision, decision: 'pending' })
  return {
    version: 1, id, branch: repo.branch, base: repo.head, mode: options.mode,
    owner: options.owner ?? 'coordinator', epoch: 0, paths: [],
    design: decision(options.design), plan: decision(options.plan),
    checks: (options.require ?? '').split(',').map(id => ({ id, status:'pending', retries:0, repairs:0 }))
  }
}

export function fingerprint(r, repo) {
  return createHash('sha256').update(JSON.stringify([repo.branch, repo.head, repo.digest,
    r.mode, r.epoch, r.design, r.plan, r.paths, r.checks.map(c => c.id)])).digest('hex')
}

function context(r, repo) {
  gate(r.branch === repo.branch && r.base === repo.head,
    'Branch or HEAD changed. Reconcile local and remote publication state before continuing')
}
function approved(r) {
  for (const key of revisions) gate(r[key].decision !== 'pending', 'Confirm ' + r[key].revision)
}
function live(c) {
  if (c.status !== 'running') return false
  try { process.kill(c.pid, 0); return true } catch (e) { return e.code !== 'ESRCH' }
}
function next(c) {
  if (c.status === 'blocked') return 'Resolve prerequisite for ' + c.id
  if (c.status === 'running') return (live(c) ? 'Wait for ' : 'Interrupted, rerun ') + c.id
  if (c.status === 'failed') return c.repairs === 2 ? 'Independent diagnosis required for ' + c.id : 'Diagnose ' + c.id
  return (manual(c.id) ? 'Record manual evidence for ' : 'Verify ') + c.id
}
export function report(r, repo) {
  const key = fingerprint(r, repo)
  const checks = r.checks.map(c => ({...c, status: c.status === 'passed' && c.key !== key ? 'stale' : c.status}))
  let reason
  try {
    context(r, repo)
    approved(r)
    gate(r.paths.length, 'Record the reviewed scope')
    const missing = checks.find(c => c.status === 'blocked' || c.status === 'running') ??
      checks.find(c => c.status !== 'passed')
    if (missing) throw new Blocked(next(missing))
    gate(repo.staged.length && !repo.unstaged.length, 'Stage reviewed files and resolve remaining changes')
    gate(repo.staged.every(p => r.paths.includes(p)), 'Staged changes outside reviewed scope')
  } catch (e) {
    if (!(e instanceof Blocked)) throw e
    reason = e.message
  }
  return {id:r.id, branch:r.branch, base:r.base, paths:r.paths, owner:r.owner, mode:r.mode, design:r.design, plan:r.plan, checks,
    ready:!reason, next:reason ?? 'READY FOR REVIEW • publication permissions still apply'}
}

export function change(r, repo, args, automatic = false) {
  context(r, repo)
  gate(!r.checks.some(live), 'A check is still running')
  const [action, target, value, ref] = args
  if (action === 'scope') {
    const paths = args.slice(1).sort()
    requireInput(paths.length && validList(paths, safePath), 'Expected exact relative paths')
    if (JSON.stringify(paths) !== JSON.stringify(r.paths)) {
      r.paths = paths
      r.epoch++
    }
    return
  }
  if (['approve','revise','exempt'].includes(action)) {
    requireInput(revisions.includes(target) && token(value) && args.length === (action === 'exempt' ? 4 : 3))
    const d = r[target]
    if (action === 'revise') {
      requireInput(value !== d.revision)
      r[target] = {revision:value, decision:'pending'}
      r.epoch++
    } else {
      gate(value === d.revision && d.decision === 'pending', 'Confirm the current pending revision')
      d.decision = action === 'approve' ? 'approved' : 'exempt'
      if (action === 'exempt') d.reason = ref
    }
    return
  }
  approved(r)
  gate(r.paths.length, 'Record the reviewed scope first')
  const c = r.checks.find(c => c.id === target)
  requireInput(c, 'Unknown required check')
  if (action === 'block' || action === 'resolve') {
    requireInput(args.length === 2)
    if (action === 'block') {
      gate(c.status !== 'blocked' && (c.status !== 'failed' || c.repairs < 2), next(c))
      c.status = 'blocked'
      c.key = fingerprint(r, repo)
    } else {
      gate(c.status === 'blocked', 'No blocked prerequisite')
      c.status = 'pending'
    }
    return
  }
  gate(!r.checks.some(item => item.status === 'blocked'), 'Resolve blocked prerequisites first')
  if (action === 'repair' || action === 'retry') {
    requireInput(args.length === 2)
    gate(c.status === 'failed' && c.repairs < 2, next(c))
    if (action === 'retry') {
      gate(c.retries === 0, 'Transient retry already used')
      c.retries++
    } else c.repairs++
    c.status = 'pending'
    return
  }
  gate(!['failed','blocked'].includes(c.status), next(c))
  c.key = fingerprint(r, repo)
  if (automatic) {
    requireInput(!manual(target), 'Manual evidence required')
    Object.assign(c, {status:'running', attempt:randomUUID(), pid:process.pid})
    return c.attempt
  }
  requireInput(action === 'manual' && manual(target) && args.length === 4 &&
    ['passed','failed'].includes(value) && token(ref), 'Expected manual AC<number> passed|failed reference')
  Object.assign(c, {status:value, reference:ref})
}
