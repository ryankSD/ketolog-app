import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelToFood, readLabel, readLabelValues } from '../src/lib/label.ts';

const raw = {
  found: true,
  productName: 'Angel Hair',
  brand: 'Miracle Noodle',
  servingGrams: 50,
  calories: 5,
  fatGrams: 0,
  proteinGrams: 0,
  totalCarbsGrams: 3,
  fiberGrams: 2,
  sugarAlcoholsGrams: 0,
  sourceUrl: 'https://miraclenoodle.com/angel-hair',
};
const pages = [{ uri: 'https://search.example/redirect/1', title: 'miraclenoodle.com' }];

test('a label per serving becomes values per 100 g', () => {
  const food = readLabel(raw, pages);
  assert.equal(food?.source, 'label');
  assert.equal(food?.name, 'Angel Hair (Miracle Noodle)');
  assert.equal(food?.brand, 'Miracle Noodle');
  assert.equal(food?.per100g.totalCarbsGrams, 6);
  assert.equal(food?.per100g.fiberGrams, 4);
  assert.equal(food?.sourceUrl, 'https://miraclenoodle.com/angel-hair');
});

test('numbers are refused when no page was found', () => {
  assert.equal(readLabel(raw, []), null);
  assert.equal(readLabel({ ...raw, found: false }, pages), null);
});

test('a link Google did not return is replaced by one it did', () => {
  const food = readLabel({ ...raw, sourceUrl: 'https://made-up.example/x' }, pages);
  assert.equal(food?.sourceUrl, pages[0].uri);
});

test('a label with a missing number is refused', () => {
  for (const key of ['servingGrams', 'totalCarbsGrams', 'fiberGrams', 'calories']) {
    assert.equal(readLabel({ ...raw, [key]: null }, pages), null, key);
  }
  assert.equal(readLabel({ ...raw, servingGrams: 0 }, pages), null);
});

test('more carbs than the serving weighs is not a real label', () => {
  assert.equal(readLabel({ ...raw, totalCarbsGrams: 80 }, pages), null);
});

test('a typed or photographed label needs no page', () => {
  const label = readLabelValues(raw);
  assert.equal(label?.servingGrams, 50);
  const food = labelToFood(label!);
  assert.equal(food.source, 'label');
  assert.equal(food.per100g.totalCarbsGrams, 6);
  assert.equal(food.sourceUrl, undefined);
});
