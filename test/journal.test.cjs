const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../app/health.js');
const W = require('../app/workout.js');
const demo = require('../app/demo.js');
const day = '2024-03-04';

test('calendar math handles leap days and Monday boundaries', () => {
  assert.equal(H.isDay('2023-02-29'), false);
  assert.equal(H.shiftDay(day, -4), '2024-02-29');
  const record = { date: '2024-03-03', exercises: [{ label: 'Squat', group: 'legs', sets: [{ load: 40, reps: 5 }] }] };
  const log = H.blank();
  log.workouts.push({ ...record, id: '1' }, { ...record, date: day, id: '2' });
  const report = H.overview(log, day);
  assert.deepEqual(report.weeks.slice(-2).map(w => w.sessions), [1, 1]);
  assert.equal(report.areas.find(a => a.id === 'legs').sets, 2);
});

test('demo uses separate, deterministic records', () => {
  const log = demo(H, W, day);
  assert.deepEqual(log, demo(H, W, day));
  assert.equal(H.overview(H.blank(), day).recent, 0);
  assert.ok(H.overview(log, day).recent > 0);
  assert.ok(log.workouts.every(w => w.date <= day));
  assert.equal(H.groupFor('Leg curl'), 'legs');
  assert.equal(H.groupFor('Unknown exercise'), 'other');
});

test('workout timer, checked sets and previous session carryover', () => {
  const d = W.start('push');
  const now = new Date(2024, 2, 4, 10).getTime();
  assert.equal(W.tick(d, 0, 0, now).needsReps, true);
  assert.throws(() => W.record(d, now, '1'));
  Object.assign(d.exercises[0].sets[0], { load: 50, reps: 10 });
  W.tick(d, 0, 0, now);
  W.shiftRest(d, 15, now);
  assert.equal(W.restLeft(d.rest, now + 30000), d.exercises[0].rest - 15);
  assert.equal(W.counts(d).done, 1);
  const record = W.record(d, now, '1');
  assert.equal(record.exercises.length, 1);
  assert.deepEqual(record.exercises[0].sets, [{ load: 50, reps: 10 }]);
  const log = H.blank();
  log.workouts.push(record);
  const next = H.overview(log, day);
  assert.equal(next.next, 'pull');
  assert.equal(next.exercises[0].sessions[0].estimate, 66.7);
  assert.deepEqual(W.start('push', next.exercises).exercises[0].sets[0], { load: 50, reps: 10, done: false });
  W.tick(d, 0, 0, now);
  assert.equal(d.rest, null);
  assert.equal(W.counts(d).done, 0);
});

test('custom lifts deduplicate and do not invent weights', () => {
  const d = W.start('other');
  W.addExercise(d, 'Bent row');
  assert.throws(() => W.addExercise(d, ' bent   ROW '));
  W.addSet(d.exercises[0]);
  assert.equal(W.counts(d).total, 4);
  W.removeSet(d.exercises[0], 3);
  assert.equal(W.counts(d).total, 3);
  const log = H.blank();
  log.workouts.push({ id: '1', date: day, exercises: [{ label: 'Bent row', group: 'back', sets: [{ reps: 10, load: null }] }] });
  assert.equal(H.overview(log, day).exercises[0].sessions[0].estimate, null);
});

test('a single reading replaces the same day and trends need a real comparison', () => {
  const log = H.blank();
  log.weights = H.weighIn([], day, 165);
  log.weights = H.weighIn(log.weights, day, 166);
  assert.equal(log.weights.length, 1);
  assert.equal(H.overview(log, day).delta, null);
  log.weights = H.weighIn(log.weights, H.shiftDay(day, -28), 164.5);
  assert.equal(H.overview(log, day).delta.lb, 1.5);
  assert.throws(() => H.weighIn([], day, NaN));
});

test('run pace uses elapsed seconds and missing values stay absent', () => {
  const run = H.run(day, 3, 1530);
  assert.equal(run.pace, 510);
  assert.equal(run.gain, null);
  assert.equal(run.heart, null);
  assert.throws(() => H.run(day, 0, 500));
  assert.throws(() => H.run(day, 3, 0));
});

test('resolve and reopen preserve issue notes', () => {
  const start = H.updateIssue({ title: 'Example', entries: [], status: 'open' }, day, 'First note');
  const follow = H.updateIssue(start, day, 'Follow-up');
  const closed = H.updateIssue(follow, day, '', 'resolved');
  const reopened = H.updateIssue(closed, day, '', 'open');
  assert.equal(start.entries.length, 1);
  assert.deepEqual(reopened.entries.map(e => e.kind), ['note', 'note', 'resolved', 'reopened']);
});

test('recipes keep amounts, drop list marks and find timers', () => {
  const R = require('../app/recipes.js');
  const r = R.make({ name: ' Stew ', servings: '', kcal: '0', protein: '', ingredients: '- 1.5 cups rice\n\n2 eggs', steps: '1. Bake at 350 for 1 h 30 min\n2) Rest 8-10 minutes' });
  assert.deepEqual(r, { name: 'Stew', servings: null, kcal: 0, protein: null, ingredients: ['1.5 cups rice', '2 eggs'], steps: ['Bake at 350 for 1 h 30 min', 'Rest 8-10 minutes'] });
  assert.deepEqual(r.steps.map(s => R.durations(s)[0].seconds), [5400, 480]);
  assert.deepEqual(R.durations('Bake at 350 F with 2 hams'), []);
  assert.throws(() => R.make({ name: 'Stew', steps: ' ' }));
  assert.equal(R.search([r], 'rice rest').length, 1);
  assert.equal(R.search([r], 'rice tofu').length, 0);
  assert.equal(R.valid({ name: 'x', ingredients: [], steps: [1] }), false);
  assert.ok(demo(H, W, day).recipes.every(R.valid));
});

test('bodyweight estimates use the closest recorded day, keeping the earlier reading on a tie', () => {
  const log = H.blank();
  const exercise = { label: 'Pull-ups', group: 'back', sets: [{ load: 0, reps: 1 }] };
  for (const offset of [-8, -4, -2, -1, 0]) {
    log.workouts.push({ id: String(offset), date: H.shiftDay(day, offset), exercises: [exercise, exercise] });
  }
  const sessions = () => H.overview(log, day).exercises[0].sessions;
  assert.ok(sessions().every(s => s.lifted === null));
  log.weights = [
    { date: H.shiftDay(day, -2), lb: 165 },
    { date: H.shiftDay(day, -6), lb: 155 },
    { date: H.shiftDay(day, -6), lb: 160 },
    { date: H.shiftDay(day, 1), lb: 180 }
  ];
  const result = sessions();
  assert.deepEqual(result.map(s => s.lifted), [155, 155, 165, 165, 165]);
  assert.ok(result.every(s => s.sets.length === 2));
  assert.equal(H.overview(log, day).areas.find(a => a.id === 'back').sets, 10);
});

test('the weight comparison excludes the latest entry and keeps the same 28-day window', () => {
  const log = H.blank();
  const last = { date: day, lb: 140 };
  log.weights.push(last);
  assert.equal(H.overview(log, day).delta, null);
  log.weights.push({ date: H.shiftDay(day, -43), lb: 141 });
  assert.equal(H.overview(log, day).delta, null);
  const before = { date: H.shiftDay(day, -29), lb: 143 };
  log.weights.push({ date: H.shiftDay(day, -27), lb: 144 }, before);
  assert.deepEqual(H.overview(log, day).delta, { from: before, to: last, lb: -3, days: 29 });
});
