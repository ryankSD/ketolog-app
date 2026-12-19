import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readRecipe } from '../src/lib/recipe-book.ts';
import { isUnsaved, readDrafts } from '../src/lib/recipe-drafts.ts';
import {
  fillFood,
  findFromFile,
  hasChangedInDrive,
  keepFoods,
  toOriginal,
  toSavedFromFile,
  withFood,
} from '../src/lib/recipe-files.ts';
import type { FoodMatch, Recipe } from '../src/lib/recipe-types.ts';

const food = { description: 'Beef, ground' } as FoodMatch;
const file = {
  id: 'f1',
  name: 'Chili.pdf',
  mimeType: 'application/pdf',
  modifiedTime: '2026-11-02T12:00:00Z',
};
const later = { ...file, modifiedTime: '2026-12-01T12:00:00Z' };
const read: Recipe = {
  id: 'r1',
  title: 'Chili',
  portionsMade: 4,
  ingredients: [
    { id: 'i1', name: 'beef', section: '', line: '1 lb beef', grams: 454, food: null },
    { id: 'i2', name: 'onion', section: '', line: '1 onion', grams: 110, food: null },
  ],
  steps: [{ title: '', text: 'Brown the beef.' }],
  cookedOn: '2026-12-19',
};
const saved = toSavedFromFile(read, toOriginal(file), null);

test('a file already in KetoLog is found as the original or as the Doc KetoLog wrote', () => {
  const mine = { ...read, id: 'r2', driveFileId: 'd1' };
  assert.equal(findFromFile([mine, saved], 'f1'), saved);
  assert.equal(findFromFile([mine, saved], 'd1'), mine);
  assert.equal(findFromFile([mine, saved], 'other'), null);
});

test('a file edited in Drive after it was read is noticed', () => {
  assert.equal(hasChangedInDrive(saved, file), false);
  assert.equal(hasChangedInDrive(saved, later), true);
  // Nothing to compare, another file, or not in the list
  assert.equal(hasChangedInDrive({ ...saved, original: { ...file, modifiedTime: undefined } }, later), false);
  assert.equal(hasChangedInDrive(saved, { ...later, id: 'f2' }), false);
  assert.equal(hasChangedInDrive(saved, undefined), false);
  assert.equal(hasChangedInDrive(read, undefined), false);
});

test('when the file was read survives being stored', () => {
  assert.deepEqual(readRecipe(JSON.parse(JSON.stringify(saved))), saved);
  const [draft] = readDrafts(
    [{ id: 'd', recipe: null, messages: [], baseId: null, original: file }],
    null
  );
  assert.deepEqual(draft.original, file);
});

test('reading a file again replaces the recipe but not its history', () => {
  const base: Recipe = {
    ...saved, totalMinutes: 50, starred: true, made: 3, cookedOn: '2026-12-01', edited: true, driveFileId: 'd1',
  };
  const again = toSavedFromFile({ ...read, id: 'new', title: 'Better chili' }, toOriginal(later), base);
  assert.equal(again.id, 'r1');
  assert.equal(again.title, 'Better chili');
  assert.equal(again.made, 3);
  assert.equal(again.starred, true);
  assert.equal(again.cookedOn, '2026-12-01');
  assert.equal(again.driveFileId, 'd1');
  // It says what the file says again, so the old time and changes are gone
  assert.equal(again.edited, undefined);
  assert.equal(again.totalMinutes, undefined);
  assert.equal(hasChangedInDrive(again, later), false);
});

test('ingredients that were there before keep their nutrition', () => {
  const before = { ...read, ingredients: [{ ...read.ingredients[0], id: 'old', name: 'Beef', food }] };
  assert.deepEqual(keepFoods(read, before).ingredients.map((i) => i.food), [food, null]);
  assert.deepEqual(keepFoods(read, null).ingredients.map((i) => i.food), [null, null]);
});

test('nutrition found later goes in the saved recipe, so it doesn’t look changed', () => {
  const recipes = fillFood([saved], 'r1', saved.ingredients[0], food);
  assert.equal(recipes[0].ingredients[0].food, food);
  const open = { id: 'd', recipe: recipes[0], messages: [], baseId: 'r1' };
  assert.equal(isUnsaved(open, recipes), false);
});

test('a copy opened before the nutrition was found matches the saved recipe after', () => {
  const beef = saved.ingredients[0];
  const open = { id: 'd', recipe: withFood(saved, beef, food), messages: [], baseId: 'r1' };
  assert.equal(isUnsaved(open, fillFood([saved], 'r1', beef, food)), false);
});

test('what to look for is kept with a recipe only until the food is found', () => {
  const waiting = {
    ...saved,
    ingredients: [{ ...saved.ingredients[0], searchTerm: 'beef, ground, raw' }],
  };
  assert.equal(readRecipe(waiting)?.ingredients[0].searchTerm, 'beef, ground, raw');
  const [recipe] = fillFood([waiting], 'r1', waiting.ingredients[0], food);
  assert.equal(recipe.ingredients[0].food, food);
  assert.equal('searchTerm' in recipe.ingredients[0], false);
});

test('changes saved while nutrition is looked up still get it', () => {
  const edited = { ...saved, title: 'Hot chili', edited: true };
  const [recipe] = fillFood([edited], 'r1', saved.ingredients[0], food);
  assert.equal(recipe.ingredients[0].food, food);
  assert.equal(recipe.title, 'Hot chili');
});

test('nutrition found later never overwrites the owner’s changes', () => {
  const beef = saved.ingredients[0];
  for (const recipe of [
    { ...saved, deleted: true },
    { ...saved, ingredients: [{ ...beef, name: 'turkey' }] },
    { ...saved, ingredients: [{ ...beef, food: { ...food, description: 'Mine' } }] },
  ]) {
    const recipes = [recipe];
    assert.equal(fillFood(recipes, 'r1', beef, food), recipes);
  }
  assert.deepEqual(fillFood([], 'r1', beef, food), []);
});
