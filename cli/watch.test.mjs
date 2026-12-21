import assert from 'node:assert/strict'
import test from 'node:test'
import { watch } from './watch.mjs'

const first = 'a'.repeat(40)
const second = 'b'.repeat(40)

function fixture(heads, statuses) {
  return args => {
    assert.equal(args[1], '12')
    if (args[0] === 'view') return {status:0, stdout:heads.shift()}
    if (args.includes('--watch')) return {status:statuses[0]}
    const status = statuses.shift()
    return {status, stdout:status ? 'failed' : 'passed'}
  }
}

test('returns only the final summary and preserves failure', () => {
  for (const status of [0, 1]) {
    assert.deepEqual(watch('12', fixture([first, first], [status])),
      {sha:first, status, output:status ? 'failed' : 'passed'})
  }
})

test('discards stale success and waits on the replacement commit', () => {
  assert.deepEqual(watch('12', fixture([first, second, second, second], [0, 1])),
    {sha:second, status:1, output:'failed'})
})

test('rejects missing head evidence and invalid PR numbers', () => {
  assert.throws(() => watch('12', fixture([''], [])), /verify PR head/)
  assert.throws(() => watch('--help'), /PR number/)
})

test('waits again when the summary contains a new pending check', () => {
  assert.equal(watch('12', fixture([first, first, first, first], [8, 0])).status, 0)
})
