// Recipes from plain text: one ingredient or step per line. Unknown nutrition stays null.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.Recipes = api;
})(globalThis, function () {
  'use strict';
  const MAX_LINES = 60, MAX_LINE = 400;
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  // Accepts pasted lists: bullets and "1." numbering are dropped, amounts such as "1.5 cups" are kept.
  const lines = value => String(value || '').split(/\r?\n/)
    .map(line => clean(line.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, '')).slice(0, MAX_LINE)).filter(Boolean).slice(0, MAX_LINES);

  function make({ name, servings, kcal, protein, ingredients, steps }) {
    const optional = value => {
      if (value === '' || value == null) return null;
      if (!Number.isFinite(Number(value)) || Number(value) < 0) throw new Error('Enter a positive number.');
      return Number(value);
    };
    const recipe = { name: clean(name).slice(0, 80), servings: optional(servings) || null, kcal: optional(kcal), protein: optional(protein),
      ingredients: lines(ingredients), steps: lines(steps) };
    if (!recipe.name) throw new Error('Enter a recipe name.');
    if (!recipe.steps.length) throw new Error('Enter at least one step.');
    return recipe;
  }

  // Every word typed has to appear in the name, the ingredients or the steps.
  function search(recipes, query) {
    const words = clean(query).toLowerCase().split(' ').filter(Boolean);
    return recipes.filter(r => {
      const text = [r.name, ...r.ingredients, ...r.steps].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  }

  // "20 minutes", "1.5 hours", "1 h 30 min", "8-10 min". A range starts at its short end, so the timer says when to look.
  const TIME = /(?<![\d./])(\d+(?:\.\d+)?)(?:\s*(?:-|–|to|or)\s*\d+(?:\.\d+)?)?[\s-]*(hours?|hrs?|h|minutes?|mins?|seconds?|secs?)(?![a-z])(?:\s*(?:and\s+)?(\d+)\s*(?:minutes?|mins?)(?![a-z]))?/gi;
  const UNIT = { h: 3600, m: 60, s: 1 };
  function durations(text) {
    return [...String(text).matchAll(TIME)].map(m => {
      const unit = m[2][0].toLowerCase();
      return { label: m[0].trim(), seconds: Math.min(43200, Math.round(m[1] * UNIT[unit] + (unit === 'h' && m[3] ? m[3] * 60 : 0))) };
    }).filter(t => t.seconds > 0).slice(0, 3);
  }

  const valid = r => !!r && typeof r === 'object' && typeof r.name === 'string' &&
    [r.ingredients, r.steps].every(list => Array.isArray(list) && list.every(line => typeof line === 'string')) && r.steps.length > 0;
  return { make, search, durations, valid };
});
