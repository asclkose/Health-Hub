// Pure workout state transitions. Durations are seconds, loads are pounds.
(function (root, factory) {
  const api = factory(typeof module === 'object' ? require('./health.js') : root.Health);
  if (typeof module === 'object') module.exports = api;
  else root.Workout = api;
})(globalThis, function (Health) {
  'use strict';
  const MAX_EXERCISES = 30, MAX_SETS = 20, MAX_NAME = 80;
  const DAYS = ['push', 'pull', 'legs', 'other'];
  const REST_CHOICES = [45, 60, 90, 120, 150, 180, 240, 300];
  const text = (value, max) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const BIG = /\b(squats?|deadlifts?|rdls?|bench|press|rows?|pull[- ]?ups?|chin[- ]?ups?|dips?|lunges?|hip thrusts?|leg press)\b/i;
  const SMALL = /\b(lateral|raises?|curls?|pushdowns?|extensions?|fly|flyes|pec deck|face pulls?|calf|crunch|plank|shrugs?|kickbacks?)\b/i;
  const restFor = name => SMALL.test(name) && !/\b(leg press|bench press)\b/i.test(name) ? 90 : BIG.test(name) ? 150 : 90;

  const PLANS = {
    push: ['Bench press', 'Overhead press', 'Triceps pushdown'],
    pull: ['Cable row', 'Lat pulldown', 'Dumbbell curl'],
    legs: ['Squat', 'Romanian deadlift', 'Calf raise'],
    other: []
  };
  function exercise(name, history = []) {
    name = text(name, MAX_NAME);
    if (!name) throw new Error('Enter an exercise name.');
    const previous = history.find(e => e.label.toLowerCase() === name.toLowerCase())?.sessions.at(-1);
    const sets = previous ? previous.sets.slice(0, MAX_SETS).map(({ load, reps }) => ({ load, reps, done: false }))
      : Array.from({ length: 3 }, () => ({ load: null, reps: null, done: false }));
    return { name, rest: restFor(name), sets };
  }

  function start(day, history = []) {
    if (!DAYS.includes(day)) throw new Error('Choose a workout.');
    return { day, startedAt: null, rest: null, exercises: PLANS[day].map(name => exercise(name, history)) };
  }

  function addExercise(session, name, history) {
    const item = exercise(name, history);
    if (session.exercises.length >= MAX_EXERCISES) throw new Error('This workout is full.');
    if (session.exercises.some(e => e.name.toLowerCase() === item.name.toLowerCase())) throw new Error('Exercise already added.');
    session.exercises.push(item);
  }

  function addSet(exercise) {
    if (exercise.sets.length >= MAX_SETS) return exercise;
    const last = exercise.sets[exercise.sets.length - 1];
    exercise.sets.push({ load: last ? last.load : null, reps: last ? last.reps : null, done: false });
    return exercise;
  }
  const removeSet = (exercise, index) => { exercise.sets.splice(index, 1); return exercise; };
  // Ticking a set starts the workout clock if it hasn't started, and starts the rest timer.
  function tick(session, exerciseIndex, setIndex, now) {
    const exercise = session.exercises[exerciseIndex], set = exercise && exercise.sets[setIndex];
    if (!set) return { session, rest: null };
    if (!set.done && !set.reps) return { session, rest: null, needsReps: true };
    set.done = !set.done;
    set.at = set.done ? now : null;
    if (set.done && !session.startedAt) session.startedAt = now;
    const rest = set.done ? { startedAt: now, endsAt: now + exercise.rest * 1000, seconds: exercise.rest, after: exercise.name, setNumber: setIndex + 1 } : null;
    session.rest = rest || (session.rest && session.rest.after === exercise.name ? null : session.rest);
    return { session, rest: session.rest };
  }
  const restLeft = (rest, now) => rest ? Math.round((rest.endsAt - now) / 1000) : null;
  function shiftRest(session, seconds, now) {
    if (!session.rest) return session;
    session.rest.endsAt = Math.max(now, session.rest.endsAt + seconds * 1000);
    return session;
  }

  const counts = session => {
    const sets = session.exercises.flatMap(e => e.sets);
    return { done: sets.filter(s => s.done).length, total: sets.length, left: sets.filter(s => !s.done).length };
  };


  // Finished records contain only checked sets. No draft or rest timer metadata escapes.
  function record(session, now, id) {
    const exercises = session.exercises.map(e => ({
      label: e.name, group: Health.groupFor(e.name),
      sets: e.sets.filter(s => s.done && Number.isInteger(s.reps) && s.reps > 0).map(({ reps, load }) => ({ reps, load }))
    })).filter(e => e.sets.length);
    if (!exercises.length) throw new Error('Complete at least one set first.');
    return { id, day: session.day, date: Health.localDay(session.startedAt ?? now), exercises };
  }

  return { DAYS, REST_CHOICES, MAX_SETS, PLANS, exercise, start, addExercise, addSet, removeSet, tick, restLeft, shiftRest, counts, record };
});
