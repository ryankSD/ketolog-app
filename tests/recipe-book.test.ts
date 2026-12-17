import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_BOOK,
  isAhead,
  mergeBooks,
  sanitizeRecipeBook,
  stampChanges,
} from '../src/lib/recipe-book.ts';
import type { Portion, Recipe, RecipeBook } from '../src/lib/recipe-types.ts';

const recipe: Recipe = {
  id: 'r1',
  title: 'Chili',
  portionsMade: 2,
  ingredients: [
    { id: 'i1', name: 'Beef', section: 'Main', amountText: '1 lb', grams: 454, food: null },
  ],
  steps: [{ title: 'Cook', text: 'Brown the beef.' }],
  cookedOn: '2026-12-16',
  updatedAt: 10,
};
const portion: Portion = {
  id: 'p1',
  recipeId: 'r1',
  amount: 1,
  plannedDate: null,
  status: 'left',
  updatedAt: 10,
};
const book: RecipeBook = {
  version: 1,
  updatedAt: 10,
  recipes: [recipe],
  portions: [portion],
  foodMatches: {},
};
const food = (name: string) => ({
  source: 'usda' as const,
  sourceId: name,
  name,
  per100g: {
    calories: 1,
    fatGrams: 1,
    proteinGrams: 1,
    totalCarbsGrams: 1,
    fiberGrams: 0,
    sugarAlcoholsGrams: 0,
  },
});

test('bad data gives an empty book', () => {
  for (const raw of [null, 'x', 3, [], {}]) {
    assert.deepEqual(sanitizeRecipeBook(raw), EMPTY_BOOK);
  }
});

test('a good book survives being saved and read', () => {
  const full = { ...book, foodMatches: { beef: food('Beef') } };
  assert.deepEqual(sanitizeRecipeBook(JSON.parse(JSON.stringify(full))), full);
});

test('a malformed portion is dropped and the others kept', () => {
  const portions = [null, { ...portion, amount: 'lots' }, { ...portion, status: '?' }, portion];
  assert.deepEqual(sanitizeRecipeBook({ ...book, portions }).portions, [portion]);
});

test('an ingredient with a bad weight or food becomes "no data"', () => {
  const bad = { ...recipe.ingredients[0], grams: 'some', food: { name: 'Beef', per100g: {} } };
  const [read] = sanitizeRecipeBook({
    ...book,
    recipes: [{ ...recipe, ingredients: [bad] }],
  }).recipes;
  assert.equal(read.ingredients[0].grams, null);
  assert.equal(read.ingredients[0].food, null);
});

test('a recipe that makes no portions is dropped', () => {
  const recipes = [{ ...recipe, portionsMade: 0 }];
  assert.deepEqual(sanitizeRecipeBook({ ...book, recipes }).recipes, []);
});

test('merging with nothing in Drive keeps the local book', () => {
  assert.deepEqual(mergeBooks(book, null), book);
});

test('merging keeps recipes made on each device', () => {
  const other = { ...book, recipes: [{ ...recipe, id: 'r2' }], portions: [] };
  const merged = mergeBooks(book, other);
  assert.deepEqual(merged.recipes.map((r) => r.id).sort(), ['r1', 'r2']);
  assert.equal(merged.portions.length, 1);
});

test('the newer copy of an item wins, whichever book is newer', () => {
  const eaten: Portion = { ...portion, status: 'eaten', updatedAt: 20 };
  const remote = { ...book, updatedAt: 20, portions: [eaten] };
  const staleButRecent = { ...book, updatedAt: 30 };
  assert.equal(mergeBooks(staleButRecent, remote).portions[0].status, 'eaten');
  assert.equal(mergeBooks(remote, staleButRecent).portions[0].status, 'eaten');
});

test('food matches are combined, and the newer book wins a conflict', () => {
  const local = { ...book, updatedAt: 20, foodMatches: { a: food('new'), b: food('b') } };
  const remote = { ...book, foodMatches: { a: food('old'), c: food('c') } };
  const { foodMatches } = mergeBooks(local, remote);
  assert.deepEqual(Object.keys(foodMatches).sort(), ['a', 'b', 'c']);
  assert.equal(foodMatches.a.name, 'new');
});

test('knows whether a merged book has anything Drive lacks', () => {
  const copy = structuredClone(book);
  assert.equal(isAhead(mergeBooks(book, copy), copy), false);
  const edited = { ...book, portions: [{ ...portion, amount: 0.5, updatedAt: 20 }] };
  assert.equal(isAhead(mergeBooks(edited, copy), copy), true);
  assert.equal(isAhead(EMPTY_BOOK, null), false);
  assert.equal(isAhead(book, null), true);
});

test('only changed items are marked as changed', () => {
  const second: Portion = { ...portion, id: 'p2' };
  const before = { ...book, portions: [portion, second] };
  const after = stampChanges(
    before,
    { ...before, portions: [{ ...portion, amount: 0.5 }, second] },
    50
  );
  assert.equal(after.updatedAt, 50);
  assert.deepEqual(after.portions.map((p) => p.updatedAt), [50, 10]);
  assert.equal(after.recipes[0].updatedAt, 10);
});
