import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getIngredientNutrition,
  getNetCarbs,
  getRecipeTotals,
} from '../src/lib/recipe-math.ts';
import type { Ingredient, Recipe } from '../src/lib/recipe-types.ts';

const broccoli: Ingredient = {
  id: 'i1',
  name: 'Broccoli',
  section: 'Main',
  line: '7 oz broccoli',
  grams: 200,
  food: {
    source: 'usda',
    sourceId: '1',
    name: 'Broccoli, raw',
    per100g: {
      calories: 30,
      fatGrams: 0.5,
      proteinGrams: 3,
      totalCarbsGrams: 6,
      fiberGrams: 2,
      sugarAlcoholsGrams: 0,
    },
  },
};

const recipe: Recipe = {
  id: 'r1',
  title: 'Broccoli',
  portionsMade: 2,
  ingredients: [broccoli],
  steps: [],
  cookedOn: '2026-12-16',
};

test('net carbs come from the weight of each ingredient', () => {
  assert.equal(getNetCarbs(getRecipeTotals(recipe).batch), 8);
  assert.equal(getRecipeTotals(recipe).batch.calories, 60);
});

test('a portion is the batch divided by the portions made', () => {
  assert.equal(getNetCarbs(getRecipeTotals(recipe).perPortion), 4);
});

test('ingredients without data are named, not counted as zero', () => {
  const noodles = { ...broccoli, id: 'i2', name: 'Noodles', food: null };
  const unweighed = { ...broccoli, id: 'i3', name: 'Salt', grams: null };
  const totals = getRecipeTotals({
    ...recipe,
    ingredients: [broccoli, noodles, unweighed],
  });
  assert.deepEqual(totals.missing, ['Noodles', 'Salt']);
  assert.equal(getNetCarbs(totals.batch), 8);
});

test('an ingredient with no weight or no food has no nutrition', () => {
  assert.equal(getIngredientNutrition({ ...broccoli, grams: null }), null);
  assert.equal(getIngredientNutrition({ ...broccoli, food: null }), null);
});

test('a complete recipe has nothing missing', () => {
  assert.deepEqual(getRecipeTotals(recipe).missing, []);
});

test('net carbs are never negative', () => {
  const { per100g } = broccoli.food!;
  assert.equal(getNetCarbs({ ...per100g, fiberGrams: 9 }), 0);
});

test('sugar alcohols are subtracted', () => {
  const { per100g } = broccoli.food!;
  assert.equal(getNetCarbs({ ...per100g, sugarAlcoholsGrams: 3 }), 1);
});
