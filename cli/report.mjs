const modes = ['fast', 'standard', 'full', 'critical']
const kinds = ['full', 'docs', 'unknown']
const measured = value => Number.isFinite(value) && value >= 0
const pair = item => JSON.stringify([item.repo, item.pr])
const workflow = row => JSON.stringify([row.repo, row.pr, row.workflow])
const orderText = (a, b) => a < b ? -1 : a > b ? 1 : 0

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (!sorted.length) return null
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function distribution(values, extras = {}) {
  const known = values.filter(measured)
  return {
    median:median(known), samples:known.length, ...extras,
    unavailable:values.length - known.length - (extras.partial ?? 0) - (extras.skipped ?? 0)
  }
}

function rate(affected, samples, total) {
  return {affected, samples, unavailable:total - samples, rate:samples ? affected / samples : null}
}

function eventRate(runs, key) {
  const known = runs.map(run => run[key]).filter(measured)
  return rate(known.filter(value => value > 0).length, known.length, runs.length)
}

function checkTime(run) {
  const durations = run.attempts.map(attempt => attempt.durationMs)
  if (!run.incomplete && durations.length && durations.every(measured)) return durations.reduce((sum, value) => sum + value, 0)
  return durations.some(measured) ? 'partial' : null
}

function tokenTotal(run) {
  const usage = run.tokens
  if (!usage) return null
  if (usage.partial === false && measured(usage.input) && measured(usage.output)) return usage.input + usage.output
  return 'partial'
}

// Compare adjacent portions of the selected history only within a comparable cohort.
function compare(values, comparable) {
  const middle = Math.ceil(values.length / 2)
  const recent = distribution(values.slice(0, middle))
  const earlier = distribution(values.slice(middle))
  return comparable && recent.samples >= 5 && earlier.samples >= 5
    ? {status:'available', recent, earlier}
    : {status:'insufficient comparable data'}
}

function localSummary(runs) {
  const completed = runs.filter(run => measured(run.finished))
  const checkTimes = completed.map(checkTime)
  const tokenTotals = completed.map(tokenTotal)
  const completeTokens = completed.filter(run => measured(tokenTotal(run)))
  const sources = ['codex', 'claude', 'other']
  const bySource = Object.fromEntries(sources.map(source => {
    const totals = completed.filter(run => run.tokens?.source === source).map(tokenTotal)
    return [source, distribution(totals, {partial:totals.filter(value => value === 'partial').length})]
  }))
  const byAgent = completed.filter(run => Array.isArray(run.tokens?.byAgent)).map(run => ({
    mode:run.mode, source:run.tokens.source, partial:run.tokens.partial, rows:run.tokens.byAgent
  }))
  const outcomes = {passed:0, failed:0, blocked:0, stale:0, interrupted:0}
  for (const row of completed) for (const a of row.attempts) {
    if (Object.hasOwn(outcomes,a.status)) outcomes[a.status]++
  }
  const interventions = completed.map(run => run.interventions).filter(measured)
  const approvalTimes = completed.map(run => run.approvalMs)
  return {
    completed:completed.length,
    outcomes,
    autonomous:rate(interventions.filter(n => n === 0).length, interventions.length, completed.length),
    open:runs.length - completed.length,
    checks:distribution(checkTimes, {partial:checkTimes.filter(value => value === 'partial').length}),
    repairs:eventRate(completed, 'repairs'),
    retries:eventRate(completed, 'retries'),
    agents:distribution(completed.map(run => run.agents)),
    interventions:distribution(completed.map(run => run.interventions)),
    active:distribution(completed.map(run => run.activeMs)),
    approval:distribution(approvalTimes, {skipped:approvalTimes.filter(value => value === 'skipped').length}),
    tokens:{
      ...distribution(tokenTotals, {partial:tokenTotals.filter(value => value === 'partial').length}),
      input:distribution(completeTokens.map(run => run.tokens.input)),
      cached:distribution(completeTokens.map(run => run.tokens.cached)),
      output:distribution(completeTokens.map(run => run.tokens.output)),
      byAgent:{samples:byAgent.length, unavailable:completed.length - byAgent.length, runs:byAgent},
      bySource,
      sources:Object.fromEntries(sources.map(source => [source,
        completed.filter(run => run.tokens?.source === source).length]))
    },
    checkComparison:compare(checkTimes, new Set(completed.map(run => run.mode)).size === 1)
  }
}

function firstOutcomes(rows) {
  const sorted = rows.slice().sort((a, b) => a.created - b.created || a.run - b.run || a.attempt - b.attempt)
  const first = new Map()
  for (const row of sorted) {
    const key = workflow(row)
    if (!first.has(key)) first.set(key, row)
  }
  return [...first.values()].sort((a, b) => b.created - a.created || orderText(workflow(a), workflow(b)))
}

function ciSummary(rows, kind) {
  const outcomes = {success:0, failure:0, pending:0, cancelled:0, skipped:0, unknown:0, missingFirstAttempt:0}
  const durations = rows.map(row => {
    if (row.attempt !== 1) {
      outcomes.missingFirstAttempt++
      return null
    }
    outcomes[row.status]++
    return row.status === 'success' || row.status === 'failure' ? row.durationMs : null
  })
  return {
    total:rows.length,
    firstPass:rate(outcomes.success, outcomes.success + outcomes.failure, rows.length),
    outcomes,
    duration:distribution(durations),
    durationComparison:compare(durations, kind !== 'unknown' &&
      new Set(rows.map(row => JSON.stringify([row.repo, row.workflow]))).size === 1)
  }
}

export function summarize({runs, ci}, {last = 20, mode} = {}) {
  if (!Number.isSafeInteger(last) || last < 1) throw new Error('Expected --last to be a positive integer')
  if (mode !== undefined && !modes.includes(mode)) throw new Error('Expected --mode fast, standard, full or critical')
  const matching = runs.filter(run => mode === undefined || run.mode === mode)
  const selected = matching.slice().sort((a, b) => b.created - a.created || orderText(a.id, b.id)).slice(0, last)
  const linked = new Set(matching.filter(run => run.repo && run.pr !== undefined).map(pair))
  const eligible = mode === undefined ? ci : ci.filter(row => linked.has(pair(row)))
  const first = firstOutcomes(eligible).slice(0, last)
  return {
    window:{last, mode:mode ?? null},
    local:localSummary(selected),
    ci:Object.fromEntries(kinds.map(kind => [kind, ciSummary(first.filter(row => row.kind === kind), kind)]))
  }
}

const number = value => value.toLocaleString('en-US', {maximumFractionDigits:2})
function duration(ms) {
  if (ms < 1000) return `${number(ms)}ms`
  if (ms < 60_000) return `${number(ms / 1000)}s`
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

function measureText(metric, format = number) {
  const total = metric.samples + metric.unavailable + (metric.partial ?? 0) + (metric.skipped ?? 0)
  const value = metric.samples ? `${format(metric.median)} median` : 'median unavailable'
  const parts = [`${value} (${metric.samples}/${total} complete)`]
  if (metric.partial) parts.push(`${metric.partial} partial`)
  if (metric.skipped) parts.push(`${metric.skipped} skipped`)
  if (metric.unavailable) parts.push(`${metric.unavailable} unavailable`)
  return parts.join(' | ')
}

function rateText(metric) {
  const parts = [metric.samples ? `${metric.affected}/${metric.samples} (${number(metric.rate * 100)}%)` : 'unavailable (0 measured)']
  if (metric.unavailable) parts.push(`${metric.unavailable} unavailable`)
  return parts.join(' | ')
}

function comparisonText(comparison) {
  if (comparison.status !== 'available') return comparison.status
  const description = metric => `${duration(metric.median)} median (${metric.samples})`
  return `recent ${description(comparison.recent)} | earlier ${description(comparison.earlier)}`
}

export function formatReport(summary) {
  const {window, local, ci} = summary
  const lines = [
    `${window.mode ?? 'All modes'} | last ${window.last} | ${local.completed} completed runs | ${local.open} open`,
    `Local checks ${measureText(local.checks, duration)}`,
    `Runs needing repairs ${rateText(local.repairs)} | retries ${rateText(local.retries)}`,
    `No unplanned intervention ${rateText(local.autonomous)}`,
    `Agents ${measureText(local.agents)} | interventions ${measureText(local.interventions)}`,
    `Active ${measureText(local.active, duration)} | approval wait ${measureText(local.approval, duration)}`,
    `Tokens ${measureText(local.tokens)}`,
    `Local check comparison | ${comparisonText(local.checkComparison)}`
  ]
  for (const [kind, label] of [['full', 'Full'], ['docs', 'Docs-only'], ['unknown', 'Unknown-scope']]) {
    const cohort = ci[kind]
    if (kind === 'unknown' && !cohort.total) continue
    lines.push(`${label} CI | first passed ${rateText(cohort.firstPass)} | first-attempt duration ${measureText(cohort.duration, duration)}`)
    const statuses = ['pending', 'cancelled', 'skipped', 'unknown', 'missingFirstAttempt'].filter(key => cohort.outcomes[key])
    if (statuses.length) lines.push(statuses.map(key => `${cohort.outcomes[key]} ${key === 'missingFirstAttempt' ? 'missing first attempt' : key}`).join(' | '))
    lines.push(`${label} CI duration comparison | ${comparisonText(cohort.durationComparison)}`)
  }
  return lines.join('\n')
}
