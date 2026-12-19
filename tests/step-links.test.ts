import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ingredient, Recipe } from '../src/lib/recipe-types.ts';
import { getLinkKey, needsLinks, readStepLinks, readStepUses } from '../src/lib/step-links.ts';

const ingredient = (id: string, name: string): Ingredient => ({
  id,
  name,
  section: '',
  line: `1 ${name}`,
  grams: 100,
  food: null,
});
const recipe: Recipe = {
  id: 'r1',
  title: 'Chili',
  portionsMade: 2,
  ingredients: [ingredient('a', 'beef'), ingredient('b', 'butter')],
  steps: [
    { title: 'Brown', text: 'Brown the beef in half the butter.' },
    { title: 'Finish', text: 'Add everything else.' },
  ],
  cookedOn: '2026-12-19',
};
const answer = (...steps: unknown[]) => ({ steps });

test('Gemini’s numbers become ingredient ids, one list per step', () => {
  const uses = readStepUses(
    answer(
      { step: 2, uses: [{ ingredient: 2, amount: '' }] },
      { step: 1, uses: [{ ingredient: 1, amount: null }, { ingredient: 2, amount: ' half the butter ' }] }
    ),
    recipe
  );
  assert.deepEqual(uses, [
    [{ ingredientId: 'a' }, { ingredientId: 'b', amount: 'half the butter' }],
    [{ ingredientId: 'b' }],
  ]);
});

test('ingredients and steps the recipe doesn’t have are ignored', () => {
  const uses = readStepUses(
    answer(
      { step: 1, uses: [{ ingredient: 1 }, { ingredient: 1 }, { ingredient: 3 }, { ingredient: 0 }, null] },
      { step: 9, uses: [{ ingredient: 1 }] }
    ),
    recipe
  );
  assert.deepEqual(uses, [[{ ingredientId: 'a' }], []]);
});

test('an answer with nothing usable is no answer', () => {
  for (const raw of [null, {}, answer(), answer({ step: 1, uses: [] }), answer({ step: 1, uses: [{ ingredient: 7 }] })]) {
    assert.equal(readStepUses(raw, recipe), null);
  }
});

test('links are needed until saved, and again when the recipe changes', () => {
  const linked: Recipe = { ...recipe, stepLinks: { key: getLinkKey(recipe), uses: [[], []] } };
  assert.equal(needsLinks(recipe), true);
  assert.equal(needsLinks(linked), false);

  const [beef, butter] = recipe.ingredients;
  // An amount isn't part of which step uses what
  assert.equal(needsLinks({ ...linked, title: 'Best chili', ingredients: [{ ...beef, line: '2 lb beef', grams: 900 }, butter] }), false);
  assert.equal(needsLinks({ ...linked, ingredients: [beef] }), true);
  assert.equal(needsLinks({ ...linked, ingredients: [{ ...beef, name: 'turkey' }, butter] }), true);
  assert.equal(needsLinks({ ...linked, steps: [recipe.steps[0]] }), true);
  assert.equal(needsLinks({ ...linked, steps: [recipe.steps[0], { title: '', text: 'Serve.' }] }), true);
});

test('a recipe without steps or ingredients needs no links', () => {
  assert.equal(needsLinks({ ...recipe, steps: [] }), false);
  assert.equal(needsLinks({ ...recipe, ingredients: [] }), false);
});

test('saved links that can’t be read are dropped', () => {
  const good = { key: 'k', uses: [[{ ingredientId: 'a', amount: 'half' }], []] };
  assert.deepEqual(readStepLinks(good), good);
  assert.equal(readStepLinks({ key: 'k' }), null);
  assert.equal(readStepLinks({ uses: [] }), null);
  assert.deepEqual(readStepLinks({ key: 'k', uses: [[{ nope: 1 }], 'x'] }), { key: 'k', uses: [[], []] });
});
