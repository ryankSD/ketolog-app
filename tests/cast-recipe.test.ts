import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  describePlace,
  IDLE_MS,
  movePlace,
  openPlace,
  readCastRecipe,
  readPlace,
  readStatus,
  readToDisplay,
  toCastRecipe,
  toggleChecked,
  type Place,
} from '../src/lib/cast-recipe.ts';
import type { Recipe } from '../src/lib/recipe-types.ts';
import { getLinkKey } from '../src/lib/step-links.ts';

const base: Recipe = {
  id: 'r1',
  title: 'Creamy chicken',
  portionsMade: 2,
  totalMinutes: 35,
  ingredients: [
    { id: 'a', name: 'chicken', section: '', line: '4 chicken thighs', grams: 340, food: null },
    { id: 'b', name: 'butter', section: '', line: '1 tbsp butter', grams: 14, food: null },
    { id: 'c', name: 'cream', section: 'Sauce', line: '¼ cup cream', grams: 60, food: null },
  ],
  steps: [
    { title: 'Brown', text: 'Brown the chicken in half the butter.' },
    { title: '', text: 'Add the cream.' },
  ],
  cookedOn: '2026-12-19',
};
const linked: Recipe = {
  ...base,
  stepLinks: {
    key: getLinkKey(base),
    uses: [[{ ingredientId: 'a' }, { ingredientId: 'b', amount: 'half the butter' }], [{ ingredientId: 'c' }]],
  },
};
const cast = toCastRecipe(linked);
const NOW = 1_000_000_000;
const place = (patch: Partial<Place> = {}): Place => ({
  recipeId: 'r1',
  page: 2,
  checked: ['a'],
  at: NOW - 1000,
  ...patch,
});

test('the display gets weights, sections, time and each step’s ingredients', () => {
  assert.equal(cast.facts, 'Serves 2 · 35 min');
  assert.deepEqual(cast.sections, [
    { section: '', items: [{ id: 'a', text: '4 chicken thighs (12 oz)' }, { id: 'b', text: '1 tbsp butter (0.5 oz)' }] },
    { section: 'Sauce', items: [{ id: 'c', text: '¼ cup cream (2.1 oz)' }] },
  ]);
  assert.deepEqual(cast.steps.map((s) => s.uses), [['4 chicken thighs', 'half the butter'], ['¼ cup cream']]);
});

test('without links, or with old ones, steps show without ingredients', () => {
  assert.deepEqual(toCastRecipe(base).steps.map((s) => s.uses), [[], []]);
  const changed = { ...linked, steps: [linked.steps[1], linked.steps[0]] };
  assert.deepEqual(toCastRecipe(changed).steps.map((s) => s.uses), [[], []]);
});

test('a recipe without a time shows only servings', () => {
  const { totalMinutes: _, ...noTime } = base;
  assert.equal(toCastRecipe(noTime).facts, 'Serves 2');
});

test('what is sent can be read back', () => {
  assert.deepEqual(readCastRecipe(JSON.parse(JSON.stringify(cast))), cast);
  assert.deepEqual(readToDisplay({ type: 'show', recipe: cast, fresh: true }), { type: 'show', recipe: cast, fresh: true });
  assert.deepEqual(readToDisplay({ type: 'next' }), { type: 'next' });
  for (const raw of [null, 'next', {}, { type: 'dance' }, { type: 'show' }, { type: 'show', recipe: { id: 'r1' } }]) {
    assert.equal(readToDisplay(raw), null);
  }
});

test('the phone reads where the display is', () => {
  const status = { type: 'status', recipeId: 'r1', page: 1, steps: 4 };
  assert.deepEqual(readStatus(status), status);
  assert.deepEqual(readStatus(JSON.stringify(status)), status);
  assert.deepEqual(readStatus({ type: 'status', recipeId: null, page: 0, steps: 0 }), { type: 'status', recipeId: null, page: 0, steps: 0 });
  for (const raw of [null, 'nope', {}, { type: 'status', recipeId: 'r1' }]) assert.equal(readStatus(raw), null);
  assert.equal(describePlace(0, 4), 'Ingredients');
  assert.equal(describePlace(2, 4), 'Step 2 of 4');
});

test('the same recipe comes back to its place', () => {
  assert.deepEqual(openPlace(place(), cast, NOW, false), { ...place(), at: NOW });
});

test('a fresh cast, another recipe, or an old place starts over', () => {
  const start = { recipeId: 'r1', page: 0, checked: [], at: NOW };
  assert.deepEqual(openPlace(null, cast, NOW, false), start);
  assert.deepEqual(openPlace(place(), cast, NOW, true), start);
  assert.deepEqual(openPlace(place({ recipeId: 'r2' }), cast, NOW, false), start);
  assert.deepEqual(openPlace(place({ at: NOW - IDLE_MS }), cast, NOW, false), start);
});

test('fewer steps or ingredients than before still leaves a real place', () => {
  const shorter = toCastRecipe({ ...base, ingredients: [base.ingredients[1]], steps: [base.steps[0]] });
  assert.deepEqual(openPlace(place(), shorter, NOW, false), { recipeId: 'r1', page: 1, checked: [], at: NOW });
});

test('moving stops at the ingredients and at the last step', () => {
  assert.equal(movePlace(place({ page: 0 }), 1, cast, NOW).page, 1);
  assert.equal(movePlace(place({ page: 0 }), -1, cast, NOW).page, 0);
  assert.equal(movePlace(place({ page: 2 }), 1, cast, NOW).page, 2);
  assert.deepEqual(movePlace(place(), -1, cast, NOW).checked, ['a']);
});

test('checking an ingredient and tapping it again', () => {
  const checked = toggleChecked(place(), 'b', NOW);
  assert.deepEqual(checked.checked, ['a', 'b']);
  assert.deepEqual(toggleChecked(checked, 'a', NOW).checked, ['b']);
});

test('a stored place that can’t be read is ignored', () => {
  assert.deepEqual(readPlace(JSON.stringify(place())), place());
  for (const raw of [null, '', '{', '{"recipeId":"r1"}']) assert.equal(readPlace(raw), null);
});
