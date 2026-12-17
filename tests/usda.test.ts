import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  isCloseMatch,
  normalizeFoodQuery,
  pickFood,
  rankFoods,
  toFoodMatch,
} from '../src/lib/food-search.ts';

// Real USDA search responses, trimmed to the nutrients the app reads
const responses: Record<string, unknown[]> = JSON.parse(
  readFileSync(new URL('./fixtures/usda-search.json', import.meta.url), 'utf8')
);
const search = (key: string, query: string) =>
  rankFoods(
    query,
    responses[key].flatMap((raw) => toFoodMatch(raw) ?? [])
  );

const raw = (values: Record<string, number>) => ({
  fdcId: 1,
  description: 'Test food',
  foodNutrients: Object.entries(values).map(([nutrientNumber, value]) => ({
    nutrientNumber,
    value,
  })),
});

test('reads USDA broccoli per 100 g', () => {
  assert.deepEqual(toFoodMatch(responses.broccoli[0]), {
    source: 'usda',
    sourceId: '747447',
    name: 'Broccoli, raw',
    per100g: {
      calories: 31,
      fatGrams: 0.34,
      proteinGrams: 2.57,
      totalCarbsGrams: 6.27,
      fiberGrams: 2.4,
      sugarAlcoholsGrams: 0,
    },
  });
});

test('a food without carbohydrate, fat or protein is not usable', () => {
  assert.equal(toFoodMatch(raw({ 203: 1, 204: 1, 208: 13 })), null);
  assert.equal(toFoodMatch(raw({ 205: 1, 204: 1, 208: 13 })), null);
  assert.equal(toFoodMatch(raw({ 205: 1, 203: 1, 208: 13 })), null);
  assert.equal(toFoodMatch(null), null);
});

test('missing fiber is only zero when there are hardly any carbs', () => {
  assert.equal(toFoodMatch(raw({ 203: 1, 204: 20, 205: 8, 208: 220 })), null);
  const beef = toFoodMatch(raw({ 203: 21, 204: 6, 205: 0.2, 208: 140 }));
  assert.equal(beef?.per100g.fiberGrams, 0);
});

test('energy is worked out when USDA leaves it out', () => {
  const food = toFoodMatch(raw({ 203: 10, 204: 10, 205: 10, 291: 0 }));
  assert.equal(food?.per100g.calories, 170);
});

test('negative carbohydrate, which USDA sometimes reports, is zero', () => {
  const food = toFoodMatch(raw({ 203: 20, 204: 5, 205: -0.3, 208: 125 }));
  assert.equal(food?.per100g.totalCarbsGrams, 0);
});

test('the best USDA match comes first', () => {
  const first = (key: string, query: string) => search(key, query)[0]?.name;
  assert.equal(first('broccoli', 'broccoli, raw'), 'Broccoli, raw');
  assert.equal(first('onion', 'onions, yellow, raw'), 'Onions, yellow, raw');
  assert.match(first('pepper', 'peppers, sweet, red, raw'), /^Peppers, sweet, red, raw$/);
  assert.equal(first('garlic', 'garlic, raw'), 'Garlic, raw');
  assert.equal(first('ginger', 'ginger root, raw'), 'Ginger root, raw');
  assert.match(first('tamari', 'soy sauce, tamari'), /tamari/);
  assert.match(first('steak', 'beef, flank steak, raw'), /^Beef, flank, steak/);
  assert.equal(first('avocado', 'oil, avocado'), 'Oil, avocado');
  assert.match(first('sesame', 'oil, sesame'), /^Oil, sesame/);
});

test('different names for the same mushroom search for the same thing', () => {
  for (const name of ['Baby bella mushrooms', 'cremini mushrooms']) {
    assert.equal(normalizeFoodQuery(name), 'crimini mushrooms');
  }
});

test('a different kind of mushroom is not a close match', () => {
  const [best] = search('mushroom', 'cremini mushrooms, raw');
  assert.equal(isCloseMatch('cremini mushrooms, raw', best), false);
  const right = { ...best, name: 'Mushrooms, brown, italian, or crimini, raw' };
  assert.equal(isCloseMatch('Baby bella mushrooms', right), true);
});

test('a plain name is a close match for its raw food', () => {
  assert.equal(isCloseMatch('broccoli', search('broccoli', 'broccoli')[0]), true);
  const [oil] = search('avocado', 'avocado oil');
  assert.equal(isCloseMatch('avocado oil', oil), true);
});

const packaged = (description: string, brandName: string) =>
  toFoodMatch({
    ...raw({ 203: 8, 204: 0, 205: 7, 291: 0, 208: 60 }),
    description,
    brandName,
  })!;

test('a named brand beats the generic food', () => {
  const kikkoman = packaged('SOY SAUCE', 'KIKKOMAN');
  const foods = [...search('tamari', 'soy sauce'), kikkoman];
  assert.equal(pickFood('Kikkoman soy sauce', foods), kikkoman);
  assert.equal(kikkoman.brand, 'KIKKOMAN');
});

test('without a brand, the generic food is used', () => {
  const foods = [...search('tamari', 'soy sauce'), packaged('SOY SAUCE', 'KIKKOMAN')];
  assert.equal(pickFood('soy sauce', foods)?.brand, undefined);
});

test('nothing is picked when nothing is close', () => {
  assert.equal(pickFood('cremini mushrooms', search('mushroom', 'mushrooms')), null);
});

test('another brand is never used for the brand that was named', () => {
  const cacique = packaged('PORK AL PASTOR', 'CACIQUE');
  assert.equal(pickFood("Trader Joe's Al Pastor Pork", [cacique]), null);
  // With no brand named, a common one will do
  assert.equal(pickFood('al pastor pork', [cacique]), cacique);
});

const noCarbs = (food: ReturnType<typeof packaged>) => ({
  ...food,
  per100g: { ...food.per100g, totalCarbsGrams: 0 },
});

test('a label rounded down to no carbs gives way to the measured food', () => {
  const kikkoman = noCarbs(packaged('KIKKOMAN, SOY SAUCE', 'KIKKOMAN'));
  const foods = [...search('tamari', 'soy sauce'), kikkoman];
  const picked = pickFood('Kikkoman soy sauce', foods);
  assert.equal(picked?.brand, undefined);
  assert.ok(picked!.per100g.totalCarbsGrams > 4);
});

test('a product that really has no carbs keeps its label', () => {
  const sugarFree = noCarbs(packaged('KETCHUP', 'G HUGHES'));
  const regular = toFoodMatch({
    ...raw({ 203: 1, 204: 0, 205: 27, 291: 0.3 }),
    description: 'Ketchup',
  })!;
  assert.equal(pickFood('G Hughes ketchup', [regular, sugarFree]), sugarFree);
});
