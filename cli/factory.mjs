import { observe } from './metrics.mjs'
import { parseArgs } from 'node:util'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { inspect, snapshot } from './git.mjs'
import { load, update } from './store.mjs'
import { Blocked, requireInput, gate, validate, init, change, report, fingerprint } from './run.mjs'

const argv = process.argv.slice(2)
const json = argv.includes('--json')
function print(result) {
  if (json) return console.log(JSON.stringify(result))
  if (!result.checks) return console.log(result.message)
  const decision = d => d.revision + ' ' + d.decision
  console.log(result.id, result.mode, decision(result.design), decision(result.plan))
  console.log(result.branch, result.base.slice(0, 10), result.owner, JSON.stringify(result.paths))
  for (const c of result.checks) console.log(c.id, c.status, 'repairs', c.repairs, 'retries', c.retries)
  console.log('Next •', result.next)
}

async function main() {
  if (['metrics','report','lessons'].includes(argv.find(arg => arg !== '--json'))) {
    const { tracking } = await import('./tracking.mjs')
    return tracking(argv)
  }
  const options = {json:{type:'boolean'}, id:{type:'string'}}
  if (argv.find(x => x !== '--json') === 'impact') options.base = {type:'string'}
  if (argv.find(x => x !== '--json') === 'init') {
    for (const key of ['mode','owner','design','plan','require']) options[key] = {type:'string'}
  }
  const {values, positionals:[cmd,...args]} = parseArgs({args:argv, options, allowPositionals:true})
  if (cmd === 'impact') {
    requireInput(!args.length && !values.id, 'Use impact --base <ref>')
    const { impact } = await import('./impact.mjs')
    const result = impact(values.base)
    console.log(json ? JSON.stringify(result) : [result.scope, result.reason, result.checks.join(', ')].join(' | '))
    return
  }
  const repo = inspect()
  process.chdir(repo.root)
  const id = cmd === 'init' ? args[0] : values.id ?? repo.branch.match(/^feature\/(.+)$/)?.[1]
  function check(r) {
    validate(r)
    requireInput(r.id === id, 'State belongs to a different run')
  }
  const read = () => id ? load(repo.gitDir, id, check) : null
  const write = fn => update(repo.gitDir, id, check, fn)
  if (cmd === 'inspect') {
    requireInput(!args.length)
    const run = read()
    return print({...repo, run:run?.id ?? null,
      message:[repo.branch || 'detached', repo.dirty ? 'changes present' : 'clean', run?.id ?? 'no active run'].join(' • ')})
  }
  if (cmd === 'init') {
    requireInput(args.length === 1 && !values.id)
    const initial = await write(old => {
      gate(!old, 'Run already exists. Use resume')
      return init(snapshot(), id, values)
    })
    await observe(repo, initial, {initialized:true})
  } else {
    requireInput(['status','resume','preflight','record','verify'].includes(cmd), 'Unknown command')
    gate(read(), 'No active run. Use init on a feature branch')
    if (cmd === 'record') {
      const recorded = await write(r => {
        change(r, snapshot(), args)
        return r
      })
      if (['retry','repair'].includes(args[0])) await observe(repo, recorded)
    } else if (cmd === 'verify') {
      requireInput(args.length === 1)
      const [script] = args
      const scripts = JSON.parse(readFileSync('package.json','utf8')).scripts ?? {}
      requireInput(Object.hasOwn(scripts,script) && typeof scripts[script] === 'string' &&
        scripts[script].trim(), 'Missing npm script')
      let attempt
      const started = await write(r => {
        attempt = change(r, snapshot(), ['start',script], true)
        return r
      })
      await observe(repo, started, {attempt,status:'running'})
      const begin = performance.now()
      // Keep stdout machine-readable in JSON mode. Never persist child output.
      const result = spawnSync('npm', ['run', script], {stdio:['ignore',json ? 2 : 1,2]})
      const durationMs = Math.round(performance.now() - begin)
      const ended = await write(r => {
        const c = r.checks.find(c => c.id === script)
        gate(c?.attempt === attempt, 'Attempt changed')
        const same = c.key === fingerprint(r, snapshot())
        c.status = !same || result.signal ? 'pending' : result.error ? 'blocked' :
          result.status === 0 ? 'passed' : 'failed'
        delete c.pid
        delete c.attempt
        return r
      })
      const status = ended.checks.find(c => c.id === script).status
      await observe(repo, ended, {attempt,durationMs,
        status:status === 'pending' ? (result.signal ? 'interrupted' : 'stale') : status})
    } else requireInput(!args.length)
  }
  const result = report(read(), snapshot())
  print(result)
  if ((cmd === 'preflight' && !result.ready) ||
      (cmd === 'verify' && result.checks.find(c => c.id === args[0]).status !== 'passed')) process.exitCode = 1
}
main().catch(e => {
  process.exitCode = e instanceof Blocked ? 1 : 2
  print({message:e.message})
})
