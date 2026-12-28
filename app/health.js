// Calendar, exercise and training summaries. Inputs are local calendar dates and pounds.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.Health = api;
})(globalThis, function () {
  'use strict';
  const DAY_MS = 86400000;
  const isDay = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const at = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === value;
  };
  const dayNumber = day => Math.round(Date.parse(day + 'T00:00:00Z') / DAY_MS);
  const shiftDay = (day, n) => new Date((dayNumber(day) + n) * DAY_MS).toISOString().slice(0, 10);
  const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);
  const localDay = now => {
    const d = new Date(now), pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const monday = day => shiftDay(day, -((dayNumber(day) + 3) % 7)); // 1970-01-01 was a Thursday
  const round = (n, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

  // ---------- Exercise names and areas ----------
  const GROUPS = [
    { id: 'chest', label: 'Chest' }, { id: 'back', label: 'Back' }, { id: 'shoulders', label: 'Shoulders' },
    { id: 'arms', label: 'Arms' }, { id: 'legs', label: 'Legs' }, { id: 'core', label: 'Core' },
    { id: 'cardio', label: 'Cardio' }, { id: 'other', label: 'Other' }
  ];
  // First match wins, so the exceptions sit above the general words ("leg curl" before "curl").
  const GROUP_RULES = [
    ['cardio', /\b(run|running|jog|treadmill|walk|walking|hike|rowing machine|erg|boxing|yoga|pilates|bike|biking|cycling|swim|swimming|elliptical|stair|sprints?|tennis|basketball|climbing|cardio)\b/],
    ['core', /\b(crunch|crunches|plank|core|abs?|sit[- ]?ups?|(hanging|lying|captain).*(leg|knee) raises?|russian twists?|woodchops?|pallof|dead bug|carry|carries)\b/],
    ['legs', /\b(squats?|deadlifts?|rdls?|lunges?|leg|calf|calves|glutes?|hamstrings?|hip|adductors?|abductors?|step[- ]?ups?)\b/],
    ['shoulders', /\b(shoulders?|lateral raises?|front raises?|overhead press|ohp|face pulls?|rear delts?|delts?|shrugs?|upright row)\b/],
    ['arms', /\b(curls?|biceps?|triceps?|pushdowns?|skull|dips?|forearms?|wrist)\b/],
    ['chest', /\b(bench|chest|fly|flys|flyes|pec|push[- ]?ups?|butterfly|incline|decline|press)\b/],
    ['back', /\b(rows?|pull ?downs?|pull[- ]?ups?|chin[- ]?ups?|lats?|back|pullovers?)\b/]
  ];
  const groupFor = name => (GROUP_RULES.find(([, rule]) => rule.test(name.toLowerCase())) || ['other'])[0];

  // Compare the latest entry to an actual reading near the start of the period.
  function weightChange(weights, days) {
    const last = weights[weights.length - 1];
    if (!last) return null;
    const target = shiftDay(last.date, -days);
    const near = weights.slice(0, -1).filter(row => Math.abs(daysBetween(row.date, target)) <= Math.max(3, days / 2))
      .sort((a, b) => Math.abs(daysBetween(a.date, target)) - Math.abs(daysBetween(b.date, target)))[0];
    return near ? { from: near, to: last, lb: round(last.lb - near.lb), days: daysBetween(near.date, last.date) } : null;
  }

  // ---------- Exercise statistics ----------
  const oneRepMax = (load, reps) => reps === 1 ? load : load * (1 + reps / 30); // Epley: an estimate
  const nearestWeight = (weights, day) => weights.length ? weights.reduce((best, row) =>
    Math.abs(daysBetween(row.date, day)) < Math.abs(daysBetween(best.date, day)) ? row : best).lb : null;

  function buildExercises(workouts, weights, today) {
    const all = new Map();
    for (const workout of workouts) for (const item of workout.exercises) {
      if (!item.sets.length) continue;
      const key = item.label.toLowerCase();
      if (!all.has(key)) all.set(key, { label: item.label, group: item.group, sessions: [] });
      const exercise = all.get(key);
      let session = exercise.sessions.find(s => s.id === workout.id);
      if (!session) exercise.sessions.push(session = { id: workout.id, date: workout.date, sets: [] });
      session.sets.push(...item.sets);
    }
    return [...all.values()].map(exercise => {
      exercise.sessions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      const known = exercise.sessions.flatMap(s => s.sets);
      // Pull-ups and dips move the body too, so the estimate needs the body weight of that time.
      exercise.bodyweight = /pull-?ups?|chin-?ups?|\bdips?\b/i.test(exercise.label) || known.some(set => set.load !== null && set.load <= 0);
      for (const session of exercise.sessions) {
        const sets = session.sets.filter(set => set.load !== null && set.reps);
        session.top = sets.length ? sets.reduce((a, b) => b.load > a.load || (b.load === a.load && b.reps > a.reps) ? b : a) : null;
        const body = exercise.bodyweight ? nearestWeight(weights, session.date) : 0;
        const estimates = body === null ? [] : sets.filter(set => set.reps <= 15 && body + set.load > 0).map(set => oneRepMax(body + set.load, set.reps) - body);
        session.estimate = estimates.length ? round(Math.max(...estimates)) : null;
        session.lifted = estimates.length ? body + session.estimate : null;
        session.volume = !exercise.bodyweight && sets.length && sets.length === session.sets.length ? Math.round(sets.reduce((sum, set) => sum + set.load * set.reps, 0)) : null;
      }
      const tops = exercise.sessions.filter(s => s.top), dates = exercise.sessions.map(s => s.date);
      exercise.best = tops.length ? tops.reduce((a, b) => b.top.load > a.top.load || (b.top.load === a.top.load && b.top.reps > a.top.reps) ? b : a) : null;
      const estimated = exercise.sessions.filter(s => s.estimate !== null);
      exercise.bestEstimate = estimated.length ? estimated.reduce((a, b) => b.lifted > a.lifted ? b : a) : null;
      exercise.last = dates[dates.length - 1];
      exercise.first = dates[0];
      exercise.count = new Set(dates).size;
      exercise.recent = new Set(dates.filter(d => d > shiftDay(today, -28) && d <= today)).size;
      exercise.every = exercise.count > 1 ? Math.round(daysBetween(exercise.first, exercise.last) / (exercise.count - 1)) : null;
      exercise.signal = signal(estimated);
      return exercise;
    }).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last) || a.label.localeCompare(b.label));
  }

  // Compare the better of the last two sessions to the earlier best.
  // Stalling: three sessions in a row without a new best. Needs three sessions with numbers to say anything.
  function signal(sessions) {
    const n = sessions.length;
    if (n < 3) return { id: "early", label: "Building history", text: "A trend needs three sessions with a strength estimate." };
    const best = list => list.reduce((a, b) => b.lifted > a.lifted ? b : a);
    const recent = best(sessions.slice(-2)), before = best(sessions.slice(0, -2));
    const change = (recent.lifted / before.lifted - 1) * 100;
    const record = best(sessions), since = n - 1 - sessions.indexOf(record);
    if (change >= 1) return { id: 'growing', label: 'Growing', change: round(change, 0), text: `Up ${round(change, 0)}% on your earlier best.` };
    if (change <= -7) return { id: 'dropping', label: 'Dropping', change: round(change, 0), text: `Your last two sessions were ${Math.abs(round(change, 0))}% under your best from ${before.date}.` };
    if (since >= 3) return { id: 'stalling', label: 'Stalling', change: round(change, 0), text: `No new best in ${since} sessions.` };
    return { id: 'holding', label: 'Holding', change: round(change, 0), text: 'Level with your best so far.' };
  }

  const trained = workout => workout.exercises.some(e => e.sets.length);
  function weeks(workouts, today, count = 12) {
    const start = monday(today);
    return Array.from({ length: count }, (_, i) => {
      const from = shiftDay(start, (i - count + 1) * 7), to = shiftDay(from, 6);
      const own = workouts.filter(w => trained(w) && w.date >= from && w.date <= to);
      return { from, to, sessions: own.length, lifts: new Set(own.flatMap(w => w.exercises.map(e => e.label.toLowerCase()))).size };
    });
  }
  function balance(workouts, today, days = 28) {
    const from = shiftDay(today, -days);
    return GROUPS.map(group => {
      let sets = 0, last = null;
      for (const workout of workouts) for (const item of workout.exercises) {
        if (!item.sets.length || item.group !== group.id) continue;
        if (!last || workout.date > last) last = workout.date;
        if (workout.date > from && workout.date <= today) sets += item.sets.length;
      }
      return { ...group, sets, last };
    });
  }


  function chronological(records) {
    return [...records].sort((a, b) => a.date.localeCompare(b.date));
  }

  function weighIn(records, date, lb) {
    if (!isDay(date) || !Number.isFinite(lb) || lb < 0.1) throw new Error('Enter a date and a positive weight.');
    return chronological([...records.filter(r => r.date !== date), { date, lb: round(lb) }]);
  }

  function run(date, miles, seconds, gain = null, heart = null) {
    if (!isDay(date) || !Number.isFinite(miles) || miles <= 0 || !Number.isInteger(seconds) || seconds <= 0 ||
        (gain !== null && (!Number.isInteger(gain) || gain < 0)) ||
        (heart !== null && (!Number.isInteger(heart) || heart < 1))) throw new Error('Check the run details.');
    return { date, miles, seconds, gain, heart, pace: Math.round(seconds / miles) };
  }

  function updateIssue(issue, date, text, status = issue.status) {
    if (!isDay(date) || !['open', 'resolved'].includes(status)) throw new Error('Invalid issue update.');
    const note = text.trim();
    if (!note && issue.status === status) throw new Error('Write a follow-up first.');
    const kind = status === issue.status ? 'note' : status === 'open' ? 'reopened' : 'resolved';
    return { title: issue.title, status, entries: [...issue.entries, { date, note, kind }] };
  }

  function blank() {
    return { version: 1, workouts: [], weights: [], runs: [], issues: [], recipes: [], draft: null };
  }

  function overview(log, today) {
    const workouts = log.workouts.filter(w => w.date <= today);
    const weights = chronological(log.weights.filter(w => w.date <= today));
    const exercises = buildExercises(workouts, weights, today);
    const recent = workouts.filter(w => w.date > shiftDay(today, -28)).length;
    const last = day => workouts.filter(w => w.day === day).map(w => w.date).sort().at(-1) || '';
    const next = ['push', 'pull', 'legs'].sort((a, b) => last(a).localeCompare(last(b)))[0];
    return { today, recent, exercises, next, weeks: weeks(workouts, today), areas: balance(workouts, today),
      weights, delta: weightChange(weights, 28), runs: chronological(log.runs.filter(r => r.date <= today)),
      open: log.issues.filter(i => i.status === 'open').length };
  }

  return { GROUPS, localDay, isDay, shiftDay, daysBetween, groupFor, overview, weighIn, run, updateIssue, blank };
});
