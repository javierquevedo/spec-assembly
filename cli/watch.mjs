import { spawnSync } from 'node:child_process'

function github(args) {
  const result = spawnSync('gh', ['pr', ...args], {
    encoding:'utf8', stdio:['ignore', args.includes('--watch') ? 'ignore' : 'pipe', 'pipe']
  })
  if (result.error || result.signal) throw result.error ?? new Error('GitHub CLI interrupted')
  return result
}

export function watch(pr, run = github) {
  if (!/^[1-9]\d*$/.test(pr)) throw new Error('Expected a PR number')
  function head() {
    const result = run(['view', pr, '--json', 'headRefOid', '--jq', '.headRefOid'])
    const sha = result.stdout.trim()
    if (result.status || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Cannot verify PR head')
    return sha
  }
  for (;;) {
    const sha = head()
    const wait = run(['checks', pr, '--watch', '--interval', '20'])
    const summary = run(['checks', pr])
    if (head() !== sha || summary.status === 8) continue
    return {sha, status:summary.status || wait.status, output:[wait.status && wait.stderr, summary.stdout || summary.stderr].filter(Boolean).join("\n")}
  }
}

if (import.meta.main) {
  const result = watch(process.argv[2])
  console.log(result.sha, result.output.trim())
  process.exitCode = result.status
}
