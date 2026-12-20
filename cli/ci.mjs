import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const base = 'repos/{owner}/{repo}'
const positive = value => Number.isSafeInteger(value) && value > 0
const isSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN
const terminal = new Set(['success', 'failure', 'cancelled', 'skipped'])

// Resolve the repository from the working directory. Never use endpoints,
// arguments or URLs from persisted measurements.
function github(endpoint, paginate = false) {
  const env = { ...process.env, GH_PROMPT_DISABLED: '1' }
  delete env.GH_REPO
  const args = ['api', '--method', 'GET', endpoint]
  if (paginate) args.push('--paginate', '--slurp')
  const result = spawnSync('gh', args, {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
    maxBuffer: 64 * 1024 * 1024,
  })
  if (result.error || result.status !== 0) {
    const error = new Error('GitHub access unavailable')
    const status = result.stderr?.match(/\(HTTP (\d{3})\)/)?.[1]
    if (status) error.status = Number(status)
    throw error
  }
  return JSON.parse(result.stdout)
}

function read(api, endpoint, paginate = false, missing = false) {
  try {
    return api(endpoint, paginate)
  } catch (error) {
    if (missing && [404, 410].includes(error.status)) return null
    // GitHub errors may contain private repository names or URLs.
    throw new Error('GitHub CI data unavailable')
  }
}

function items(pages, field) {
  if (!Array.isArray(pages) || pages.some(page => !Array.isArray(field ? page?.[field] : page))) {
    throw new Error('Invalid GitHub CI response')
  }
  const values = pages.flatMap(page => field ? page[field] : page)
  if (field && pages.some(page => Number.isSafeInteger(page.total_count) && page.total_count > values.length)) {
    throw new Error('GitHub CI history incomplete')
  }
  return values
}

function repository(api) {
  const repo = read(api, base)
  let host
  try {
    host = new URL(repo.html_url).hostname
  } catch {
    throw new Error('Invalid GitHub repository identity')
  }
  if (!host || !positive(repo.id)) throw new Error('Invalid GitHub repository identity')
  return { id: repo.id, hash: createHash('sha256').update(JSON.stringify([host, repo.id])).digest('hex') }
}

function status(run) {
  if (run.status !== 'completed') {
    return ['pending', 'queued', 'in_progress', 'requested', 'waiting'].includes(run.status) ? 'pending' : 'unknown'
  }
  if (terminal.has(run.conclusion)) return run.conclusion
  if (['timed_out', 'action_required', 'startup_failure'].includes(run.conclusion)) return 'failure'
  return 'unknown'
}

function ran(job) {
  return ['success', 'failure', 'timed_out'].includes(job.conclusion) || job.status === 'in_progress'
}

// The current ColeQuest workflow provides explicit evidence for these two
// cohorts. Leave other workflow shapes and incomplete evidence unclassified.
function kind(jobs) {
  const checks = jobs.find(job => job.name === 'Tests and build')
  const steps = Array.isArray(checks?.steps) ? checks.steps : []
  const database = jobs.find(job => job.name === 'Database migrations and isolation')
  const terraform = jobs.find(job => job.name === 'Terraform validation')
  const docs = steps.some(step => step.name === 'Check documentation whitespace and links' && ran(step)) &&
    database?.conclusion === 'skipped' && terraform?.conclusion === 'skipped'
  const full = [database, terraform].some(job => job && ran(job)) ||
    steps.some(step => ['Install dependencies', 'Unit and component tests', 'Desktop and tablet browser tests'].includes(step.name) && ran(step))
  if (docs && !full) return 'docs'
  return full && !docs ? 'full' : 'unknown'
}

function during(run, pr) {
  const created = timestamp(run.created_at)
  const opened = timestamp(pr.created_at)
  const closed = pr.closed_at === null ? Infinity : timestamp(pr.closed_at)
  return Number.isFinite(created) && created >= opened && created <= closed
}

function sameBranch(run, pr) {
  return typeof pr.head?.ref === 'string' && run.head_branch === pr.head.ref &&
    positive(pr.head?.repo?.id) && run.head_repository?.id === pr.head.repo.id
}

function explicitLink(run, pr, repoID) {
  return run.pull_requests.some(link => link.number === pr.number &&
    link.base?.repo?.id === repoID && (link.id === undefined || link.id === pr.id))
}

export function fetchCI(pr, workflow, api = github) {
  if (!positive(pr) || typeof workflow !== 'string' || !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.ya?ml$/.test(workflow)) {
    throw new Error('Use an integer PR number and a workflow filename')
  }
  const repo = repository(api)
  const pull = read(api, `${base}/pulls/${pr}`)
  if (pull?.number !== pr || !positive(pull.id) || pull.base?.repo?.id !== repo.id) {
    throw new Error('Invalid GitHub pull request identity')
  }
  const wf = read(api, `${base}/actions/workflows/${workflow}`)
  if (wf?.path !== `.github/workflows/${workflow}` || !positive(wf.id)) {
    throw new Error('Invalid GitHub workflow identity')
  }
  if (typeof pull.head?.ref !== 'string' || !pull.head.ref) throw new Error('Invalid GitHub pull request head')
  const query = `event=pull_request&branch=${encodeURIComponent(pull.head.ref)}&per_page=100`
  const runs = items(read(api, `${base}/actions/workflows/${wf.id}/runs?${query}`, true), 'workflow_runs')
  // Filtered workflow listings are capped at 1,000 results by GitHub.
  if (runs.length >= 1000) throw new Error('GitHub CI history incomplete')
  let commits, competing
  function belongsToPull(run) {
    if (!Array.isArray(run.pull_requests)) return false
    if (run.pull_requests.length) return explicitLink(run, pull, repo.id)
    // GitHub can omit pull_requests after a merge. Require the exact head or
    // a known PR commit, the same source branch/repository, and its lifetime.
    // Reject overlapping PRs from that branch when the run has no explicit link.
    if (!sameBranch(run, pull) || !during(run, pull)) return false
    if (run.head_sha !== pull.head.sha) {
      commits ??= new Set(items(read(api, `${base}/pulls/${pr}/commits?per_page=100`, true)).map(commit => commit.sha))
      if (!commits.has(run.head_sha)) return false
    }
    if (competing === undefined) {
      const owner = pull.head.repo.owner?.login
      if (typeof owner !== 'string' || !owner) return false
      const head = encodeURIComponent(`${owner}:${pull.head.ref}`)
      competing = items(read(api, `${base}/pulls?state=all&head=${head}&per_page=100`, true))
    }
    const matches = competing.filter(candidate => sameBranch(run, candidate) && during(run, candidate))
    return matches.length === 1 && matches[0].id === pull.id
  }

  const rows = []
  for (const run of runs) {
    if (run?.event !== 'pull_request' || run.workflow_id !== wf.id || run.repository?.id !== repo.id ||
      !positive(run.id) || !positive(run.run_attempt) || !isSha(run.head_sha) || !belongsToPull(run)) continue
    const created = timestamp(run.created_at)
    if (!Number.isSafeInteger(created) || created < 0) continue
    for (let attempt = 1; attempt <= run.run_attempt; attempt++) {
      const path = `${base}/actions/runs/${run.id}/attempts/${attempt}`
      const row = { repo: repo.hash, pr, sha: run.head_sha, workflow: wf.id, run: run.id, attempt,
        created, durationMs: null, status: 'unknown', kind: 'unknown' }
      let detail = read(api, path, false, true)
      // The listing proves these attempts exist even if older attempt details
      // have expired. Keep the original run creation time for every attempt.
      if (detail === null && attempt === run.run_attempt) detail = run
      if (detail && detail.id === run.id && detail.run_attempt === attempt && detail.head_sha === run.head_sha &&
        detail.event === 'pull_request' && detail.workflow_id === wf.id && detail.repository?.id === repo.id) {
        const started = timestamp(detail.run_started_at)
        const finished = timestamp(detail.updated_at)
        if (detail.status === 'completed' && Number.isFinite(started) && finished >= started) row.durationMs = finished - started
        row.status = status(detail)
        const jobPages = read(api, `${path}/jobs?per_page=100`, true, true)
        row.kind = kind(jobPages === null ? [] : items(jobPages, 'jobs'))
      }
      rows.push(row)
    }
  }
  return mergeCI([], rows)
}

export function mergeCI(existing, incoming) {
  const rows = new Map()
  for (const row of [...existing, ...incoming]) {
    const key = JSON.stringify([row.repo, row.pr, row.sha, row.workflow, row.run, row.attempt])
    const previous = rows.get(key)
    if (!previous) {
      rows.set(key, { ...row })
      continue
    }
    if (terminal.has(previous.status) && row.status !== previous.status) continue
    rows.set(key, {
      ...row,
      created: previous.created,
      durationMs: row.durationMs ?? previous.durationMs,
      status: row.status === 'unknown' ? previous.status : row.status,
      kind: row.kind === 'unknown' ? previous.kind : row.kind,
    })
  }
  return [...rows.values()].sort((a, b) => a.created - b.created ||
    a.repo.localeCompare(b.repo) || a.pr - b.pr || a.workflow - b.workflow || a.run - b.run || a.attempt - b.attempt || a.sha.localeCompare(b.sha))
}
