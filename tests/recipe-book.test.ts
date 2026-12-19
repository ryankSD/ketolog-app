import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_BOOK,
  isAhead,
  liveBook,
  revertChanges,
  mergeBooks,
  sanitizeRecipeBook,
  stampChanges,
} from '../src/lib/recipe-book.ts';
import type { Batch, Plan, Recipe, RecipeBook } from '../src/lib/recipe-types.ts';

const recipe: Recipe = {
  id: 'r1',
  title: 'Chili',
  portionsMade: 2,
  ingredients: [
    { id: 'i1', name: 'Beef', section: 'Main', line: '1 lb beef', grams: 454, food: null },
  ],
  steps: [{ title: 'Cook', text: 'Brown the beef.' }],
  cookedOn: '2026-12-16',
  updatedAt: 10,
};
const batch: Batch = {
  id: 'b1',
  recipeId: 'r1',
  servingsLeft: 1.5,
  madeOn: '2026-12-16',
  updatedAt: 10,
};
const plan: Plan = {
  id: 'p1',
  recipeId: 'r1',
  batchId: 'b1',
  servings: 1,
  day: '2026-12-17',
  meal: 'DINNER',
  updatedAt: 10,
};
const book: RecipeBook = {
  version: 2,
  updatedAt: 10,
  recipes: [recipe],
  batches: [batch],
  plans: [plan],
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

test('a malformed batch or plan is dropped and the others kept', () => {
  const batches = [null, { ...batch, servingsLeft: 'lots' }, { ...batch, madeOn: 'Tuesday' }, batch];
  const plans = [{ ...plan, meal: 'BRUNCH' }, { ...plan, day: '' }, plan];
  const read = sanitizeRecipeBook({ ...book, batches, plans });
  assert.deepEqual(read.batches, [batch]);
  assert.deepEqual(read.plans, [plan]);
});

test('portions from the first version become a batch and a plan', () => {
  const portion = { recipeId: 'r1', status: 'left', plannedDate: null };
  const read = sanitizeRecipeBook({
    version: 1,
    updatedAt: 10,
    recipes: [recipe],
    portions: [
      { ...portion, id: 'a', amount: 1 },
      { ...portion, id: 'b', amount: 0.5 },
      { ...portion, id: 'c', amount: 1, plannedDate: '2026-12-18' },
      { ...portion, id: 'd', amount: 1, status: 'eaten' },
      { ...portion, id: 'e', amount: 1, status: 'tossed' },
    ],
    foodMatches: {},
  });
  assert.equal(read.version, 2);
  assert.equal(read.batches.length, 1);
  assert.equal(read.batches[0].servingsLeft, 2.5);
  assert.equal(read.batches[0].madeOn, '2026-12-16');
  assert.equal(read.plans.length, 1);
  assert.deepEqual(
    { ...read.plans[0], id: '' },
    { id: '', recipeId: 'r1', batchId: read.batches[0].id, servings: 1, day: '2026-12-18', meal: 'DINNER' }
  );
});

test('a deleted recipe stays deleted when another device still has it', () => {
  const deleted = { ...book, updatedAt: 20, recipes: [{ ...recipe, deleted: true, updatedAt: 20 }] };
  const merged = mergeBooks(book, deleted);
  assert.equal(merged.recipes[0].deleted, true);
  assert.equal(mergeBooks(deleted, book).recipes[0].deleted, true);
});

test('the live book leaves out deleted items', () => {
  const live = liveBook({
    ...book,
    recipes: [recipe, { ...recipe, id: 'r2', deleted: true }],
    batches: [batch, { ...batch, id: 'b2', deleted: true }],
    plans: [plan, { ...plan, id: 'p2', deleted: true }],
  });
  assert.deepEqual(live.recipes.map((r) => r.id), ['r1']);
  assert.deepEqual(live.batches.map((b) => b.id), ['b1']);
  assert.deepEqual(live.plans.map((p) => p.id), ['p1']);
});

test('the extra recipe details survive being read', () => {
  const full: Recipe = {
    ...recipe,
    made: 2,
    starred: true,
    variationOf: 'r0',
    original: { id: 'f1', name: 'Chili.docx', mimeType: 'application/msword' },
    edited: true,
    docModifiedTime: '2026-12-16T10:00:00.000Z',
    deleted: true,
  };
  assert.deepEqual(sanitizeRecipeBook({ ...book, recipes: [full] }).recipes, [full]);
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

test('a recipe that makes no servings is dropped', () => {
  const recipes = [{ ...recipe, portionsMade: 0 }];
  assert.deepEqual(sanitizeRecipeBook({ ...book, recipes }).recipes, []);
});

test('merging with nothing in Drive keeps the local book', () => {
  assert.deepEqual(mergeBooks(book, null), book);
});

test('merging keeps recipes made on each device', () => {
  const other = { ...book, recipes: [{ ...recipe, id: 'r2' }], batches: [], plans: [] };
  const merged = mergeBooks(book, other);
  assert.deepEqual(merged.recipes.map((r) => r.id).sort(), ['r1', 'r2']);
  assert.equal(merged.batches.length, 1);
  assert.equal(merged.plans.length, 1);
});

test('the newer copy of an item wins, whichever book is newer', () => {
  const eaten: Batch = { ...batch, servingsLeft: 0.5, updatedAt: 20 };
  const remote = { ...book, updatedAt: 20, batches: [eaten] };
  const staleButRecent = { ...book, updatedAt: 30 };
  assert.equal(mergeBooks(staleButRecent, remote).batches[0].servingsLeft, 0.5);
  assert.equal(mergeBooks(remote, staleButRecent).batches[0].servingsLeft, 0.5);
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
  const edited = { ...book, batches: [{ ...batch, servingsLeft: 0.5, updatedAt: 20 }] };
  assert.equal(isAhead(mergeBooks(edited, copy), copy), true);
  assert.equal(isAhead(EMPTY_BOOK, null), false);
  assert.equal(isAhead(book, null), true);
});

test('only changed items are marked as changed', () => {
  const second: Batch = { ...batch, id: 'b2' };
  const before = { ...book, batches: [batch, second] };
  const after = stampChanges(
    before,
    { ...before, batches: [{ ...batch, servingsLeft: 0.5 }, second], plans: [{ ...plan, servings: 2 }] },
    50
  );
  assert.equal(after.updatedAt, 50);
  assert.deepEqual(after.batches.map((b) => b.updatedAt), [50, 10]);
  assert.equal(after.plans[0].updatedAt, 50);
  assert.equal(after.recipes[0].updatedAt, 10);
});

test('a second change in the same moment wins over the first in a sync', () => {
  const first = stampChanges(book, { ...book, recipes: [{ ...recipe, title: 'One' }] }, 50);
  const second = stampChanges(first, { ...first, recipes: [{ ...first.recipes[0], title: 'Two' }] }, 50);
  assert.equal(mergeBooks(second, first).recipes[0].title, 'Two');
});

test('undo puts back only what one action changed', () => {
  const before = book;
  const added: Batch = { ...batch, id: 'b2', servingsLeft: 3 };
  const after = {
    ...book,
    batches: [{ ...batch, servingsLeft: 0.5 }, added],
    plans: [{ ...plan, deleted: true }],
  };
  // Something else changed meanwhile
  const now = { ...after, recipes: [{ ...recipe, title: 'Renamed' }] };
  const undone = revertChanges(now, before, after);
  assert.equal(undone.recipes[0].title, 'Renamed');
  assert.equal(undone.batches.find((b) => b.id === 'b1')?.servingsLeft, 1.5);
  assert.equal(undone.batches.find((b) => b.id === 'b2')?.deleted, true);
  assert.equal(undone.plans[0].deleted, undefined);
});

test('undo keeps later changes to the same item', () => {
  const before = book;
  const after = { ...book, batches: [{ ...batch, servingsLeft: 0.5 }] };
  // Later: "Still have this?" answered, on the same batch
  const now = { ...after, batches: [{ ...after.batches[0], stillHaveAsked: true }] };
  const undone = revertChanges(now, before, after);
  assert.equal(undone.batches[0].servingsLeft, 1.5);
  assert.equal(undone.batches[0].stillHaveAsked, true);
});

test('undo leaves a field alone that was changed again since', () => {
  const before = book;
  const after = { ...book, batches: [{ ...batch, servingsLeft: 0.5 }] };
  const now = { ...after, batches: [{ ...after.batches[0], servingsLeft: 0.25 }] };
  assert.equal(revertChanges(now, before, after).batches[0].servingsLeft, 0.25);
});

test('undo of a field the change added takes it away', () => {
  const before = book;
  const after = { ...book, recipes: [{ ...recipe, starred: true }] };
  assert.equal(revertChanges(after, before, after).recipes[0].starred, undefined);
});

test('which ingredients each step uses is kept', () => {
  const stepLinks = { key: 'k', uses: [[{ ingredientId: 'i1', amount: 'half the beef' }]] };
  const read = sanitizeRecipeBook({ ...book, recipes: [{ ...recipe, stepLinks }] });
  assert.deepEqual(read.recipes[0].stepLinks, stepLinks);
  assert.equal('stepLinks' in sanitizeRecipeBook(book).recipes[0], false);
});
