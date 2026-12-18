import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  describePlan,
  formatServings,
  describeDue,
  formatMinutes,
  getDuePlans,
  hasMealStarted,
  needsStillHave,
  takeServings,
  toFoodItem,
} from '../src/lib/leftovers.ts';
import type { Batch, Plan, Recipe } from '../src/lib/recipe-types.ts';

// Thursday, Dec 17 2026, 2 PM
const now = new Date(2026, 11, 17, 14, 0);

const food = {
  source: 'usda' as const,
  sourceId: 'x',
  name: 'Chili mix',
  per100g: {
    calories: 100,
    fatGrams: 5,
    proteinGrams: 10,
    totalCarbsGrams: 4,
    fiberGrams: 1,
    sugarAlcoholsGrams: 0,
  },
};
const recipe: Recipe = {
  id: 'chili',
  title: 'Turkey chili',
  portionsMade: 4,
  ingredients: [{ id: 'i', name: 'chili', section: '', line: '', grams: 1000, food }],
  steps: [],
  cookedOn: '2026-12-15',
};
const chicken: Recipe = { ...recipe, id: 'chicken', title: 'Creamy chicken and cabbage' };

const batch = (id: string, servingsLeft: number, madeOn = '2026-12-15'): Batch => ({
  id,
  recipeId: 'chili',
  servingsLeft,
  madeOn,
});
const plan = (day: string, meal: Plan['meal'], recipeId = 'chili'): Plan => ({
  id: `${recipeId}-${day}-${meal}`,
  recipeId,
  batchId: null,
  servings: 1,
  day,
  meal,
});

test('a meal has started from its usual hour', () => {
  assert.equal(hasMealStarted('2026-12-17', 'LUNCH', now), true);
  assert.equal(hasMealStarted('2026-12-17', 'DINNER', now), false);
  assert.equal(hasMealStarted('2026-12-17', 'SNACK', now), true);
  assert.equal(hasMealStarted('2026-12-16', 'DINNER', now), true);
  assert.equal(hasMealStarted('2026-12-18', 'BREAKFAST', now), false);
});

test('servings come from the oldest batch first', () => {
  const { batches, taken } = takeServings(
    [batch('new', 2, '2026-12-16'), batch('old', 0.5, '2026-12-14')],
    'chili',
    1,
    null
  );
  assert.equal(taken, 1);
  assert.equal(batches.find((b) => b.id === 'old')?.deleted, true);
  assert.equal(batches.find((b) => b.id === 'new')?.servingsLeft, 1.5);
});

test('servings can come from one batch only', () => {
  const { batches } = takeServings(
    [batch('old', 1, '2026-12-14'), batch('new', 2, '2026-12-16')],
    'chili',
    1,
    'new'
  );
  assert.equal(batches.find((b) => b.id === 'old')?.servingsLeft, 1);
  assert.equal(batches.find((b) => b.id === 'new')?.servingsLeft, 1);
});

test('eating a third three times empties a batch exactly', () => {
  let batches = [batch('b', 1)];
  for (let i = 0; i < 3; i++) {
    batches = takeServings(batches, 'chili', 1 / 3, null).batches;
  }
  assert.equal(batches[0].deleted, true);
});

test('eating more than is left takes what is left', () => {
  const { batches, taken } = takeServings([batch('b', 0.5)], 'chili', 2, null);
  assert.equal(taken, 0.5);
  assert.equal(batches[0].deleted, true);
});

test('servings read as a recipe would say them', () => {
  assert.equal(formatServings(1), '1 serving');
  assert.equal(formatServings(0.5), '½ serving');
  assert.equal(formatServings(2.5), '2½ servings');
  assert.equal(formatServings(7), '7 servings');
  assert.equal(formatServings(0.4), '0.4 serving');
  assert.equal(formatServings(1 / 3), '⅓ serving');
});

test('a scheduled serving says whether it is past, today or later', () => {
  assert.deepEqual(describePlan(plan('2026-12-16', 'LUNCH'), now), {
    text: 'Was for lunch yesterday',
    when: 'past',
  });
  assert.equal(describePlan(plan('2026-12-15', 'LUNCH'), now).text, 'Was for lunch Tue, Dec 15');
  assert.deepEqual(describePlan(plan('2026-12-17', 'DINNER'), now), {
    text: 'Today at dinner',
    when: 'today',
  });
  assert.equal(describePlan(plan('2026-12-18', 'DINNER'), now).text, 'Tomorrow at dinner');
  assert.equal(describePlan(plan('2026-12-19', 'DINNER'), now).text, 'Saturday at dinner');
  assert.equal(describePlan(plan('2026-12-19', 'SNACK'), now).text, 'Saturday, snack');
  assert.equal(describePlan(plan('2026-12-16', 'SNACK'), now).text, 'Was for a snack yesterday');
});

test('the Log screen lists planned meals up to today, earliest first', () => {
  const plans = [
    plan('2026-12-17', 'DINNER', 'chicken'),
    plan('2026-12-18', 'DINNER'),
    plan('2026-12-17', 'LUNCH'),
    plan('2026-12-15', 'SNACK'),
    { ...plan('2026-12-16', 'LUNCH'), deleted: true },
  ];
  assert.deepEqual(
    getDuePlans(plans, now).map((p) => `${p.day} ${p.meal}`),
    ['2026-12-15 SNACK', '2026-12-17 LUNCH', '2026-12-17 DINNER']
  );
});

test('a planned meal says whether it is leftovers or a recipe to make', () => {
  const left = (day: string, meal: Plan['meal']) => ({ ...plan(day, meal), batchId: 'b1' });
  assert.equal(describeDue(left('2026-12-16', 'LUNCH'), now), 'Leftovers scheduled for lunch yesterday');
  assert.equal(describeDue(left('2026-12-17', 'SNACK'), now), 'Leftovers scheduled for a snack today');
  assert.equal(describeDue(plan('2026-12-17', 'DINNER'), now), 'Recipe to make for dinner today');
  assert.equal(describeDue(plan('2026-12-15', 'LUNCH'), now), 'Recipe to make for lunch on Tue, Dec 15');
});

test('a batch asks "Still have this?" once, 7 days after it was made', () => {
  assert.equal(needsStillHave(batch('b', 1, '2026-12-11'), now), false);
  assert.equal(needsStillHave(batch('b', 1, '2026-12-10'), now), true);
  assert.equal(needsStillHave({ ...batch('b', 1, '2026-12-10'), stillHaveAsked: true }, now), false);
});

test('a logged amount scales every number and is named for it', () => {
  // A serving is 250 g: 250 cal, 12.5 fat, 25 protein, 10 carbs, 2.5 fiber
  const one = toFoodItem(recipe, 1, '2026-12-17', 'LUNCH', now);
  assert.equal(one.foodDisplayName, 'Turkey chili');
  assert.equal(one.netCarbsGrams, 7.5);
  assert.equal(one.recipeId, 'chili');
  assert.equal(one.recipeServings, 1);

  const half = toFoodItem(recipe, 0.5, '2026-12-17', 'LUNCH', now);
  assert.equal(half.foodDisplayName, 'Turkey chili (½ serving)');
  assert.equal(half.calories, 125);
  assert.equal(half.totalFatGrams, 6.3);
  assert.equal(half.proteinGrams, 12.5);
  assert.equal(half.totalCarbsGrams, 5);
  assert.equal(half.dietaryFiberGrams, 1.3);
  assert.equal(half.netCarbsGrams, 3.7); // from the rounded figures, so the food form agrees
  assert.equal(half.mealType, 'LUNCH');
  assert.equal(new Date(half.timestamp).getTime(), now.getTime());
});

test('food for a past day is logged at that meal’s usual time', () => {
  const item = toFoodItem(recipe, 1, '2026-12-16', 'DINNER', now);
  const at = new Date(item.timestamp);
  assert.deepEqual([at.getDate(), at.getHours(), at.getMinutes()], [16, 18, 30]);
});

test('total time reads short', () => {
  assert.equal(formatMinutes(40), '40 min');
  assert.equal(formatMinutes(60), '1 hr');
  assert.equal(formatMinutes(95), '1 hr 35 min');
  assert.equal(formatMinutes(150), '2 hr 30 min');
});
