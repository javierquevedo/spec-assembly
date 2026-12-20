import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync, spawnSync} from 'node:child_process'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const cli = fileURLToPath(new URL('factory.mjs', import.meta.url))
const policyFile = '.spec-assembly/impact.json'
const policy = {
  version:1,
  mandatory:['test', 'lint'],
  rules:[
    {paths:['src/'], checks:['unit', 'test']},
    {paths:['src/old name.ts'], checks:['rename-source']},
    {paths:['other/new name.ts'], checks:['rename-target']},
    {paths:['delete.ts'], checks:['delete']},
    {paths:['stage.ts'], checks:['stage']},
    {paths:['worktree.ts'], checks:['worktree']},
    {paths:['docs/'], checks:['docs']},
  ],
}

function fixture(t, policyData = JSON.stringify(policy)) {
  const cwd = mkdtempSync(join(tmpdir(), 'factory-impact-'))
  t.after(() => rmSync(cwd, {force:true, recursive:true}))
  const git = (...args) => execFileSync('git', args, {cwd, stdio:['ignore', 'pipe', 'pipe']})
  const put = (file, content = 'edited') => {
    mkdirSync(dirname(join(cwd, file)), {recursive:true})
    writeFileSync(join(cwd, file), content)
  }
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'fixture@example.org')
  git('config', 'user.name', 'Fixture')
  git('config', 'commit.gpgsign', 'false')
  if (policyData !== null) put(policyFile, policyData)
  for (const file of ['src/old name.ts', 'delete.ts', 'stage.ts', 'worktree.ts', 'other/keep.ts']) put(file, 'original')
  git('add', '.')
  git('commit', '-qm', 'base')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('switch', '-qc', 'feature/impact')
  const call = (args = ['--base', 'origin/main'], directory = cwd) => {
    const result = spawnSync(process.execPath, [cli, 'impact', ...args, '--json'], {cwd:directory, encoding:'utf8'})
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return JSON.parse(result.stdout)
  }
  return {cwd, git, put, call}
}

function assertFull(result) {
  assert.equal(result.scope, 'full')
  assert.ok(result.reason)
  assert.deepEqual(result.checks, ['full'])
}

test('impact unions committed, staged, unstaged and untracked paths, including both rename sides', t => {
  const {cwd, git, put, call} = fixture(t)
  git('mv', 'src/old name.ts', 'other/new name.ts')
  git('rm', 'delete.ts')
  git('commit', '-qm', 'rename and delete')
  put('stage.ts')
  git('add', 'stage.ts')
  put('stage.ts', 'original') // An unstaged reversal does not hide the staged edit.
  put('worktree.ts')
  put('docs/new space.md')
  assert.deepEqual(call(), {
    scope:'focused', reason:'matched policy',
    checks:['delete', 'docs', 'lint', 'rename-source', 'rename-target', 'stage', 'test', 'unit', 'worktree'],
  })
  assert.deepEqual(call(undefined, join(cwd, 'other')), call())
})

test('impact selects from the common ancestor when the comparison base moves', t => {
  const {git, put, call} = fixture(t)
  git('switch', '-q', 'main')
  put('unrelated-on-main.ts')
  git('add', '.')
  git('commit', '-qm', 'main-only change')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('switch', '-q', 'feature/impact')
  put('src/feature.ts')
  git('add', '.')
  git('commit', '-qm', 'feature-only change')
  assert.deepEqual(call().checks, ['lint', 'test', 'unit'])
})

test('impact falls back for unmatched paths, no changes, missing base and invalid base', t => {
  const {put, call} = fixture(t)
  assertFull(call())
  put('docs/report.md')
  assert.deepEqual(call().checks, ['docs', 'lint', 'test'])
  assertFull(call([]))
  assertFull(call(['--base', 'not-a-ref']))
  put('docs-other/report.md')
  assertFull(call())
})

test('impact reports full when a rename crosses the set of known paths', t => {
  const {git, call} = fixture(t)
  git('mv', 'other/keep.ts', 'src/known.ts')
  assertFull(call())
  git('commit', '-qm', 'move unknown path')
  assertFull(call())
})

test('impact reports full for policy changes in the worktree, index or commits', t => {
  const {put, git, call, cwd} = fixture(t)
  put(policyFile, JSON.stringify({...policy, mandatory:['build']}))
  assertFull(call())
  git('add', policyFile)
  put(policyFile, JSON.stringify(policy))
  assertFull(call())
  git('commit', '-qm', 'policy change')
  assertFull(call())
  rmSync(join(cwd, policyFile))
  assertFull(call())
})

test('impact accepts empty mandatory and deduplicates all matching check IDs', t => {
  const {put, call} = fixture(t, JSON.stringify({
    version:1, mandatory:[], rules:[
      {paths:['docs/'], checks:['docs', 'spell']},
      {paths:['docs/guide.md'], checks:['spell', 'links']},
    ],
  }))
  put('docs/guide.md')
  assert.deepEqual(call().checks, ['docs', 'links', 'spell'])
})

test('impact reports full for missing and invalid policies', async t => {
  const invalidPolicies = [
    null, '{', '{}', JSON.stringify({...policy, version:2}),
    JSON.stringify({...policy, mandatory:'test'}),
    JSON.stringify({...policy, rules:[]}),
    JSON.stringify({...policy, rules:[{paths:['../src'], checks:['unit']}]}),
    JSON.stringify({...policy, rules:[{paths:['src/'], checks:['unit; write-file']}]}),
    JSON.stringify({...policy, rules:[{paths:['src/'], checks:['full']}]}),
    JSON.stringify({...policy, rules:[{paths:['src/'], checks:[]}]}),
    Buffer.concat([Buffer.from('{"version":1,"mandatory":[],"rules":[{"paths":["src/'),
      Buffer.from([255]), Buffer.from('"],"checks":["unit"]}]}')]),
  ]
  for (const policyData of invalidPolicies) await t.test(String(policyData), child => {
    const {put, call} = fixture(child, policyData)
    put('src/new.ts')
    assertFull(call())
  })
})

test('impact reports full for hidden index paths', t => {
  const {git, put, call} = fixture(t)
  git('update-index', '--assume-unchanged', 'worktree.ts')
  put('worktree.ts')
  put('src/new.ts')
  assertFull(call())
})

test('impact reports full for unresolved merge conflicts', t => {
  const {git, put, call} = fixture(t)
  git('switch', '-q', 'main')
  put('stage.ts', 'main edit')
  git('commit', '-qam', 'main edit')
  git('switch', '-q', 'feature/impact')
  put('stage.ts', 'feature edit')
  git('commit', '-qam', 'feature edit')
  assert.throws(() => git('merge', 'main'))
  assertFull(call())
})

test('impact reports full for a policy supplied by an ignored local file', t => {
  const {git, put, call} = fixture(t, null)
  put('.gitignore', `${policyFile}\n`)
  git('add', '.gitignore')
  git('commit', '-qm', 'ignore policy')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  put(policyFile, JSON.stringify(policy))
  put('src/local.ts')
  assertFull(call())
})

test('impact is deterministic and leaves the repository and factory state untouched', t => {
  const {cwd, git, put, call} = fixture(t)
  put('src/local.ts')
  put('stage.ts')
  git('add', 'stage.ts')
  const index = join(cwd, '.git', 'index')
  const status = git('--no-optional-locks', 'status', '--porcelain=v1', '-z')
  const refs = git('show-ref')
  const indexBefore = readFileSync(index)
  const indexTime = statSync(index).mtimeMs
  const stateDir = join(cwd, '.git', 'factory-runs')
  const first = call()
  assert.equal(first.scope, 'focused')
  assert.equal(existsSync(stateDir), false)
  put('.git/factory-runs/impact.json', 'existing state')
  assert.deepEqual(call(), first)
  assert.equal(readFileSync(join(stateDir, 'impact.json'), 'utf8'), 'existing state')
  assert.deepEqual(readFileSync(index), indexBefore)
  assert.equal(statSync(index).mtimeMs, indexTime)
  assert.deepEqual(git('show-ref'), refs)
  assert.deepEqual(git('--no-optional-locks', 'status', '--porcelain=v1', '-z'), status)
})

test('impact safely falls back in a repository without a first commit', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'empty-impact-'))
  t.after(() => rmSync(cwd, {recursive:true, force:true}))
  execFileSync('git', ['init','-q'], {cwd})
  const result = execFileSync(process.execPath, [cli,'impact','--base','HEAD','--json'], {cwd})
  assertFull(JSON.parse(result))
})
