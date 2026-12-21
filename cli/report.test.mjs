import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize, formatReport } from './report.mjs'

const run = (id, fields = {}) => ({id, mode:'full', created:100, finished:200, attempts:[], ...fields})
const ciRow = (fields = {}) => ({repo:'example/project', pr:1, sha:'abc', workflow:1,
  run:1, attempt:1, created:100, durationMs:1000, status:'success', kind:'full', ...fields})

const summarizeRuns = runs => summarize({runs, ci:[]}).local

test('validates filters and returns explicit coverage for empty history', () => {
  const history = {runs:[], ci:[]}
  for (const last of [0, -1, 0.1, '20', Infinity, NaN]) assert.throws(() => summarize(history, {last}), /--last/)
  for (const mode of ['FULL', 'other', '', null]) assert.throws(() => summarize(history, {mode}), /--mode/)
  const report = summarize(history)
  assert.deepEqual(report.window, {last:20, mode:null})
  assert.equal(report.local.open, 0)
  assert.deepEqual(report.local.agents, {median:null, samples:0, unavailable:0})
  assert.deepEqual(report.ci.full.firstPass, {affected:0, samples:0, unavailable:0, rate:null})
  assert.equal(report.local.checkComparison.status, 'insufficient comparable data')
  assert.match(formatReport(report), /Full CI.*unavailable \(0 measured\)/)
  assert.match(formatReport(report), /Docs-only CI/)
})

test('measures completed local runs with zero, missing, partial and skipped values', () => {
  const local = summarizeRuns([
    run('complete-zero', {attempts:[{id:'one', status:'passed', durationMs:0}], repairs:0, retries:0,
      agents:0, interventions:0, activeMs:0, approvalMs:0,
      tokens:{input:0, cached:0, output:0, source:'codex', partial:false}}),
    run('complete', {attempts:[{id:'one', status:'failed', durationMs:100}, {id:'two', status:'passed', durationMs:300}],
      repairs:1, retries:1, agents:2, interventions:3, activeMs:600, approvalMs:'skipped',
      tokens:{input:100, cached:80, output:50, source:'claude', partial:false}}),
    run('partial', {attempts:[{id:'one', status:'interrupted'}, {id:'two', status:'passed', durationMs:1000}],
      tokens:{input:10, output:10, source:'codex', partial:true}}),
    run('missing'),
    run('missing-duration', {attempts:[{id:'one', status:'interrupted'}], tokens:{input:0, source:'other', partial:false}}),
    run('open', {finished:undefined, repairs:1})
  ])
  assert.equal(local.completed, 5)
  assert.deepEqual(local.autonomous,{affected:1,samples:2,rate:0.5,unavailable:3})
  assert.deepEqual(local.outcomes,{passed:3,failed:1,blocked:0,stale:0,interrupted:2})
  assert.equal(local.open, 1)
  assert.deepEqual(local.checks, {median:200, samples:2, partial:1, unavailable:2})
  assert.deepEqual(local.repairs, {affected:1, samples:2, unavailable:3, rate:0.5})
  assert.deepEqual(local.retries, local.repairs)
  assert.deepEqual(local.agents, {median:1, samples:2, unavailable:3})
  assert.deepEqual(local.interventions, {median:1.5, samples:2, unavailable:3})
  assert.deepEqual(local.active, {median:300, samples:2, unavailable:3})
  assert.deepEqual(local.approval, {median:0, samples:1, skipped:1, unavailable:3})
  assert.equal(local.tokens.median, 75)
  assert.equal(local.tokens.samples, 2)
  assert.equal(local.tokens.partial, 2)
  assert.equal(local.tokens.unavailable, 1)
  assert.deepEqual(local.tokens.cached, {median:40, samples:2, unavailable:0})
  assert.deepEqual(local.tokens.sources, {codex:2, claude:1, other:1})
})

test('first CI outcomes retain failures and expose unavailable attempts and statuses', () => {
  const rows = [
    ciRow({status:'failure', durationMs:3000}),
    ciRow({status:'success', attempt:2, durationMs:100}),
    ciRow({status:'success', run:20, created:500, durationMs:200}),
    ciRow({pr:2, run:2, status:'success', durationMs:0}),
    ciRow({pr:3, run:3, attempt:2}),
    ciRow({pr:4, run:4, status:'pending', durationMs:null}),
    ciRow({pr:5, run:5, status:'cancelled', durationMs:50}),
    ciRow({pr:6, run:6, status:'skipped', durationMs:0}),
    ciRow({pr:7, run:7, status:'unknown', durationMs:null}),
    ciRow({repo:'example/other', durationMs:null}),
    ciRow({workflow:2, kind:'docs', durationMs:100}),
    ciRow({workflow:3, kind:'unknown', durationMs:50})
  ]
  const result = summarize({runs:[], ci:rows})
  assert.equal(result.ci.full.total, 8)
  assert.deepEqual(result.ci.full.firstPass, {affected:2, samples:3, unavailable:5, rate:2 / 3})
  assert.deepEqual(result.ci.full.outcomes, {success:2, failure:1, pending:1, cancelled:1, skipped:1, unknown:1, missingFirstAttempt:1})
  assert.deepEqual(result.ci.full.duration, {median:1500, samples:2, unavailable:6})
  assert.equal(result.ci.docs.duration.median, 100)
  assert.equal(result.ci.unknown.total, 1)
  const text = formatReport(result)
  assert.match(text, /first passed 2\/3 \(66.67%\)/)
  assert.match(text, /1 missing first attempt/)
  assert.match(text, /Unknown-scope CI/)
})

test('filters mode via exact linked repo and PR before selecting independent windows', () => {
  const history = {
    runs:[run('recent', {mode:'fast', created:400}), run('new-full', {created:300, repairs:0}),
      run('linked', {created:200, repo:'example/project', pr:1}), run('unlinked', {created:100, pr:2})],
    ci:[ciRow(), ciRow({pr:1, repo:'example/other', created:500}), ciRow({pr:2, created:600}),
      ciRow({pr:3, created:700})]
  }
  const filtered = summarize(history, {last:1, mode:'full'})
  assert.deepEqual(filtered.local.repairs, {affected:0, samples:1, unavailable:0, rate:0})
  assert.equal(filtered.ci.full.total, 1)
  assert.equal(summarize(history, {mode:'full'}).ci.full.total, 1)
  assert.equal(summarize(history, {mode:'fast'}).ci.full.total, 0)
  assert.equal(summarize(history).ci.full.total, 4)
  assert.equal(summarize(history, {last:2}).local.completed, 2)
  assert.equal(summarize(history, {last:2}).ci.full.total, 2)
})

test('compares adjacent history windows only with enough matching complete samples', () => {
  const runs = Array.from({length:10}, (_, i) => run(String(i), {created:i, attempts:[{id:'timed', status:'passed', durationMs:i}]}))
  const ci = Array.from({length:10}, (_, i) => ciRow({pr:i, run:i, created:i, durationMs:i * 1000}))
  const result = summarize({runs, ci})
  assert.equal(result.local.checkComparison.status, 'available')
  assert.equal(result.local.checkComparison.recent.median, 7)
  assert.equal(result.local.checkComparison.earlier.median, 2)
  assert.equal(result.ci.full.durationComparison.status, 'available')
  assert.equal(result.ci.full.durationComparison.earlier.median, 2000)
  assert.match(formatReport(result), /recent 7ms median \(5\) \| earlier 2ms median \(5\)/)
  assert.equal(summarize({runs, ci}, {last:9}).local.checkComparison.status, 'insufficient comparable data')
  runs[0].mode = 'fast'
  ci[0].workflow = 2
  const mixed = summarize({runs, ci})
  assert.equal(mixed.local.checkComparison.status, 'insufficient comparable data')
  assert.equal(mixed.ci.full.durationComparison.status, 'insufficient comparable data')
  runs[0].mode = 'full'
  ci[0].workflow = 1
  runs[0].attempts = []
  ci[0].status = 'pending'
  const missing = summarize({runs, ci})
  assert.equal(missing.local.checkComparison.status, 'insufficient comparable data')
  assert.equal(missing.ci.full.durationComparison.status, 'insufficient comparable data')
})

test('same-mode token medians exclude partial and absent usage in a sparse history', () => {
  const completed = Array.from({length:5}, (_, i) => run(String(i), {created:i,
    tokens:{input:i*100, cached:i*20, output:i*10, source:'codex', partial:false}}))
  const others = [
    run('mixed', {mode:'fast', created:1000, tokens:{input:100_000, output:20_000, source:'codex', partial:false}}),
    run('claude', {created:1000, tokens:{input:3000, output:1000, source:'claude', partial:false}}),
    run('partial', {created:1001, tokens:{input:9000, output:2000, source:'codex', partial:true}}),
    run('missing', {created:1002}),
    run('open', {created:1003, finished:undefined})
  ]
  const history = {runs:[...completed,...others], ci:[]}
  const tokens = summarize(history,{mode:'full'}).local.tokens
  assert.equal(tokens.median,275)
  assert.deepEqual(tokens.bySource.codex,{median:220,samples:5,partial:1,unavailable:0})
  assert.deepEqual(tokens.bySource.claude,{median:4000,samples:1,partial:0,unavailable:0})
  assert.deepEqual(tokens.bySource.other,{median:null,samples:0,partial:0,unavailable:0})
  assert.equal(tokens.samples,6)
  assert.equal(tokens.partial,1)
  assert.equal(tokens.unavailable,1)
  assert.equal(summarize(history).local.tokens.bySource.codex.median,275)
  assert.equal(summarize(history,{mode:'full',last:7}).local.tokens.bySource.codex.samples,3)
})

test('report is deterministic, aggregate, JSON-compatible and read-only', () => {
  const runs = [run('private-id-2', {repairs:1}), run('private-id-1', {repairs:0})]
  const ci = [ciRow({pr:2, run:2}), ciRow({pr:1, run:1})]
  const original = JSON.stringify({runs, ci})
  const result = summarize({runs, ci}, {last:1})
  const reversed = summarize({runs:runs.slice().reverse(), ci:ci.slice().reverse()}, {last:1})
  assert.equal(JSON.stringify(result), JSON.stringify(reversed))
  assert.equal(formatReport(result), formatReport(reversed))
  assert.equal(JSON.stringify({runs, ci}), original)
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result)
  assert.doesNotMatch(JSON.stringify(result), /private-id|example\/project/)
  assert.doesNotMatch(formatReport(result), /private-id|example\/project/)
})
