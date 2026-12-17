import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getOpenedPages,
  labelToFood,
  readLabel,
  readLabelValues,
} from '../src/lib/label.ts';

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
const pages = [
  'https://shop.example/noodles',
  'https://www.miraclenoodle.com/products/angel-hair',
];

test('a label per serving becomes values per 100 g', () => {
  const food = readLabel(raw, pages);
  assert.equal(food?.source, 'label');
  assert.equal(food?.name, 'Angel Hair (Miracle Noodle)');
  assert.equal(food?.brand, 'Miracle Noodle');
  assert.equal(food?.per100g.totalCarbsGrams, 6);
  assert.equal(food?.per100g.fiberGrams, 4);
  // The page that was opened, not the address AI wrote
  assert.equal(food?.sourceUrl, pages[1]);
});

test('numbers are refused when no page was opened', () => {
  assert.equal(readLabel(raw, []), null);
  assert.equal(readLabel({ ...raw, found: false }, pages), null);
});

test('a link to a site that was not opened is replaced by one that was', () => {
  const food = readLabel({ ...raw, sourceUrl: 'https://made-up.example/x' }, pages);
  assert.equal(food?.sourceUrl, pages[0]);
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

test('only pages that really opened count', () => {
  const opened = {
    retrievedUrl: 'https://a.example/1',
    urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS',
  };
  const failed = {
    retrievedUrl: 'https://b.example/2',
    urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_ERROR',
  };
  assert.deepEqual(getOpenedPages([failed, opened, {}]), ['https://a.example/1']);
  assert.deepEqual(getOpenedPages(undefined), []);
});
