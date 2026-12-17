import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Recipe } from '../src/lib/recipe-types.ts';
import { applySavedRecipes } from '../src/lib/saved-recipe-items.ts';
import type { ParsedFoodItem } from '../src/lib/types.ts';

const now = new Date(2026, 11, 17, 14, 0);
const sauce: Recipe = {
  id: 'sauce',
  title: 'Pizza sauce',
  portionsMade: 4,
  ingredients: [
    {
      id: 'i',
      name: 'tomato',
      section: '',
      line: '',
      grams: 400,
      food: {
        source: 'usda',
        sourceId: 'x',
        name: 'Tomato',
        per100g: {
          calories: 20,
          fatGrams: 0.2,
          proteinGrams: 1,
          totalCarbsGrams: 4,
          fiberGrams: 1,
          sugarAlcoholsGrams: 0,
        },
      },
    },
  ],
  steps: [],
  cookedOn: '2026-12-10',
};

const item = (extra: Partial<ParsedFoodItem>): ParsedFoodItem => ({
  foodDisplayName: 'Guess',
  timestamp: '2026-12-17T12:30:00.000Z',
  mealType: 'LUNCH',
  calories: 999,
  totalFatGrams: 99,
  proteinGrams: 99,
  totalCarbsGrams: 99,
  dietaryFiberGrams: 0,
  sugarAlcoholsGrams: 0,
  netCarbsGrams: 99,
  ...extra,
});

test('a saved recipe uses its own numbers, scaled to what was eaten', () => {
  const [eaten, other] = applySavedRecipes(
    [item({ recipeId: 'sauce', recipeServings: 0.25 }), item({ foodDisplayName: 'Cheese' })],
    [sauce],
    now
  );
  // The whole sauce is 80 cal and 16 g carbs; a quarter serving is 1/16 of it
  assert.equal(eaten.calories, 5);
  assert.equal(eaten.totalCarbsGrams, 1);
  assert.equal(eaten.foodDisplayName, 'Pizza sauce (¼ serving)');
  assert.equal(eaten.recipeId, 'sauce');
  assert.equal(eaten.recipeServings, 0.25);
  // When and which meal stay as the chat understood them
  assert.equal(eaten.timestamp, '2026-12-17T12:30:00.000Z');
  assert.equal(eaten.mealType, 'LUNCH');
  assert.deepEqual(other, item({ foodDisplayName: 'Cheese' }));
});

test('an unknown recipe or amount keeps the item but drops the link', () => {
  const [gone, none] = applySavedRecipes(
    [item({ recipeId: 'deleted', recipeServings: 1 }), item({ recipeId: 'sauce', recipeServings: 0 })],
    [sauce],
    now
  );
  assert.equal(gone.recipeId, undefined);
  assert.equal(gone.calories, 999);
  assert.equal(none.recipeId, undefined);
});
