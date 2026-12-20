import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync, spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const cli = fileURLToPath(new URL('factory.mjs', import.meta.url))
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'assembly-'))
  t.after(() => rmSync(cwd, {force:true, recursive:true}))
  const git = (...args) => execFileSync('git', args, {cwd})
  const put = (file, data) => writeFileSync(join(cwd,file),data)
  git('init','-q','-b','main')
  git('config','user.email','fixture@example.org')
  git('config','user.name','Fixture')
  put('package.json', JSON.stringify({scripts:{
    test:'node -e "console.log(123)"', fail:'node -e "process.exit(1)"',
    mutate:'node -e "require(\'fs\').writeFileSync(\'new\',\'changed\')"'
  }}))
  git('add','package.json')
  git('commit','-qm','base')
  const call = (line, code=0) => {
    const result = spawnSync(process.execPath,[cli,...line.split(' '),'--json'], {cwd,encoding:'utf8'})
    assert.equal(result.status,code,line+' '+result.stdout+result.stderr)
    return JSON.parse(result.stdout)
  }
  const state = join(cwd,'.git/factory-runs/demo.json')
  function start(checks) {
    git('switch','-qc','feature/demo')
    call('init demo --mode full --design D1 --plan P1 --require '+checks)
    put('file','initial')
    call('record scope file')
    call('record approve design D1')
    call('record approve plan P1')
  }
  return {git, call, put, state, start, cwd}
}

test('fresh processes, staged identity, revisions and branch boundaries', t => {
  const {git,call,put,start,state,cwd} = fixture(t)
  assert.equal(call('inspect').run,null)
  call('init demo --mode full --design D1 --plan P1 --require test',1)
  call('resume',1)
  assert.ok(!existsSync(state))
  start('test,AC1')
  call('preflight',1)
  call('record manual test passed brief',2)
  call('verify test')
  call('record manual AC1 passed brief')
  call('preflight',1)
  git('add','file')
  assert.ok(call('preflight').ready)
  assert.deepEqual(call('resume').paths,['file'])
  git('config','core.filemode','false')
  git('add','--chmod=+x','file')
  call('preflight',1)
  git('add','--chmod=-x','file')
  const before = readFileSync(state)
  assert.match(execFileSync(process.execPath,[cli,'resume'],{cwd,encoding:'utf8'}),/READY FOR REVIEW/)
  assert.deepEqual(readFileSync(state),before)
  put('file','edit')
  assert.equal(call('preflight',1).checks[0].status,'stale')
  put('file','initial')
  put('other','unrelated')
  git('add','other')
  call('verify test')
  call('record manual AC1 passed brief')
  assert.match(call('preflight',1).next,/outside/)
  const revised = call('record revise plan P2')
  assert.equal(revised.design.decision,'approved')
  assert.equal(revised.checks[0].status,'stale')
  call('record approve plan P1',1)
  call('verify test',1)
  git('commit','-qm','change')
  assert.match(call('resume').next,/HEAD/)
  git('switch','-q','main')
  call('preflight --id demo',1)
  call('status --id ../bad',2)
  put('.git/factory-runs/demo.json','{"version":9}')
  call('status --id demo',2)
})

test('retries and repair gates survive repeated invocations',t => {
  const {call,start} = fixture(t)
  start('fail,AC1')
  call('verify fail',1)
  call('record retry fail')
  call('verify fail',1)
  call('record retry fail',1)
  for (let i=1;i<=2;i++) {
    call('record repair fail')
    assert.equal(call('resume').checks[0].repairs,i)
    call('verify fail',1)
  }
  call('record repair fail',1)
  call('verify fail',1)
  assert.match(call('resume').next,/Independent/)
  call('record manual AC1 failed review')
  call('record repair AC1')
  assert.equal(call('record manual AC1 passed review').checks[1].status,'passed')
})

test('missing scripts, prerequisite blocks, interrupted check and input drift',t => {
  const {call,start,state,put,git} = fixture(t)
  start('test,missing,mutate')
  call('verify missing',2)
  put('package.json',JSON.stringify({scripts:{test:'node -e "process.exit(1)"'}}))
  call('verify test',1)
  call('record block test')
  git('restore','package.json')
  call('verify test',1)
  call('record resolve test')
  const recovered = call('verify test').checks[0]
  assert.equal(recovered.repairs + recovered.retries, 0)
  const data = JSON.parse(readFileSync(state))
  Object.assign(data.checks[0],{status:'running',attempt:'old',pid:2147483647,key:'0'.repeat(64)})
  put('.git/factory-runs/demo.json',JSON.stringify(data))
  assert.match(call('resume').next,/Interrupted/)
  call('verify test')
  assert.equal(call('verify mutate',1).checks[2].status,'pending')
  call('preflight',1)
})
