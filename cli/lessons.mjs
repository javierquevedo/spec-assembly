const actions = {
  'browser-timeout': {
    'check-consent-overlay': 'Check the consent overlay before measuring navigation controls.',
    'inspect-browser-waits': 'Inspect the browser wait condition and verify the interaction is ready before asserting its result.',
  },
  'test-failure': {
    'reproduce-focused-test': 'Reproduce the failing test in isolation, inspect its assumptions and rerun affected regression checks.',
  },
  'lint-failure': {
    'inspect-lint-diagnostics': 'Inspect the reported lint violations before making targeted corrections and rerunning lint.',
  },
  'build-failure': {
    'verify-build-prerequisites': 'Verify the build prerequisites and configuration before rerunning the required build.',
  },
  'ci-failure': {
    'inspect-failed-job': 'Inspect the failed CI job and reproduce its failing check before proposing a correction.',
  },
  'dependency-failure': {
    'verify-runtime-lockfile': 'Verify the declared runtime and dependency lockfile before retrying dependency installation.',
  },
};

const validScope = scope => typeof scope === 'string' && scope.length <= 40 &&
  /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(scope);
const validCategory = category => typeof category === 'string' && Object.hasOwn(actions, category);
const validId = id => typeof id === 'string' && /^[a-f0-9]{1,64}$/.test(id);
const finished = run => Number.isSafeInteger(run.finished) && run.finished >= 0;
const key = (scope, category) => `${scope}/${category}`;
const samePair = (item, scope, category) => item.scope === scope && item.category === category;

function checkPair(scope, category) {
  if (!validScope(scope)) throw new Error('Invalid lesson scope ID');
  if (!validCategory(category)) throw new Error('Unknown failure category');
}

function findRun(db, id) {
  const run = validId(id) && db.runs.find(run => run.id === id);
  if (!run) throw new Error('Unknown metrics run');
  return run;
}

export function noteFailure(db, id, scope, category) {
  checkPair(scope, category);
  const run = findRun(db, id);
  run.failures ??= [];
  if (!run.failures.some(item => samePair(item, scope, category))) {
    run.failures.push({scope, category});
  }
}

function recurrence(db) {
  const groups = new Map();
  for (const run of db.runs) {
    if (!finished(run) || !validId(run.id)) continue;
    for (const {scope, category} of run.failures ?? []) {
      if (!validScope(scope) || !validCategory(category)) continue;
      const id = key(scope, category);
      if (!groups.has(id)) groups.set(id, {scope, category, evidence: new Set()});
      groups.get(id).evidence.add(run.id);
    }
  }
  return groups;
}

export function proposals(db) {
  const groups = recurrence(db);
  const reviewed = new Set(db.lessons.map(lesson => key(lesson.scope, lesson.category)));
  return [...groups.keys()].sort().filter(id => !reviewed.has(id))
    .map(id => groups.get(id)).filter(group => group.evidence.size >= 2)
    .map(({scope, category, evidence}) => ({scope, category, count: evidence.size}));
}

export function approveLesson(db, scope, category, action) {
  checkPair(scope, category);
  if (typeof action !== 'string' || !Object.hasOwn(actions[category], action)) {
    throw new Error('Unknown corrective action for failure category');
  }
  const existing = db.lessons.find(item => samePair(item, scope, category));
  if (existing?.retired) throw new Error('Lesson has been retired');
  const group = recurrence(db).get(key(scope, category));
  if (!group || group.evidence.size < 2) throw new Error('Lesson requires two distinct completed runs');
  const evidence = [...group.evidence].sort().slice(0, 2);
  if (existing) Object.assign(existing, {action, evidence});
  else db.lessons.push({scope, category, action, evidence});
}

export function retireLesson(db, scope, category) {
  checkPair(scope, category);
  const lesson = db.lessons.find(item => samePair(item, scope, category));
  if (!lesson) throw new Error('Unknown reviewed lesson');
  lesson.retired = true;
}

export function recall(db, id, scope) {
  if (!validScope(scope)) throw new Error('Invalid lesson scope ID');
  const run = findRun(db, id);
  if (finished(run)) return [];
  const seen = run.recalledLessons ?? [];
  // Count separators too so joined output remains within the character limit.
  let characters = seen.reduce((total, item) => total + item.characters + 1, 0);
  const recalled = [];
  const groups = recurrence(db);
  const matching = db.lessons.filter(lesson => lesson.scope === scope && !lesson.retired && validCategory(lesson.category))
    .sort((a, b) => a.category.localeCompare(b.category));
  for (const lesson of matching) {
    if (seen.length >= 3) break;
    const lessonKey = key(scope, lesson.category);
    if (seen.some(item => item.key === lessonKey)) continue;
    const group = groups.get(lessonKey);
    if (!Array.isArray(lesson.evidence) || new Set(lesson.evidence).size < 2 ||
      !lesson.evidence.every(id => group?.evidence.has(id))) continue;
    if (!Object.hasOwn(actions[lesson.category], lesson.action)) continue;
    const message = actions[lesson.category][lesson.action];
    if (characters + message.length + 1 > 600) continue;
    seen.push({key: lessonKey, characters: message.length});
    characters += message.length + 1;
    recalled.push(message);
  }
  if (recalled.length) run.recalledLessons = seen;
  return recalled;
}
