import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldSearchDrive } from '../src/lib/recipe-lookup.ts';

const base = {
  input: 'one serving of this recipe for dinner',
  photoCount: 0,
  attachedFileCount: 0,
  hasRecipesFolder: true,
};

test('a photo is never swapped for or mixed with a guessed Drive recipe', () => {
  assert.equal(shouldSearchDrive({ ...base, photoCount: 1 }), false);
});

test('an attached Drive recipe is used instead of guessing', () => {
  assert.equal(shouldSearchDrive({ ...base, attachedFileCount: 1 }), false);
});

test('words alone still find a saved recipe', () => {
  const input = '1/4 of my pizza sauce recipe';
  assert.equal(shouldSearchDrive({ ...base, input }), true);
  assert.equal(
    shouldSearchDrive({ ...base, input, hasRecipesFolder: false }),
    true
  );
});

test('without a recipes folder, a plain food does not search Drive', () => {
  assert.equal(
    shouldSearchDrive({ ...base, input: 'two eggs', hasRecipesFolder: false }),
    false
  );
});

test('nothing typed means nothing to search for', () => {
  assert.equal(shouldSearchDrive({ ...base, input: '' }), false);
});
