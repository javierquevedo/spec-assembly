import {test} from 'node:test';
import assert from 'node:assert/strict';
import {noteFailure, proposals, approveLesson, retireLesson, recall} from './lessons.mjs';

const scope = 'catalogue';
const category = 'browser-timeout';
const action = 'check-consent-overlay';
const guidance = 'Check the consent overlay before measuring navigation controls.';
const fixture = () => ({runs: [{id: 'aa', finished: 0}, {id: 'bb'}, {id: 'cc'}], lessons: []});
function repeat(db, scope, category, action) {
  for (const id of ['aa', 'bb']) noteFailure(db, id, scope, category);
  db.runs[1].finished = 1;
  approveLesson(db, scope, category, action);
}

test('requires recurring failures in distinct completed runs and records reviewed evidence', () => {
  const db = fixture();
  noteFailure(db, 'aa', scope, category);
  noteFailure(db, 'aa', scope, category);
  noteFailure(db, 'bb', scope, category);
  noteFailure(db, 'cc', 'navigation', category);
  assert.deepEqual(db.runs[0].failures, [{scope, category}]);
  db.runs.push(structuredClone(db.runs[0]));
  assert.deepEqual(proposals(db), []);
  assert.throws(() => approveLesson(db, scope, category, action), /two distinct completed runs/);
  db.runs[1].finished = 1;
  assert.deepEqual(proposals(db), [{scope, category, count: 2}]);
  assert.deepEqual(recall(db, 'cc', scope), []);
  approveLesson(db, scope, category, action);
  assert.deepEqual(db.lessons, [{scope, category, action, evidence: ['aa', 'bb']}]);
  assert.deepEqual(proposals(db), []);
  assert.deepEqual(recall(db, 'cc', 'navigation'), []);
  assert.deepEqual(recall(db, 'cc', scope), [guidance]);
  const resumed = JSON.parse(JSON.stringify(db));
  assert.deepEqual(recall(resumed, 'cc', scope), []);
  assert.deepEqual(recall(db, 'aa', scope), []);
});

test('recall limits apply through multiple scopes and calls, and retirement suppresses future guidance', () => {
  const db = fixture();
  repeat(db, scope, category, action);
  repeat(db, scope, 'test-failure', 'reproduce-focused-test');
  repeat(db, scope, 'lint-failure', 'inspect-lint-diagnostics');
  repeat(db, scope, 'ci-failure', 'inspect-failed-job');
  repeat(db, 'navigation', category, action);
  const messages = [...recall(db, 'cc', 'navigation'), ...recall(db, 'cc', scope)];
  assert.equal(messages.length, 3);
  assert.ok(messages.join('\n').length <= 600);
  assert.deepEqual(recall(db, 'cc', scope), []);
  assert.deepEqual(recall(db, 'cc', 'navigation'), []);
  retireLesson(db, scope, category);
  retireLesson(db, scope, category);
  db.runs.push({id: 'dd'});
  const remaining = recall(db, 'dd', scope);
  assert.equal(remaining.length, 3);
  assert.ok(!remaining.includes(guidance));
  assert.deepEqual(proposals(db), []);
  assert.throws(() => approveLesson(db, scope, category, action), /retired/);
});

test('rejects unknown IDs, payload strings, and corrective actions outside the category catalogue', () => {
  const db = fixture();
  const inputs = [
    () => noteFailure(db, 'aa', 'https://private.example', category),
    () => noteFailure(db, 'aa', 'a'.repeat(41), category),
    () => noteFailure(db, 'aa', scope, 'execute private command'),
    () => noteFailure(db, 'unknown', scope, category),
    () => approveLesson(db, scope, category, 'echo secret'),
    () => approveLesson(db, scope, category, 'inspect-failed-job'),
    () => retireLesson(db, scope, category),
    () => recall(db, 'cc', 'https://private.example'),
  ];
  for (const input of inputs) assert.throws(input, Error);
  assert.deepEqual(db, fixture());
});

test('only recall guidance supported by the retained evidence and known catalogue action', () => {
  const db = fixture();
  repeat(db, scope, category, action);
  db.lessons[0].action = 'private command';
  assert.deepEqual(recall(db, 'cc', scope), []);
  db.lessons[0].action = action;
  db.runs = db.runs.filter(run => run.id !== 'aa');
  assert.deepEqual(recall(db, 'cc', scope), []);
});
