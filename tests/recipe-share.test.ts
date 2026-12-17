import assert from 'node:assert/strict';
import { test } from 'node:test';
import { printFiles, recipeToText } from '../src/lib/recipe-share.ts';
import type { Recipe } from '../src/lib/recipe-types.ts';

test('a shared recipe reads like a recipe, with its numbers', () => {
  const text = recipeToText({
    title: 'Turkey chili',
    facts: ['Serving size: 4', 'Per serving: 6g net carbs, 300 calories', 'Whole recipe: 24g net carbs'],
    sections: [
      { section: '', lines: ['1½ lb ground turkey (24 oz)'] },
      { section: 'Topping', lines: ['¼ cup Mexican crema (2 oz)'] },
    ],
    steps: [
      { title: 'Brown', text: 'Cook the turkey.' },
      { title: '', text: 'Simmer for 30 minutes.' },
    ],
  });
  assert.equal(
    text,
    [
      'Turkey chili',
      '',
      'Serving size: 4',
      'Per serving: 6g net carbs, 300 calories',
      '',
      'Ingredients',
      '1½ lb ground turkey (24 oz)',
      '',
      'Topping',
      '¼ cup Mexican crema (2 oz)',
      '',
      'Steps',
      '1. Brown. Cook the turkey.',
      '2. Simmer for 30 minutes.',
    ].join('\n')
  );
});

const recipe: Recipe = {
  id: 'r',
  title: 'Pizza dough',
  portionsMade: 4,
  ingredients: [],
  steps: [],
  cookedOn: '2026-12-01',
};
const original = { id: 'f1', name: 'Dough card.jpg', mimeType: 'image/jpeg' };

test('printing an unchanged brought-in recipe opens its original file', () => {
  const files = printFiles({ ...recipe, original });
  assert.deepEqual(files.map((f) => f.name), ['Dough card.jpg']);
  assert.equal(files[0].url, 'https://drive.google.com/file/d/f1/view');
  assert.equal(files[0].note, 'Your original, photo');
});

test('a changed one offers the original and the changed version', () => {
  const files = printFiles({ ...recipe, original, edited: true, driveFileId: 'd1' });
  assert.deepEqual(files.map((f) => f.note), ['Your original, photo', 'With your changes, Google Doc']);
  assert.equal(files[1].url, 'https://docs.google.com/document/d/d1/edit');
});

test('a KetoLog recipe opens its Doc, or nothing before it has one', () => {
  assert.deepEqual(printFiles({ ...recipe, driveFileId: 'd1' }).map((f) => f.note), ['Saved by KetoLog, Google Doc']);
  assert.deepEqual(printFiles(recipe), []);
});
