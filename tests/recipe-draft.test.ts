import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDraft, readDraft } from '../src/lib/recipe-draft.ts';
import type { FoodMatch, Recipe } from '../src/lib/recipe-types.ts';

const raw = {
  title: 'Beef stir fry',
  portionsMade: 2,
  reply: 'Added mushrooms.',
  ingredients: [
    { id: 'i1', name: 'Beef', section: 'Main', amountText: '9 oz', grams: 255, searchTerm: 'beef, flank, raw' },
    { id: '', name: 'Mushrooms', section: 'Main', amountText: '4 oz', grams: 113, searchTerm: 'mushrooms, crimini, raw' },
  ],
  steps: [{ title: 'Cook', text: 'Cook it.' }],
};
const beef: FoodMatch = {
  source: 'usda',
  sourceId: '1',
  name: 'Beef, flank, raw',
  per100g: { calories: 1, fatGrams: 1, proteinGrams: 1, totalCarbsGrams: 0, fiberGrams: 0, sugarAlcoholsGrams: 0 },
};
const current: Recipe = {
  id: 'r1',
  title: 'Beef',
  portionsMade: 2,
  cookedOn: '2026-12-15',
  steps: [],
  ingredients: [
    { id: 'i1', name: 'Beef', section: 'Main', amountText: '9 oz', grams: 255, food: beef },
  ],
};
const makeIds = () => {
  let n = 0;
  return () => `new-${++n}`;
};

test('an ingredient with no usable weight has none, not zero', () => {
  const withWeight = (grams: unknown) =>
    readDraft({ ...raw, ingredients: [{ ...raw.ingredients[0], grams }] })
      ?.ingredients[0].grams;
  for (const grams of [null, undefined, 0, -5, '255', NaN]) {
    assert.equal(withWeight(grams), null);
  }
  assert.equal(withWeight(255), 255);
});

test('nutrition numbers from AI are thrown away', () => {
  const draft = readDraft({
    ...raw,
    netCarbs: 3,
    ingredients: [{ ...raw.ingredients[0], netCarbs: 1, food: beef }],
  });
  const text = JSON.stringify(draft);
  assert.ok(!text.includes('netCarbs') && !text.includes('per100g'));
});

test('a reply without a recipe is not a draft', () => {
  assert.equal(readDraft(null), null);
  assert.equal(readDraft({ ...raw, title: '' }), null);
  assert.equal(readDraft({ ...raw, ingredients: [] }), null);
});

test('portions fall back to what they were, then to one', () => {
  const draft = readDraft({ ...raw, portionsMade: 0 })!;
  assert.equal(applyDraft(current, draft, 'd', makeIds()).portionsMade, 2);
  assert.equal(applyDraft(null, draft, 'd', makeIds()).portionsMade, 1);
});

test('unchanged ingredients keep their food match', () => {
  const next = applyDraft(current, readDraft(raw)!, '2026-12-16', makeIds());
  assert.equal(next.id, 'r1');
  assert.equal(next.cookedOn, '2026-12-15');
  assert.equal(next.ingredients[0].id, 'i1');
  assert.equal(next.ingredients[0].food, beef);
  assert.equal(next.ingredients[1].food, null);
});

test('a swapped ingredient loses the old food match', () => {
  const swapped = { ...raw, ingredients: [{ ...raw.ingredients[0], name: 'Chicken' }] };
  const next = applyDraft(current, readDraft(swapped)!, '2026-12-16', makeIds());
  assert.equal(next.ingredients[0].food, null);
});

test('every ingredient gets its own id', () => {
  const twice = { ...raw, ingredients: [raw.ingredients[0], raw.ingredients[0], raw.ingredients[1]] };
  const ids = applyDraft(null, readDraft(twice)!, '2026-12-16', makeIds())
    .ingredients.map((i) => i.id);
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every(Boolean));
});
