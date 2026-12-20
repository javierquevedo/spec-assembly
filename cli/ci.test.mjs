import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchCI, mergeCI } from './ci.mjs'

const base = 'repos/{owner}/{repo}'
const pr = 78
const workflow = 'ci.yml'
const head = 'a'.repeat(40)
const earlier = 'b'.repeat(40)
const unrelated = 'c'.repeat(40)
const t0 = '2026-12-01T10:00:00Z'
const t1 = '2026-12-01T10:02:00Z'
const t2 = '2026-12-01T10:06:00Z'
const t3 = '2026-12-01T10:10:00Z'
const t4 = '2026-12-01T10:15:00Z'
const repo = { id: 901, html_url: 'https://github.com/private/repository', description: 'private metadata' }
const source = { id: 902, owner: { login: 'example-owner' } }
const pull = {
  number: pr, id: 123, head: { sha: head, ref: 'feature/example', repo: source },
  base: { repo }, created_at: t0, closed_at: t4,
}
const association = { number: pr, id: pull.id, base: { repo } }
const known = {
  id: 11, workflow_id: 91, run_attempt: 1, head_sha: head, event: 'pull_request', repository: repo,
  head_repository: source, head_branch: pull.head.ref, pull_requests: [association], created_at: t1,
  run_started_at: t1, updated_at: t2, status: 'completed', conclusion: 'success',
}
const runList = `${base}/actions/workflows/91/runs?event=pull_request&branch=feature%2Fexample&per_page=100`
const related = `${base}/pulls?state=all&head=example-owner%3Afeature%2Fexample&per_page=100`
const docsJobs = [
  { name: 'Tests and build', steps: [{ name: 'Check documentation whitespace and links', conclusion: 'success' }] },
  { name: 'Database migrations and isolation', conclusion: 'skipped' },
  { name: 'Terraform validation', conclusion: 'skipped' },
]
const fullJobs = [{ name: 'Database migrations and isolation', conclusion: 'success' }]

function pages(field, values) {
  return [{ total_count: values.length, [field]: values }]
}

function mock(runs, extra = {}) {
  const responses = {
    [base]: repo,
    [`${base}/pulls/${pr}`]: pull,
    [`${base}/actions/workflows/${workflow}`]: { id: 91, path: `.github/workflows/${workflow}` },
    [runList]: pages('workflow_runs', runs),
    [`${base}/pulls/${pr}/commits?per_page=100`]: [[{ sha: earlier }], [{ sha: head }]],
    [related]: [[pull]],
  }
  for (const run of runs) {
    const path = `${base}/actions/runs/${run.id}/attempts/${run.run_attempt}`
    responses[path] = run
    responses[`${path}/jobs?per_page=100`] = pages('jobs', fullJobs)
  }
  Object.assign(responses, extra)
  const calls = []
  const api = (path, paginate) => {
    calls.push(path)
    assert.ok(Object.hasOwn(responses, path), `Unexpected mock API call ${path}`)
    const response = responses[path]
    if (response instanceof Error) throw response
    assert.equal(paginate, Array.isArray(response))
    return response
  }
  return { api, calls }
}

function gone() {
  return Object.assign(new Error('private response body'), { status: 404 })
}

test('imports only exact linked pull request CI from paginated history', () => {
  const older = { ...known, id: 8, head_sha: earlier, created_at: t0, run_started_at: t0, updated_at: t1 }
  const excluded = [
    { ...known, id: 20, event: 'push' },
    { ...known, id: 21, event: 'workflow_dispatch' },
    { ...known, id: 22, workflow_id: 92 },
    { ...known, id: 23, repository: { id: 988 } },
    { ...known, id: 24, pull_requests: [{ ...association, number: 77 }] },
    { ...known, id: 25, pull_requests: [{ ...association, base: { repo: { id: 999 } } }] },
    { ...known, id: 26, head_sha: unrelated, pull_requests: [] },
  ]
  const { api, calls } = mock([known, older, ...excluded], {
    [runList]: [{ total_count: 9, workflow_runs: [known, ...excluded] }, { total_count: 9, workflow_runs: [older] }],
    [`${base}/actions/runs/11/attempts/1/jobs?per_page=100`]: pages('jobs', docsJobs),
  })
  const rows = fetchCI(pr, workflow, api)
  assert.deepEqual(rows.map(({ sha, run, attempt, created, durationMs, status, kind }) =>
    ({ sha, run, attempt, created, durationMs, status, kind })), [
    { sha: earlier, run: 8, attempt: 1, created: Date.parse(t0), durationMs: 120000, status: 'success', kind: 'full' },
    { sha: head, run: 11, attempt: 1, created: Date.parse(t1), durationMs: 240000, status: 'success', kind: 'docs' },
  ])
  assert.match(rows[0].repo, /^[a-f0-9]{64}$/)
  assert.equal(rows[1].repo, rows[0].repo)
  assert.deepEqual(Object.keys(rows[0]).sort(), ['attempt', 'created', 'durationMs', 'kind', 'pr', 'repo', 'run', 'sha', 'status', 'workflow'])
  assert.ok(calls.every(path => !excluded.some(run => path.includes(`/runs/${run.id}/`))))
  assert.doesNotMatch(JSON.stringify(rows), /https|private|example-owner/)
})

test('merged PRs can link through source repository, branch, lifetime and exact commit evidence', () => {
  const headRun = { ...known, pull_requests: [] }
  const previous = { ...headRun, id: 12, head_sha: earlier }
  const excluded = [
    { ...headRun, id: 13, head_repository: { id: 999 } },
    { ...headRun, id: 14, head_branch: 'different' },
    { ...headRun, id: 15, created_at: '2026-12-02T10:00:00Z' },
    { ...headRun, id: 16, head_sha: unrelated },
  ]
  const runs = [headRun, previous, ...excluded]
  const { api, calls } = mock(runs)
  assert.deepEqual(fetchCI(pr, workflow, api).map(row => row.run), [11, 12])
  assert.equal(calls.filter(path => path === related).length, 1)
  assert.equal(calls.filter(path => path.includes('/commits?')).length, 1)
  const competitor = { ...pull, id: 333, number: 79 }
  assert.deepEqual(fetchCI(pr, workflow, mock(runs, { [related]: [[pull, competitor]] }).api), [])
  const later = { ...competitor, created_at: t3 }
  assert.equal(fetchCI(pr, workflow, mock(runs, { [related]: [[pull, later]] }).api).length, 2)
})

test('retains failed first attempt and separate results for reruns, new commits and pending attempts', () => {
  const first = { ...known, conclusion: 'failure', head_sha: earlier }
  const rerun = { ...first, run_attempt: 2, conclusion: 'success', run_started_at: t3, updated_at: t4 }
  const pending = { ...known, status: 'queued', conclusion: null, run_started_at: null, updated_at: t2 }
  const firstPath = `${base}/actions/runs/11/attempts/1`
  const { api } = mock([rerun, { ...pending, id: 12 }], {
    [firstPath]: first,
    [`${firstPath}/jobs?per_page=100`]: pages('jobs', fullJobs),
  })
  const rows = fetchCI(pr, workflow, api)
  assert.deepEqual(rows.map(row => [row.run, row.attempt, row.sha, row.status, row.durationMs]), [
    [11, 1, earlier, 'failure', 240000],
    [11, 2, earlier, 'success', 300000],
    [12, 1, head, 'pending', null],
  ])
  const [failed, successful, waiting] = rows
  const complete = { ...waiting, status: 'success', durationMs: 123 }
  const merged = mergeCI(rows, [successful, complete, { ...failed, status: 'success', durationMs: 1 }])
  assert.deepEqual(merged, [failed, successful, complete])
  assert.deepEqual(mergeCI(merged, [waiting]), merged)
  const unknown = { ...waiting, kind: 'unknown', status: 'unknown' }
  assert.equal(mergeCI([unknown], [waiting])[0].status, 'pending')
  assert.equal(mergeCI([unknown], [waiting])[0].kind, 'full')
})

test('classifies cancelled, skipped, timeout, unknown and absent historical attempts without inventing results', () => {
  const runs = [
    { ...known, id: 2, conclusion: 'cancelled' },
    { ...known, id: 3, conclusion: 'skipped' },
    { ...known, id: 4, conclusion: 'timed_out' },
    { ...known, id: 5, conclusion: 'neutral' },
    { ...known, id: 6, run_attempt: 2, created_at: t0, run_started_at: t3, updated_at: t4 },
  ]
  const { api } = mock(runs, {
    [`${base}/actions/runs/2/attempts/1/jobs?per_page=100`]: gone(),
    [`${base}/actions/runs/3/attempts/1/jobs?per_page=100`]: pages('jobs', [{ name: 'Terraform validation', conclusion: 'skipped' }]),
    [`${base}/actions/runs/6/attempts/1`]: gone(),
  })
  const rows = fetchCI(pr, workflow, api)
  assert.deepEqual(rows.map(row => [row.run, row.attempt, row.status, row.kind]), [
    [6, 1, 'unknown', 'unknown'], [6, 2, 'success', 'full'],
    [2, 1, 'cancelled', 'unknown'], [3, 1, 'skipped', 'unknown'],
    [4, 1, 'failure', 'full'], [5, 1, 'unknown', 'full'],
  ])
  assert.equal(rows[0].created, Date.parse(t0))
  assert.equal(rows[0].created, rows[1].created)
  assert.equal(rows[0].durationMs, null)
  assert.equal(rows[1].durationMs, 300000)
  const richer = { ...rows[2], kind: 'full', durationMs: 999 }
  const missing = { ...rows[2], durationMs: null }
  assert.deepEqual(mergeCI([missing], [richer]), [richer])
})

test('validates input, stable repository and exact workflow identity, and hides private errors', () => {
  const noCall = () => assert.fail('Invalid input must never reach GitHub')
  for (const invalid of ['78', -78, 78.1, NaN, 0, Infinity]) assert.throws(() => fetchCI(invalid, workflow, noCall))
  for (const invalid of ['../ci.yml', 'a/ci.yml', '-ci.yml', 'ci.yml?x=y', 'ci.json', 'ci.yml\n']) assert.throws(() => fetchCI(pr, invalid, noCall))
  assert.throws(() => fetchCI(pr, workflow, () => { throw new Error('https://private/token') }), { message: 'GitHub CI data unavailable' })
  const { api } = mock([known])
  const original = fetchCI(pr, workflow, api)
  const renamed = fetchCI(pr, workflow, mock([known], { [base]: { ...repo, html_url: 'https://github.com/private/renamed' } }).api)
  assert.equal(original[0].repo, renamed[0].repo)
  const different = fetchCI(pr, workflow, mock([known], { [base]: { ...repo, html_url: 'https://enterprise.example/new/repo' } }).api)
  assert.notEqual(original[0].repo, different[0].repo)
  assert.throws(() => fetchCI(pr, workflow, mock([], {
    [`${base}/actions/workflows/${workflow}`]: { id: 91, path: '.github/workflows/deploy.yml' },
  }).api), { message: 'Invalid GitHub workflow identity' })
  assert.throws(() => fetchCI(pr, workflow, mock([], {
    [runList]: [{ total_count: 1001, workflow_runs: [] }],
  }).api), { message: 'GitHub CI history incomplete' })
  assert.deepEqual(fetchCI(pr, workflow, mock([]).api), [])
})

test('a failed documentation step stays in the docs cohort', () => {
  const jobs = structuredClone(docsJobs)
  jobs[0].steps[0].conclusion = 'failure'
  const { api } = mock([{...known, conclusion:'failure'}], {
    [`${base}/actions/runs/11/attempts/1/jobs?per_page=100`]: pages('jobs', jobs),
  })
  const [first] = fetchCI(pr,workflow,api)
  assert.equal(first.status,'failure')
  assert.equal(first.kind,'docs')
})
