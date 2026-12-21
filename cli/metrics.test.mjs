import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('factory.mjs', import.meta.url))
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'assembly-observe-'))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const git = (...args) => execFileSync('git', args, {cwd:root,stdio:'pipe'})
  git('init','-q','-b','feature/demo')
  git('config','user.name','Local')
  git('config','user.email','example@example.org')
  git('config','commit.gpgsign','false')
  writeFileSync(join(root,'package.json'),JSON.stringify({scripts:{
    test:'node -e "console.log(123);process.exit(require(\'fs\').existsSync(\'fixed\')?0:1)"',
  }}))
  git('add','package.json')
  git('commit','-qm','base')
  const history = join(root,'.git/spec-assembly/factory-runs/history.json')
  const data = () => JSON.parse(readFileSync(history))
  function call(command, expected=0, env={}) {
    const args = Array.isArray(command) ? command : command.split(' ')
    const result = spawnSync(process.execPath,[cli,...args,'--json'],{
      cwd:root,encoding:'utf8',env:{...process.env,SPEC_ASSEMBLY_METRICS:'on',...env},
    })
    assert.equal(result.status,expected,command+' '+result.stdout+result.stderr)
    return JSON.parse(result.stdout)
  }
  return {root,git,history,data,call}
}

test('complete and partial usage, deterministic reads, no private text, opt out and deletion',t=>{
  const {root,history,call,data}=fixture(t)
  assert.equal(call('report').local.completed,0)
  assert.ok(!existsSync(history))
  call('metrics start --mode fast --id confidential')
  call('metrics start --mode fast --id confidential')
  call('metrics finish --id confidential --source codex --input 100 --cached 101 --output 20',2)
  call('metrics finish --id confidential --input 100 --cached 60 --output 20 --source codex --agents 2 --interventions 0 --approval-ms skipped')
  call('metrics start --mode fast')
  call('metrics finish --partial --source claude --output 30')
  const {local}=call('report --mode fast')
  assert.equal(local.completed,2)
  assert.equal(local.tokens.median,120)
  assert.equal(local.tokens.partial,1)
  assert.equal(local.approval.skipped,1)
  assert.equal(local.interventions.median,0)
  assert.equal(local.active.samples,0)
  const raw=readFileSync(history,'utf8')
  assert.ok(!raw.includes(root) && !raw.includes('confidential'))
  assert.deepEqual(call('report'),call('report'))
  assert.equal(raw,readFileSync(history,'utf8'))
  call('report --last 0',2)
  call('report --mode other',2)
  call('metrics start --id other --mode full',2,{SPEC_ASSEMBLY_METRICS:'off'})
  call('metrics off')
  call('metrics clear',2)
  assert.equal(data().runs.length,2)
  call('metrics clear --confirm')
  assert.deepEqual(data(),{version:1,runs:[],ci:[],lessons:[],disabled:true})
  call('metrics on')
  assert.equal(data().disabled,false)
})

test('anonymous agent and model rows reconcile usage without interfering with old runs or opt-out',t=>{
  const {call,data}=fixture(t)
  const rows = [
    {agent:'coordinator',model:'gpt-5.3-codex',input:100,cached:80,output:15},
    {agent:'coordinator',model:'gpt-5.4',input:50,cached:40,output:5},
    {agent:'worker-1',model:'gpt-5.3-codex',input:20,cached:10,output:10}
  ]
  const args = ['metrics','finish','--agents','2','--source','codex','--input','170','--cached','130','--output','30']
  const record = (value, status=0, extra=[], env={}) => call([...args,...extra,'--by-agent',value],status,env)
  call('metrics start --mode standard')
  const before = data()
  const invalidRows = [
    [], null, {}, [null],
    [{...rows[0],agent:'person@example.org'},...rows.slice(1)],
    [{...rows[0],agent:'worker-0'},...rows.slice(1)],
    [{...rows[0],model:'https://private/token'},...rows.slice(1)],
    [{...rows[0],model:'private name'},...rows.slice(1)],
    [{...rows[0],prompt:'private'},...rows.slice(1)],
    [{...rows[0],input:'100'},...rows.slice(1)],
    [{...rows[0],input:100.1},...rows.slice(1)],
    [{...rows[0],output:-1},...rows.slice(1)],
    [{...rows[0],output:Number.MAX_SAFE_INTEGER+1},...rows.slice(1)],
    [{...rows[0],cached:101},...rows.slice(1)],
    [{...rows[0],cached:79},...rows.slice(1)],
    [{...rows[0],model:rows[1].model},...rows.slice(1)],
    rows.map((row,i)=>({...row,agent:`worker-${i+1}`}))
  ]
  for (const invalid of ['{private',...invalidRows.map(value=>JSON.stringify(value))]) {
    const failed = record(invalid,2)
    assert.doesNotMatch(failed.message,/private|person@example/)
    assert.deepEqual(data(),before)
  }
  record(JSON.stringify(rows),2,['--agents','1'])
  record(JSON.stringify(rows),2,[],{SPEC_ASSEMBLY_METRICS:'off'})
  assert.deepEqual(data(),before)
  record(JSON.stringify(rows,null,2))
  assert.deepEqual(data().runs[0].tokens.byAgent,rows)
  const firstFinished = data().runs[0].finished
  call('metrics finish --agents 3',2)
  call('metrics finish --interventions 0')
  assert.equal(data().runs[0].finished,firstFinished)
  call('metrics start --mode standard --id partial')
  const partial = {agent:'worker-2',model:'unknown',input:1,cached:0,output:2}
  call(['metrics','finish','--id','partial','--partial','--agents','3','--source','codex','--input','1','--cached','0','--output','2','--by-agent',JSON.stringify([partial])])
  call('metrics start --mode fast --id legacy')
  call('metrics finish --id legacy --source codex --input 100 --output 100')
  const report = call('report')
  assert.equal(report.local.tokens.median,200)
  assert.deepEqual(report.local.tokens.byAgent,{samples:2,unavailable:1,runs:[
    {mode:'standard',source:'codex',partial:true,rows:[partial]},
    {mode:'standard',source:'codex',partial:false,rows}
  ]})
  assert.deepEqual(call('report --mode fast').local.tokens.byAgent,{samples:0,unavailable:1,runs:[]})
  assert.equal(call('report --mode standard --last 1').local.tokens.byAgent.runs[0].partial,true)
  call('metrics off')
  record(JSON.stringify(rows),2)
  assert.deepEqual(call('report'),report)
})

test('verified repair cycles, interrupted measurement and optional history errors do not change gates',t=>{
  const {root,call,data,history,git}=fixture(t)
  call('init demo --mode full --design D1 --plan P1 --require test')
  call('record approve design D1')
  call('record approve plan P1')
  call('record scope fixed')
  call('verify test',1)
  assert.equal(data().runs[0].attempts[0].status,'failed')
  call('record repair test')
  const db=data()
  db.runs[0].attempts.push({id:'cut-short',status:'running'})
  writeFileSync(history,JSON.stringify(db))
  writeFileSync(join(root,'fixed'),'private source')
  git('add','fixed')
  call('verify test')
  const [row]=data().runs
  assert.deepEqual(row.attempts.map(a=>a.status),['failed','interrupted','passed'])
  assert.equal(row.repairs,1)
  assert.equal(row.retries,0)
  assert.ok(row.attempts[2].durationMs>0)
  assert.ok(!JSON.stringify(row).includes('private'))
  call('metrics finish')
  assert.equal(call('report').local.checks.partial,1)
  writeFileSync(history,'{broken')
  call('verify test')
  assert.ok(call('preflight').ready)
  assert.equal(readFileSync(history,'utf8'),'{broken')
})

test('concurrent linked worktrees share metrics but keep run and approval state separate',async t=>{
  const {root,git,call,data}=fixture(t)
  const other=join(root,'second')
  git('worktree','add','-qb','feature/other',other)
  await Promise.all([root,other].map(cwd=>promisify(execFile)(process.execPath,
    [cli,'metrics','start','--id','same','--mode','standard'],{cwd,env:{...process.env,SPEC_ASSEMBLY_METRICS:'on'}})))
  assert.equal(new Set(data().runs.map(row=>row.id)).size,2)
  assert.equal(call('report').local.open,2)
  call('resume',1)
})

test('review suggestions need two runs and lesson recall stays scoped across processes',t=>{
  const {call}=fixture(t)
  const pair='--category browser-timeout --scope catalogue'
  for(const id of ['one','two']){
    call('metrics start --mode standard --id '+id)
    call('metrics failure --id '+id+' '+pair)
    call('metrics finish --id '+id)
  }
  assert.equal(call('report').proposals[0].count,2)
  call('metrics approve '+pair+' --action check-consent-overlay')
  call('metrics start --mode fast')
  assert.deepEqual(call('lessons --scope storage'),[])
  assert.equal(call('lessons --scope catalogue').length,1)
  assert.deepEqual(call('lessons --scope catalogue'),[])
  call('metrics retire '+pair)
  assert.deepEqual(call('report').proposals,[])
})

test('late instrumentation never treats missing attempts as complete, and corrupt history can be cleared',t=>{
  const {call,history,data}=fixture(t)
  call('init demo --mode full --design D1 --plan P1 --require test',0,{SPEC_ASSEMBLY_METRICS:'off'})
  assert.ok(!existsSync(history))
  call('record approve design D1')
  call('record approve plan P1')
  call('record scope fixed')
  call('verify test',1)
  call('metrics finish')
  assert.equal(call('report').local.checks.partial,1)
  writeFileSync(history,'{broken')
  call('metrics clear',2)
  assert.equal(readFileSync(history,'utf8'),'{broken')
  call('metrics clear --confirm')
  assert.deepEqual(data(),{version:1,runs:[],ci:[],lessons:[],disabled:true})
})
