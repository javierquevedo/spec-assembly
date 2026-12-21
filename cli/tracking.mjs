import { parseArgs } from 'node:util'
import { inspect } from './git.mjs'
import { requireInput } from './run.mjs'
import { edit, enabled, finish, history, integer, runId, settings, start } from './metrics.mjs'
import { approveLesson, noteFailure, proposals, recall, retireLesson } from './lessons.mjs'
import { summarize, formatReport } from './report.mjs'
import { fetchCI, mergeCI } from './ci.mjs'

const options = {
  report: ['last','mode'],
  start: ['id','mode'],
  finish: ['id','agents','interventions','active-ms','approval-ms','input','cached','output','source','partial','by-agent'],
  ci: ['pr','workflow','link'],
  failure: ['id','scope','category'],
  approve: ['scope','category','action'],
  retire: ['scope','category'],
  recall: ['id','scope'],
  clear: ['confirm'], off: [], on: [],
}

function parse(argv) {
  const [cmd,...args] = argv.filter(arg => arg !== '--json')
  const action = cmd === 'metrics' ? args.shift() : cmd === 'lessons' ? 'recall' : 'report'
  requireInput(Object.hasOwn(options,action) && (cmd !== 'metrics' || !['recall','report'].includes(action)),
    'Expected metrics start, finish, ci, failure, approve, retire, on, off or clear')
  const flags = options[action].map(key => [key, {type:['confirm','link','partial'].includes(key) ? 'boolean' : 'string'}])
  const {values} = parseArgs({args, options:Object.fromEntries(flags)})
  return {action, values}
}

export async function tracking(argv) {
  const {action,values:v} = parse(argv)
  const output = (data, message) => console.log(argv.includes('--json') ? JSON.stringify(data) : message)
  if (['on','off','clear'].includes(action)) {
    requireInput(action !== 'clear' || v.confirm, 'Deletion requires --confirm')
    const db = await settings(action)
    return output({enabled:enabled(db),action}, 'Metrics: ' + action)
  }
  const db = history()
  if (action === 'report') {
    const stats = summarize(db, {last:v.last === undefined ? 20 : integer(v.last,1), mode:v.mode})
    const suggestions = proposals(db).slice(0,3)
    const lines = suggestions.map(s => 'Review ' + s.scope + '/' + s.category + ' (' + s.count + ' runs)')
    return output({...stats, proposals:suggestions}, [formatReport(stats),...lines].join('\n'))
  }
  requireInput(enabled(db), 'Metrics disabled')
  const repo = inspect()
  const key = () => runId(repo.gitDir, v.id ?? repo.branch.match(/^feature\/(.+)$/)?.[1])
  const existing = data => {
    const id = key()
    const row = data.runs.find(r => r.id === id)
    requireInput(row, 'Unknown metrics run')
    return row
  }

  // Fetch before locking. Never read a workflow name or executable from stored history.
  const rows = action === 'ci' ? fetchCI(integer(v.pr,1), v.workflow) : []
  let messages
  const saved = await edit(data => {
    switch (action) {
      case 'start': start(data, key(), v.mode); break
      case 'finish': finish(existing(data),v); break
      case 'failure': noteFailure(data,key(),v.scope,v.category); break
      case 'approve': approveLesson(data,v.scope,v.category,v.action); break
      case 'retire': retireLesson(data,v.scope,v.category); break
      case 'recall': messages = recall(data,key(),v.scope); break
      case 'ci': {
        if (v.link) {
          requireInput(repo.branch.startsWith('feature/'), 'Link from the active feature branch')
          const row = existing(data)
          const match = rows.find(item => item.sha === repo.head)
          requireInput(match && (!row.pr || (row.pr === match.pr && row.repo === match.repo)),
            'Cannot link without matching HEAD and PR')
          row.repo = match.repo
          row.pr = match.pr
        }
        data.ci = mergeCI(data.ci,rows)
        break
      }
    }
  })
  requireInput(enabled(saved), 'Metrics disabled')
  if (messages) return output(messages, messages.join('\n'))
  if (action === 'ci') return output({observed:rows.length}, 'CI attempts observed: ' + rows.length)
  output({recorded:action}, 'Recorded ' + action)
}
