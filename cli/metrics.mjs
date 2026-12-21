import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { load, update } from './store.mjs'
import { requireInput } from './run.mjs'

const empty = () => ({ version:1, runs:[], ci:[], lessons:[] })
const disabled = () => process.env.SPEC_ASSEMBLY_METRICS === 'off'

function validate(db) {
  requireInput(db?.version === 1 && [db.runs,db.ci,db.lessons].every(Array.isArray) &&
    [undefined,true,false].includes(db.disabled), 'Invalid metrics history')
}

function directory(write = false) {
  const root = execFileSync('git', ['rev-parse','--path-format=absolute','--git-common-dir'],
    {encoding:'utf8'}).trimEnd()
  const path = join(root, 'spec-assembly')
  if (write) mkdirSync(path, {mode:0o700, recursive:true})
  for (const dir of [path,join(path,'factory-runs')]) {
    const stat = lstatSync(dir, {throwIfNoEntry:false})
    requireInput(!stat || stat.isDirectory(), 'Invalid metrics directory')
  }
  const stat = lstatSync(join(path,'factory-runs','history.json'), {throwIfNoEntry:false})
  requireInput(!stat || stat.isFile(), 'Invalid metrics file')
  return path
}

export function history() {
  return load(directory(), 'history', validate) ?? empty()
}

// Share summaries across worktrees, never the operational run or its approvals.
export async function edit(fn, control = false) {
  const dir = directory(true)
  for (let i=0;;i++) {
    try {
      return await update(dir, 'history', validate, previous => {
        const db = previous ?? empty()
        if (!control && db.disabled) return db
        fn(db)
        return db
      })
    } catch (error) {
      if (i >= 10 || !error.message.startsWith('Run history is locked')) throw error
      await delay(15 + i * 5)
    }
  }
}

export function runId(gitDir, id) {
  requireInput(typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(id),
    'Specify a run with --id or use its feature branch')
  return createHash('sha256').update(gitDir + '\0' + id).digest('hex')
}

export function start(db, id, mode) {
  requireInput(['fast','standard','full','critical'].includes(mode), 'Invalid mode')
  const existing = db.runs.find(r => r.id === id)
  if (existing) {
    requireInput(existing.mode === mode && !existing.finished, 'Use a distinct run ID')
    return existing
  }
  const run = {id, mode, created:Date.now(), attempts:[]}
  db.runs.push(run)
  return run
}

// An optional measurement failure must never change operational outcomes.
export async function observe(repo, state, event = {}) {
  if (disabled()) return
  try {
    if (history().disabled) return
    const id = runId(repo.gitDir, state.id)
    await edit(db => {
      const row = start(db, id, state.mode)
      // A late start cannot establish total duration for earlier checks.
      if (event.initialized) row.fromInit = true
      if (!row.fromInit) row.incomplete = true
      for (const field of ['retries','repairs']) {
        row[field] = state.checks.reduce((sum,c) => sum + c[field], 0)
      }
      if (!event.attempt) return
      const old = row.attempts.find(a => a.id === event.attempt)
      if (event.status === 'running') {
        if (old) return
        // Only one live check is allowed by the run state machine.
        for (const prior of row.attempts) {
          if (prior.status === 'running') prior.status = 'interrupted'
        }
        row.attempts.push({id:event.attempt,status:'running'})
      } else {
        if (!old) row.incomplete = true
        const attempt = old ?? {id:event.attempt}
        if (!old) row.attempts.push(attempt)
        attempt.status = event.status
        attempt.durationMs = event.durationMs
      }
    })
  } catch {
    console.error('Optional metrics unavailable. Verification is unaffected.')
  }
}

export function integer(value, min = 0) {
  const n = Number(value)
  requireInput(typeof value === 'string' && /^\d+$/.test(value) && Number.isSafeInteger(n) && n >= min,
    'Invalid numeric measurement')
  return n
}

function agentUsage(value, tokens) {
  let rows
  try { rows = JSON.parse(value) } catch { throw new Error('Invalid per-agent usage JSON') }
  requireInput(Array.isArray(rows) && rows.length > 0, 'Expected nonempty per-agent usage array')
  const keys = new Set()
  const totals = {input:0, cached:0, output:0}
  for (const row of rows) {
    requireInput(row && Object.keys(row).length === 5 &&
      typeof row.agent === 'string' && /^(coordinator|worker-[1-9]\d{0,14})$/.test(row.agent) &&
      typeof row.model === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(row.model),
      'Invalid anonymous agent or model')
    const key = `${row.agent}:${row.model}`
    requireInput(!keys.has(key), 'Duplicate agent and model')
    keys.add(key)
    for (const field of Object.keys(totals)) {
      requireInput(Number.isSafeInteger(row[field]) && row[field] >= 0, 'Invalid per-agent counter')
      totals[field] += row[field]
      requireInput(Number.isSafeInteger(totals[field]), 'Per-agent total too large')
    }
    requireInput(row.cached <= row.input, 'Cached input must be included in input')
  }
  requireInput(Object.keys(totals).every(field => totals[field] === tokens[field]),
    'Per-agent usage must match aggregate counters')
  return rows
}

export function finish(row, values) {
  for (const key of ['agents','interventions','active-ms','approval-ms']) {
    const value = values[key]
    if (value === undefined) continue
    const field = key.replace('-ms','Ms')
    row[field] = key === 'approval-ms' && value === 'skipped' ? value : integer(value, key === 'agents' ? 1 : 0)
  }
  if (['input','cached','output','source','partial','by-agent'].some(k => values[k] !== undefined)) {
    const tokens = {source:values.source, partial:values.partial ?? false}
    requireInput(['codex','claude','other'].includes(tokens.source), 'Specify token source: codex, claude or other')
    for (const key of ['input','cached','output']) {
      if (values[key] !== undefined) tokens[key] = integer(values[key])
    }
    requireInput(tokens.input !== undefined || tokens.output !== undefined, 'Missing usage counters')
    requireInput(tokens.partial || (tokens.input !== undefined && tokens.output !== undefined), 'Mark incomplete usage --partial')
    requireInput(tokens.cached === undefined || tokens.cached <= tokens.input, 'Cached input must be included in input')
    requireInput(Number.isSafeInteger((tokens.input ?? 0) + (tokens.output ?? 0)), 'Token total too large')
    if (values['by-agent'] !== undefined) tokens.byAgent = agentUsage(values['by-agent'], tokens)
    row.tokens = tokens
  }
  if (row.tokens?.byAgent) {
    const agents = new Set(row.tokens.byAgent.map(item => item.agent))
    requireInput(row.tokens.partial || agents.has('coordinator'), 'Complete usage must include coordinator')
    requireInput(row.agents === undefined || (row.tokens.partial ? agents.size <= row.agents : agents.size === row.agents),
      'Per-agent usage must match agent count')
  }
  for (const a of row.attempts) if (a.status === 'running') a.status = 'interrupted'
  row.finished ??= Date.now()
}

export function enabled(db) {
  return !disabled() && !db.disabled
}

export async function settings(action) {
  if (action === 'clear') {
    // Only explicit, confirmed deletion may discard a malformed history.
    const dir = directory(true)
    return update(dir,'history',validate,() => {
      let off = true
      try { off = Boolean(history().disabled) } catch { /* Leave collection off after recovery. */ }
      return {...empty(),disabled:off}
    }, {reset:true})
  }
  return edit(db => {
    db.disabled = action === 'off'
    if (db.disabled) for (const row of db.runs) if (!row.finished) row.incomplete = true
  }, true)
}
