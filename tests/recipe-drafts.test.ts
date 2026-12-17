import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnsaved, readDrafts, type Draft } from '../src/lib/recipe-drafts.ts';
import type { Recipe } from '../src/lib/recipe-types.ts';

const saved: Recipe = {
  id: 'r1',
  title: 'Chili',
  portionsMade: 4,
  ingredients: [
    { id: 'i1', name: 'beef', section: '', line: '1 lb beef', grams: 454, food: null },
  ],
  steps: [{ title: 'Cook', text: 'Brown the beef.' }],
  cookedOn: '2026-12-16',
  made: 2,
  updatedAt: 10,
};
const draft = (recipe: Recipe | null, baseId: string | null): Draft => ({
  id: 'd1',
  recipe,
  messages: [],
  baseId,
});

test('a saved recipe opened and not changed has nothing unsaved', () => {
  // Saving stamps the book's copy, which doesn't count as a change
  assert.equal(isUnsaved(draft({ ...saved, updatedAt: 99 }, 'r1'), [saved]), false);
});

test('changing an amount leaves it unsaved', () => {
  const changed = {
    ...saved,
    ingredients: [{ ...saved.ingredients[0], grams: 300 }],
  };
  assert.equal(isUnsaved(draft(changed, 'r1'), [saved]), true);
});

test('a new recipe is unsaved once there is one', () => {
  assert.equal(isUnsaved(draft(null, null), []), false);
  assert.equal(isUnsaved(draft(saved, null), []), true);
});

test('a draft whose recipe was deleted is unsaved', () => {
  assert.equal(isUnsaved(draft(saved, 'r1'), []), true);
});

test('the single draft from before becomes one new draft', () => {
  const drafts = readDrafts(null, {
    recipe: saved,
    messages: [{ id: 'm', from: 'you', text: 'beef' }, { nope: true }],
  });
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].baseId, null);
  assert.equal(drafts[0].recipe?.title, 'Chili');
  assert.deepEqual(drafts[0].messages, [{ id: 'm', from: 'you', text: 'beef' }]);
});

test('saved drafts are read back, and bad ones left out', () => {
  const list = [draft(saved, 'r1'), { id: 5 }, draft(null, null)];
  const drafts = readDrafts(JSON.parse(JSON.stringify(list)), null);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].baseId, 'r1');
});
