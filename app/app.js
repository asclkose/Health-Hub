/* All journal data stays in this document or, by explicit choice, this browser. */
(() => {
  'use strict';
  const H = window.Health, W = window.Workout, R = window.Recipes;
  const $ = id => document.getElementById(id);
  const key = 'health-hub.journal.v1';
  const today = () => H.localDay(Date.now());
  const demo = window.demo(H, W, today());
  let log = demo, snapshot = null, tab = 'Overview', model, plan, timer, reading = null, cook = null, kitchen = null;
  const personal = () => log !== demo;
  const pages = { Overview: dashboard, Workout: workout, Exercises: exercises, Recipes: recipes, Runs: runs, Weight: weight, Issues: issues };

  // User text is always a text node, including issue notes and custom exercise names.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
    }
    node.append(...children.flat(Infinity).filter(c => c != null && c !== false));
    return node;
  }
  // Separate adjacent text cells so a grid never merges their labels.
  const box = (cls, ...parts) => el('div', { class: cls }, parts.flat(Infinity).map(part =>
    typeof part === 'string' || typeof part === 'number' ? el('span', {}, part) : part));
  const row = (...parts) => box('row', parts);
  const small = text => el('span', { class: 'muted' }, text);
  const heading = text => el('h2', {}, text);
  const card = (...parts) => el('section', { class: 'card' }, parts);
  const btn = (label, onclick, cls = '', attrs = {}) => el('button', { type: 'button', class: cls, onclick, ...attrs }, label);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  function niceDate(day) {
    const date = new Date(day + 'T12:00:00');
    return Number.isFinite(date.getTime()) ? dateLabel.format(date) : 'Invalid Date';
  }
  const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const setText = s => (s.load == null ? '' : s.load + ' lb × ') + plural(s.reps, 'rep');
  const empty = msg => el('p', { class: 'empty' }, msg);
  const newest = list => [...list].reverse().sort((a, b) => b.date.localeCompare(a.date));

  function notice(text = '') {
    $('status').hidden = !text;
    $('status').textContent = text;
  }

  function save() {
    if (!personal()) return;
    try {
      if (localStorage.getItem(key) !== snapshot) {
        notice('This log changed in another tab. Your new changes are in memory only. Reopen the log to load the saved version.');
        return;
      }
      const next = JSON.stringify(log);
      localStorage.setItem(key, next);
      snapshot = next;
    } catch {
      notice('Browser storage is unavailable or full. Changes are in memory only.');
    }
  }

  function ask(title, description, ...actions) {
    const modal = document.querySelector('dialog');
    $('dialogTitle').textContent = title;
    $('explain').textContent = description;
    $('choices').replaceChildren(btn('Cancel', () => modal.close()), ...actions.map(([label, action, cls]) =>
      btn(label, () => { modal.close(); action(); }, cls || 'primary')));
    modal.showModal();
  }

  function switchLog(next, stored = null) {
    model = H.overview(next, today());
    log = next;
    snapshot = stored;
    plan = reading = cook = kitchen = null;
    go('Overview');
  }

  function openLog() {
    try {
      const stored = localStorage.getItem(key);
      const data = stored === null ? H.blank() : JSON.parse(stored);
      if (data.version !== 1 || ![data.weights, data.workouts, data.runs, data.issues].every(Array.isArray)) throw Error();
      data.recipes ??= []; // logs saved before the Recipes tab
      if (!Array.isArray(data.recipes) || !data.recipes.every(R.valid)) throw Error();
      switchLog(data, stored);
    } catch {
      switchLog(demo);
      notice('Could not open browser storage. Existing records were left alone.');
    }
  }

  $('storage').onclick = () => {
    if (!personal()) {
      ask('Use this browser for your log?', 'Your log is separate from the demo. Entries and workout drafts are saved here without encryption. Anyone using this browser profile can read them. Clearing site data removes them.', ['Open my log', openLog]);
      return;
    }
    ask('My log', 'This browser is the only copy. Returning to the demo keeps saved entries on this device.',
      ['Show demo', () => switchLog(demo)],
      ['Erase my log', () => ask('Erase this log?', 'All entries and the workout draft in this browser will be permanently lost.',
        ['Erase everything', () => {
          try { localStorage.removeItem(key); switchLog(demo); }
          catch { notice('Could not erase storage. Try clearing this site’s data in your browser.'); }
        }, 'danger']), 'danger']);
  };

  // An erase in a second tab should also hide the first tab's copy.
  window.addEventListener('storage', event => {
    if (!personal() || (event.key !== null && event.key !== key)) return;
    if (event.newValue === null) {
      document.querySelector('dialog').close();
      switchLog(demo);
      notice('This log was cleared in another tab.');
    } else notice('Another tab updated this log. Reopen it to see the saved changes.');
  });

  function go(page) {
    tab = page;
    notice();
    render();
    $('title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  // Only completed records affect the overview. Tabs and draft changes can reuse it.
  function commit(message) {
    model = null;
    saveAndRender(message);
  }

  function saveAndRender(message) {
    notice(message);
    save();
    render();
  }

  for (const name of Object.keys(pages)) $('nav').append(btn(name, () => { if (name === 'Recipes') reading = cook = null; go(name); }));

  function render() {
    clearTimeout(timer);
    const day = today();
    if (model?.today !== day) model = H.overview(log, day);
    plan ||= model.next;
    $('mode').textContent = personal() ? 'On this device' : 'Demo data';
    $('storage').textContent = personal() ? 'Manage log' : 'Use my log';
    $('title').textContent = tab;
    $('today').textContent = niceDate(model.today);
    document.title = tab + ' · Health Hub';
    for (const b of $('nav').children) {
      if (b.textContent === tab) {
        b.setAttribute('aria-current', 'page');
        if ($('nav').scrollWidth > $('nav').clientWidth) {
          $('nav').scrollLeft += b.getBoundingClientRect().left - $('nav').getBoundingClientRect().left;
        }
      } else b.removeAttribute('aria-current');
    }
    $('privacy').textContent = personal()
      ? 'Saved in this browser only. Open Manage log to return to the demo or erase your entries.'
      : 'Fictional demo data. Demo changes reset on reload. Choose Use my log to keep your own entries.';
    $('view').replaceChildren(pages[tab]());
    updateTimer();
  }

  function svg(tag, props) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
    return node;
  }

  function chart(values, label, mini = false) {
    if (values.length < 2) return mini ? null : empty('Log two readings to see a trend.');
    const width = mini ? 140 : 540, height = mini ? 35 : 128;
    const low = Math.min(...values), high = Math.max(...values);
    const graph = svg('svg', { viewBox: '0 0 ' + width + ' ' + height, class: mini ? 'spark' : 'chart', role: 'img', 'aria-label': label });
    const path = values.map((v, i) => [5 + (width - 10) * i / (values.length - 1),
      low === high ? height / 2 : height - 5 - (height - 10) * (v - low) / (high - low)]);
    graph.append(svg('polygon', { points: [[5, height], ...path, [width - 5, height]].join(' '), fill: 'currentColor', opacity: 0.08 }),
      svg('polyline', { points: path.join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': mini ? 2 : 3, 'stroke-linejoin': 'round' }));
    const [cx, cy] = path.at(-1);
    graph.append(svg('circle', { cx, cy, r: mini ? 3 : 4, fill: 'currentColor' }));
    return graph;
  }

  function metric(page, label, value, units, detail, series) {
    return btn([row(small(label), el('span', { class: 'arrow', 'aria-hidden': 'true' })),
      box('number', value, small(units)), chart(series, label + ' history', true), small(detail)], () => go(page), 'metric card');
  }

  function dashboard() {
    const { weeks, weights, runs, exercises, recent, areas, open } = model;
    const run = runs.at(-1), weight = weights.at(-1);
    const tiles = box('tiles',
      metric('Workout', 'Workouts', recent, 'sessions', 'Last 28 days', weeks.map(w => w.sessions)),
      metric('Exercises', 'Exercises', exercises.length, 'lifts', exercises.filter(e => e.signal.id === 'growing').length + ' trending up', weeks.map(w => w.lifts)),
      metric('Runs', 'Last run', run ? clock(run.pace) : '—', run ? '/ mi' : '', run ? run.miles + ' mi · ' + niceDate(run.date) : 'No runs yet', runs.slice(-14).map(r => r.pace)),
      metric('Weight', 'Latest weight', weight?.lb ?? '—', weight ? 'lb' : '', weight ? niceDate(weight.date) : 'No weigh-ins yet', weights.slice(-14).map(w => w.lb)));
    const most = Math.max(1, ...weeks.map(w => w.sessions));
    const bars = box('bars', weeks.map(w => {
      const chart = svg('svg', { width: '100%', height: 96, 'aria-hidden': 'true' });
      const h = Math.max(2, 96 * w.sessions / most);
      chart.append(svg('rect', { x: '12%', width: '76%', height: h, y: 96 - h, rx: 3, fill: 'currentColor' }));
      const label = niceDate(w.from) + ' · ' + plural(w.sessions, 'session');
      return el('div', { title: label, 'aria-label': label, role: 'img' }, w.sessions, chart);
    }));
    const frequency = card(row(heading('Weekly sessions'), small('12 weeks')), bars,
      row(small(niceDate(weeks[0].from)), small('This week')));
    const top = Math.max(1, ...areas.map(a => a.sets));
    const balance = card(row(heading('Sets by area'), small('28 days')),
      recent ? areas.filter(a => a.sets).sort((a, b) => b.sets - a.sets).map(a =>
        box('area', a.label, el('progress', { value: a.sets, max: top, 'aria-label': a.label }), a.sets))
        : empty('Complete a workout to see your training mix.'));
    const activity = card(row(heading('Recent workouts'), btn('View history', () => go('Workout'), 'link')), history(3),
      btn('Issues · ' + open + ' open →', () => go('Issues'), 'link'));
    return box('stack', tiles, box('columns', box('stack', planner(), activity), box('stack', frequency, balance)));
  }

  function planner() {
    const draft = log.draft;
    if (draft) {
      const { done, total } = W.counts(draft);
      return card(heading(cap(draft.day) + ' in progress'), el('p', {}, done + ' of ' + total + ' sets complete'),
        btn('Resume workout →', () => go('Workout'), 'primary full'));
    }
    const select = box('switch', W.DAYS.map(d => btn(cap(d), () => {
      plan = d;
      render();
      $('day-' + d).focus({ preventScroll: true });
    }, '', { id: 'day-' + d, 'aria-pressed': String(plan === d) })));
    const list = W.PLANS[plan].map(label => {
      const prev = model.exercises.find(e => e.label.toLowerCase() === label.toLowerCase())?.sessions.at(-1);
      return box('line', label, small(prev ? setText(prev.sets[0]) : '3 blank sets'));
    });
    return el('section', { class: 'card plan' }, heading('Next workout'), select,
      list.length ? [small('First set from each exercise'), list] : empty('Build a workout from scratch.'),
      btn('Start workout →', () => { log.draft = W.start(plan, model.exercises); go('Workout'); save(); }, 'primary full'));
  }

  function history(count = Infinity) {
    return newest(log.workouts).slice(0, count).map(w =>
      el('details', {}, el('summary', {}, cap(w.day) + ' · ' + niceDate(w.date)),
        w.exercises.map(e => box('line', e.label, small(e.sets.map(setText).join(', ')))),
        removeFrom('workouts', w)))
      .concat(log.workouts.length ? [] : [empty('Your finished workouts will appear here.')]);
  }

  function form(fields, label, submit) {
    return el('form', { autocomplete: 'off', onsubmit: event => {
      event.preventDefault();
      try { submit(new FormData(event.currentTarget)); }
      catch (err) { notice(err.message); }
    } }, fields, el('button', { class: 'primary', type: 'submit' }, label));
  }
  const field = (label, name, attrs = {}) => el('label', {}, label,
    el('input', { name, type: 'text', required: true, maxlength: 80, ...attrs }));
  const dateField = () => field('Date', 'date', { type: 'date', value: today(), max: today() });
  const numeric = (label, name, min, max, step = 1, required = true) =>
    field(label, name, { type: 'number', min, max, step, required, inputmode: step === 1 ? 'numeric' : 'decimal' });

  function updateTimer() {
    clearTimeout(timer);
    const cooking = $('kitchen');
    if (cooking && kitchen && !document.hidden) {
      const left = Math.max(0, Math.ceil((kitchen.endsAt - Date.now()) / 1000));
      cooking.textContent = left ? clock(left) : 'Time’s up';
      if (left) timer = setTimeout(updateTimer, 500);
    }
    const output = $('remaining');
    if (!output || !log.draft?.rest || document.hidden) return;
    const left = W.restLeft(log.draft.rest, Date.now());
    output.textContent = left > 0 ? clock(left) : 'Done';
    if (left > 0) timer = setTimeout(updateTimer, 500);
  }
  document.addEventListener('visibilitychange', updateTimer);

  function restBar(draft) {
    if (!draft.rest) return null;
    const adjust = seconds => { W.shiftRest(draft, seconds, Date.now()); save(); updateTimer(); };
    return box('rest', small('Rest'), el('strong', { id: 'remaining', role: 'timer' }),
      btn('−15s', () => adjust(-15)), btn('+15s', () => adjust(15)),
      btn('Skip', () => { draft.rest = null; saveAndRender(); }));
  }

  function workout() {
    const draft = log.draft;
    if (!draft) return box('columns', planner(), card(heading('Workout history'), history()));
    const { done, total } = W.counts(draft);
    const finish = () => {
      const now = Date.now();
      const record = W.record(draft, now, String(now));
      log.workouts.push(record);
      model = null;
      log.draft = null;
      plan = null;
      go('Overview');
      notice(cap(record.day) + ' complete · ' + plural(done, 'set') + ' logged.');
      save();
    };
    const add = form(field('Exercise name', 'name', { placeholder: 'e.g. Step up', pattern: '.*\\S.*' }), 'Add exercise', data => {
      W.addExercise(draft, data.get('name'), model.exercises);
      saveAndRender();
      $('load-' + (draft.exercises.length - 1) + '-0').focus();
    });
    const session = box('session-head', row(heading(cap(draft.day) + ' workout'), small(done + ' / ' + total + ' sets')),
      el('progress', { max: total || 1, value: done, 'aria-label': 'Workout progress' }), restBar(draft));
    return box('stack workout', session, draft.exercises.map((exercise, i) => exerciseCard(draft, exercise, i)), card(add),
      row(btn('Discard', () => ask('Discard workout?', 'Your completed workouts will stay in the log.',
        ['Discard draft', () => { log.draft = null; saveAndRender(); }, 'danger']), 'link'),
      btn('Finish workout', () => ask('Finish workout?', 'Only the ' + plural(done, 'checked set') + ' will be logged.',
        ['Finish', finish]), 'primary', { disabled: done === 0 })));
  }

  function exerciseCard(draft, exercise, i) {
    const rest = el('select', { 'aria-label': 'Rest after ' + exercise.name, onchange: e => {
      exercise.rest = Number(e.target.value);
      save();
    } }, W.REST_CHOICES.map(n => el('option', { value: n, selected: exercise.rest === n }, clock(n))));
    const remove = () => {
      draft.exercises.splice(i, 1);
      if (draft.rest?.after === exercise.name) draft.rest = null;
      saveAndRender();
    };
    const lines = exercise.sets.map((set, j) => {
      const id = i + '-' + j;
      function numberInput(kind, title, min, max, step) {
        return el('input', { id: kind + '-' + id, 'aria-label': exercise.name + ' set ' + (j + 1) + ' ' + title,
          value: set[kind] ?? '', type: 'number', min, max, step, disabled: set.done,
          placeholder: kind === 'reps' ? 'Reps' : 'Optional', required: kind === 'reps',
          inputmode: kind === 'reps' ? 'numeric' : 'decimal',
          oninput: e => {
            const input = e.target;
            set[kind] = input.validity.valid && input.value !== '' ? input.valueAsNumber : null;
            save();
          } });
      }
      const load = numberInput('load', 'weight in pounds', 0, 2000, 0.01);
      const reps = numberInput('reps', 'reps', 1, 200, 1);
      const tick = btn(set.done ? '✓' : 'Done', () => {
        if (!load.reportValidity() || !reps.reportValidity()) return;
        W.tick(draft, i, j, Date.now());
        saveAndRender();
        $('tick-' + id).focus({ preventScroll: true });
      }, 'tick', { id: 'tick-' + id, 'aria-pressed': String(set.done), 'aria-label': 'Complete ' + exercise.name + ' set ' + (j + 1) });
      return box('set', j + 1, load, reps, tick);
    });
    return card(row(heading(exercise.name), el('label', { class: 'inline' }, 'Rest', rest)),
      box('set labels', 'Set', 'lb', 'Reps', ''), lines,
      row(btn('+ Set', () => { W.addSet(exercise); saveAndRender(); }, '', { disabled: exercise.sets.length >= W.MAX_SETS }),
        btn('− Set', () => { W.removeSet(exercise, exercise.sets.length - 1); saveAndRender(); }, '',
          { disabled: exercise.sets.length === 1 || exercise.sets.at(-1).done }),
        btn('Remove', () => exercise.sets.some(s => s.done)
          ? ask('Remove exercise?', 'This will discard its checked sets.', ['Remove exercise', remove, 'danger']) : remove(), 'link')));
  }

  function exercises() {
    const list = box('stack');
    // These nodes belong to this view only. Reuse session histories and charts while filtering.
    const details = new Map();
    function historyFor(e) {
      if (details.has(e)) {
        const existing = details.get(e);
        existing.open = false;
        return existing;
      }
      const best = e.best ? setText(e.best.top) : 'Reps only';
      const values = e.sessions.filter(s => s.estimate !== null).map(s => s.estimate);
      const entry = el('details', {}, el('summary', {}, e.label, small(best + ' · ' + e.signal.label)),
        el('p', {}, e.signal.text + ' ' + plural(e.count, 'training day') + '.'),
        values.length > 1 && [small('Estimated one-rep maximum · lb'), chart(values, e.label + ' estimated maximum')],
        [...e.sessions].reverse().map(s => box('line', niceDate(s.date), small(s.sets.map(setText).join(', ')))));
      details.set(e, entry);
      return entry;
    }
    function filter(value) {
      const query = value.toLowerCase().trim();
      const rows = model.exercises.filter(e => e.label.toLowerCase().includes(query));
      list.replaceChildren();
      if (!rows.length) list.append(empty(model.exercises.length ? 'No matching exercises.' : 'Finish a workout to start tracking exercises.'));
      for (const group of H.GROUPS) {
        const entries = rows.filter(e => e.group === group.id);
        if (entries.length) list.append(card(heading(group.label), entries.map(historyFor)));
      }
    }
    filter('');
    return box('stack', el('input', { type: 'search', placeholder: 'Search exercises', 'aria-label': 'Search exercises',
      oninput: e => filter(e.target.value) }), list, small('Strength trends use estimated maximums from sets of up to 15 reps. Estimates are approximate.'));
  }

  function removeFrom(collection, item) {
    return btn('Delete', () => ask('Delete entry?', 'This entry will be removed from your log.',
      ['Delete entry', () => { log[collection] = log[collection].filter(row => row !== item); commit('Entry deleted.'); }, 'danger']), 'link');
  }

  function series(title, list, value, format) {
    const points = list.slice(-30);
    return card(heading(title), chart(points.map(value), title),
      points.length > 1 ? row(...[points[0], points.at(-1)].map(rec =>
        small(format(value(rec)) + ' · ' + niceDate(rec.date)))) : null);
  }

  const facts = r => [r.servings && plural(r.servings, 'serving'), r.kcal !== null && r.kcal + ' kcal', r.protein !== null && r.protein + ' g protein']
    .filter(Boolean).join(' · ');
  const items = (tag, list) => el(tag, { class: 'items' }, list.map(line => el('li', {}, line)));
  // One timer, by wall clock, so it stays right while another tab is open. It is not saved.
  const kitchenBar = () => kitchen && box('rest', small(kitchen.name + ' · ' + kitchen.label), el('strong', { id: 'kitchen', role: 'timer' }),
    btn('Stop timer', () => { kitchen = null; render(); }));

  function recipes() {
    if (reading && cook !== null) return cooking();
    if (reading) return reader();
    const list = box('stack');
    function filter(value) {
      const rows = R.search(log.recipes, value).sort((a, b) => a.name.localeCompare(b.name));
      list.replaceChildren(...(rows.length ? rows.map(r => btn([el('strong', {}, r.name), small(facts(r) || plural(r.steps.length, 'step'))],
        () => { reading = r; go('Recipes'); }, 'metric card')) : [empty(log.recipes.length ? 'No matching recipes.' : 'Your recipes will appear here.')]));
    }
    filter('');
    const area = (label, name, required) => el('label', {}, label, el('textarea', { name, required, maxlength: 12000, rows: 5 }));
    const add = form([field('Name', 'name', { pattern: '.*\\S.*' }),
      box('pair', numeric('Servings (optional)', 'servings', 1, 100, 1, false), numeric('Calories each (optional)', 'kcal', 0, 10000, 1, false)),
      numeric('Protein each (g, optional)', 'protein', 0, 1000, 0.1, false),
      area('Ingredients, one per line', 'ingredients', false), area('Steps, one per line', 'steps', true)], 'Save recipe', data => {
      const recipe = R.make(Object.fromEntries(data));
      log.recipes.push(recipe);
      commit('Recipe saved.');
    });
    return box('stack', kitchenBar(), box('columns', box('stack', el('input', { type: 'search', placeholder: 'Search recipes or ingredients',
      'aria-label': 'Search recipes', oninput: e => filter(e.target.value) }), list), card(heading('Add a recipe'), add)));
  }

  function reader() {
    const r = reading;
    return box('stack', btn('← All recipes', () => { reading = null; go('Recipes'); }, 'link'), kitchenBar(),
      card(heading(r.name), facts(r) && small(facts(r)), btn('Cook step by step →', () => { cook = 0; go('Recipes'); }, 'primary full')),
      box('columns', card(heading('Ingredients'), r.ingredients.length ? items('ul', r.ingredients) : empty('None listed.')),
        card(heading('Steps'), items('ol', r.steps))),
      btn('Delete recipe', () => ask('Delete recipe?', 'This recipe will be removed from your log.', ['Delete', () => {
        log.recipes = log.recipes.filter(item => item !== r);
        reading = null;
        commit('Recipe deleted.');
      }, 'danger']), 'link'));
  }

  function cooking() {
    const r = reading, last = cook === r.steps.length - 1;
    const turn = to => { cook = to; render(); $('step').focus({ preventScroll: true }); };
    const times = R.durations(r.steps[cook]);
    return box('cook stack', kitchenBar(), card(row(heading(r.name), btn('Close', () => { cook = null; go('Recipes'); }, 'link')),
      small('Step ' + (cook + 1) + ' of ' + r.steps.length),
      el('p', { class: 'step', id: 'step', tabindex: '-1' }, r.steps[cook]),
      times.length > 0 && box('wrap-row', times.map(t => btn('Start ' + t.label + ' timer', () => {
        const start = () => { kitchen = { name: r.name, label: t.label, endsAt: Date.now() + t.seconds * 1000 }; render(); };
        if (kitchen && kitchen.endsAt > Date.now()) ask('Replace the timer?', 'The ' + kitchen.label + ' timer is still running.', ['Start new timer', start]);
        else start();
      }))),
      row(btn('Back', () => turn(cook - 1), 'back', { disabled: cook === 0 }),
        btn(last ? 'Finish' : 'Next', () => { if (last) { cook = null; go('Recipes'); } else turn(cook + 1); }, 'primary next')),
      r.ingredients.length > 0 && el('details', {}, el('summary', {}, 'Ingredients'), items('ul', r.ingredients))));
  }

  function runs() {
    const fields = [dateField(), numeric('Distance (mi)', 'miles', 0.01, 1000, 0.01),
      box('pair', numeric('Minutes', 'minutes', 0, 9999), numeric('Seconds', 'seconds', 0, 59)),
      numeric('Elevation gain (ft, optional)', 'gain', 0, 100000, 1, false),
      numeric('Average heart rate (bpm, optional)', 'heart', 1, 300, 1, false)];
    const add = form(fields, 'Log run', data => {
      const optional = name => data.get(name) === '' ? null : Number(data.get(name));
      log.runs.push(H.run(data.get('date'), Number(data.get('miles')), Number(data.get('minutes')) * 60 + Number(data.get('seconds')),
        optional('gain'), optional('heart')));
      commit('Run logged.');
    });
    return box('columns', card(heading('Add a run'), add), box('stack',
      series('Pace per mile', model.runs, r => r.pace, clock),
      card(heading('Run history'), log.runs.length ? newest(log.runs).map(r => el('details', {},
        el('summary', {}, niceDate(r.date), small(r.miles + ' mi · ' + clock(r.pace) + '/mi')),
        row(clock(r.seconds) + ' elapsed', r.gain !== null && r.gain + ' ft', r.heart !== null && r.heart + ' bpm', removeFrom('runs', r))))
        : empty('No runs recorded.'))));
  }

  function weight() {
    const { weights, delta } = model;
    const add = form([dateField(), numeric('Weight (lb)', 'lb', 0.1, 2000, 0.1)], 'Save weight', data => {
      const date = data.get('date');
      const write = () => { log.weights = H.weighIn(log.weights, date, Number(data.get('lb'))); commit('Weight recorded.'); };
      if (log.weights.some(w => w.date === date)) ask('Replace reading?', 'There is already a reading for ' + niceDate(date) + '.', ['Replace', write]);
      else write();
    });
    return box('columns', box('stack', card(heading('Weigh in'), add),
      series('Weight trend', weights, w => w.lb, lb => lb + ' lb'),
      delta && small((delta.lb > 0 ? '+' : '') + delta.lb + ' lb over ' + delta.days + ' days')),
      card(heading('All readings'), weights.length ? [...weights].reverse().map(w =>
        box('line', niceDate(w.date), w.lb + ' lb', removeFrom('weights', w))) : empty('No readings recorded.')));
  }

  function issues() {
    const add = form([field('Title', 'title', { pattern: '.*\\S.*' }), field('First note', 'note', { maxlength: 500, pattern: '.*\\S.*' })],
      'Add issue', data => {
        log.issues.unshift(H.updateIssue({ title: data.get('title').trim(), status: 'open', entries: [] }, today(), data.get('note')));
        commit('Issue added.');
      });
    const items = [...log.issues].sort((a, b) => a.status.localeCompare(b.status));
    return box('columns', card(heading('New issue'), add, el('p', { class: 'muted' }, 'A personal journal only. Entries are not reviewed or monitored.')),
      box('stack', items.length ? items.map(issue => {
        const update = (note, status) => {
          const updated = H.updateIssue(issue, today(), note, status);
          log.issues.splice(log.issues.indexOf(issue), 1);
          log.issues.unshift(updated);
          commit('Issue updated.');
        };
        const done = issue.status === 'resolved';
        return card(row(heading(issue.title), small(cap(issue.status))),
          issue.entries.map(e => el('p', {}, small(niceDate(e.date) + ' · '), e.note || cap(e.kind))),
          form(field('Follow-up', 'note', { maxlength: 500, pattern: '.*\\S.*' }), 'Add note', data => update(data.get('note'))),
          row(btn(done ? 'Reopen' : 'Resolve', () => update('', done ? 'open' : 'resolved')), removeFrom('issues', issue)));
      }) : empty('No issues recorded.')));
  }

  render();
})();
