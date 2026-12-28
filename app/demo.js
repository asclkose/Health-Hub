// A deterministic, fictional journal generated relative to the day it is opened.
(function (root) {
  function demo(H, W, today) {
    const log = H.blank();
    const date = offset => H.shiftDay(today, offset);
    const samples = [[85, 40, 25], [70, 65, 15], [95, 75, 50]];
    const frequency = [2, 3, 2, 4, 3, 2, 4, 3, 4, 2, 3, 3];
    for (let week = 0; week < 12; week++) {
      for (let i = 0; i < frequency[week]; i++) {
        const kind = log.workouts.length % 3;
        const day = W.DAYS[kind];
        const exercises = W.PLANS[day].map((label, j) => {
          const load = samples[kind][j] + 5 * Math.floor(week / (3 + j));
          return { label, group: H.groupFor(label), sets: Array.from({ length: 3 - (j === 2 ? 1 : 0) },
            (_, n) => ({ load, reps: 8 + week % 3 - n })) };
        });
        log.workouts.push({ day, id: 'sample-' + log.workouts.length, date: date(-84 + week * 7 + i * 2), exercises });
      }
    }
    for (let i = 0; i < 12; i++) {
      const miles = [2.5, 3, 4, 3.1][i % 4];
      const pace = 600 - 7 * i + [0, 21, -9][i % 3];
      log.runs.push(H.run(date(i * 6 - 67), miles, Math.round(pace * miles), 40 + 20 * (i % 5), 135 + i % 6));
    }
    for (let i = 0; i < 24; i++) {
      log.weights.push({ date: date(i * 2 - 46), lb: Math.round((158 + Math.sin(i * 1.8) - i / 9) * 10) / 10 });
    }
    log.issues.push(H.updateIssue({ title: 'Shoe rub', status: 'open', entries: [] }, date(-2), 'Check the fit of the new running shoes.'));
    log.recipes = [
      { name: 'Red lentil soup', servings: 4, kcal: 310, protein: 17,
        ingredients: ['1.5 cups red lentils', '1 onion', '2 carrots', '1 can chopped tomatoes', '5 cups vegetable stock', '2 tsp cumin'],
        steps: ['Chop the onion and carrots. Soften them in a little oil for 8 minutes.', 'Stir in the cumin for 30 seconds.',
          'Add the lentils, tomatoes and stock. Bring to a boil.', 'Simmer for 20-25 minutes, until the lentils fall apart.', 'Season and serve.'] },
      { name: 'Overnight oats', servings: 1, kcal: 390, protein: 21,
        ingredients: ['1/2 cup rolled oats', '1/2 cup milk', '1/2 cup plain yogurt', '1 tbsp chia seeds', 'A handful of berries'],
        steps: ['Stir everything except the berries together in a jar.', 'Cover and chill for 8 hours.', 'Top with the berries.'] }
    ];
    return log;
  }
  if (typeof module === 'object') module.exports = demo;
  else root.demo = demo;
})(globalThis);
