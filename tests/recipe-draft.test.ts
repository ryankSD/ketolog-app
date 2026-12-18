import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyDraft,
  applyOption,
  readChatReply,
} from '../src/lib/recipe-draft.ts';
import type { FoodMatch, Recipe } from '../src/lib/recipe-types.ts';

const rawRecipe = {
  title: 'Beef stir fry',
  servings: 2,
  ingredients: [
    { id: 'i1', name: 'flank steak', section: 'Main', line: '9 oz flank steak', grams: 255, searchTerm: 'beef, flank, raw' },
    { id: '', name: 'mushrooms', section: 'Main', line: '6 mushrooms, sliced', grams: 113, searchTerm: 'mushrooms, crimini, raw' },
  ],
  steps: [{ title: 'Cook', text: 'Cook it.' }],
};
const changed = {
  reply: 'Added mushrooms.',
  changesRecipe: true,
  recipe: rawRecipe,
  options: [],
};
const food = (name: string, carbs = 0): FoodMatch => ({
  source: 'usda',
  sourceId: name,
  name,
  per100g: { calories: 1, fatGrams: 1, proteinGrams: 1, totalCarbsGrams: carbs, fiberGrams: 0, sugarAlcoholsGrams: 0 },
});
const beef = food('Beef, flank, raw');
const onion = food('Onions, raw', 8);
const current: Recipe = {
  id: 'r1',
  title: 'Beef',
  portionsMade: 2,
  cookedOn: '2026-12-15',
  steps: [{ title: 'Cook', text: 'Cook the beef and onion.' }],
  ingredients: [
    { id: 'i1', name: 'flank steak', section: 'Main', line: '9 oz flank steak', grams: 255, food: beef },
    { id: 'i2', name: 'onion', section: 'Main', line: '1 medium onion, diced', grams: 113, food: onion },
  ],
};
const makeIds = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const draftOf = (recipe: object) =>
  readChatReply({ ...changed, recipe })!.recipe!;

test('a question gets an answer and leaves the recipe alone', () => {
  const answer = readChatReply({
    reply: 'Use less onion.',
    changesRecipe: false,
    recipe: rawRecipe,
    options: [],
  });
  assert.equal(answer?.reply, 'Use less onion.');
  assert.equal(answer?.recipe, null);
});

test('a change comes with the whole recipe', () => {
  const answer = readChatReply(changed);
  assert.equal(answer?.recipe?.ingredients.length, 2);
  assert.equal(answer?.recipe?.ingredients[1].line, '6 mushrooms, sliced');
});

test('a reply with nothing in it is not a reply', () => {
  for (const raw of [null, {}, { reply: '', changesRecipe: false }]) {
    assert.equal(readChatReply(raw), null);
  }
});

test('claiming a change without a usable recipe changes nothing', () => {
  const answer = readChatReply({ ...changed, recipe: { title: 'x', ingredients: [] } });
  assert.equal(answer, null);
});

test('an ingredient with no usable weight has none, not zero', () => {
  for (const grams of [null, undefined, 0, -5, '255', NaN]) {
    const draft = draftOf({
      ...rawRecipe,
      ingredients: [{ ...rawRecipe.ingredients[0], grams }],
    });
    assert.equal(draft.ingredients[0].grams, null);
  }
});

test('nutrition numbers from AI are thrown away', () => {
  const answer = readChatReply({
    ...changed,
    netCarbs: 3,
    recipe: {
      ...rawRecipe,
      netCarbs: 3,
      ingredients: [{ ...rawRecipe.ingredients[0], netCarbs: 1, food: beef }],
    },
  });
  const text = JSON.stringify(answer);
  assert.ok(!text.includes('netCarbs') && !text.includes('per100g'));
});

test('servings fall back to what they were, then to two', () => {
  const draft = draftOf({ ...rawRecipe, servings: 0 });
  const three = { ...current, portionsMade: 3 };
  assert.equal(applyDraft(three, draft, 'd', makeIds()).portionsMade, 3);
  assert.equal(applyDraft(null, draft, 'd', makeIds()).portionsMade, 2);
});

test('unchanged ingredients keep their food match', () => {
  const next = applyDraft(current, draftOf(rawRecipe), '2026-12-16', makeIds());
  assert.equal(next.id, 'r1');
  assert.equal(next.cookedOn, '2026-12-15');
  assert.equal(next.ingredients[0].id, 'i1');
  assert.equal(next.ingredients[0].food, beef);
  assert.equal(next.ingredients[1].food, null);
});

test('a swapped ingredient loses the old food match', () => {
  const swapped = draftOf({
    ...rawRecipe,
    ingredients: [{ ...rawRecipe.ingredients[0], name: 'chicken' }],
  });
  const next = applyDraft(current, swapped, '2026-12-16', makeIds());
  assert.equal(next.ingredients[0].food, null);
});

test('every ingredient gets its own id', () => {
  const [first, second] = rawRecipe.ingredients;
  const draft = draftOf({ ...rawRecipe, ingredients: [first, first, second] });
  const ids = applyDraft(null, draft, '2026-12-16', makeIds()).ingredients.map(
    (i) => i.id
  );
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every(Boolean));
});

const option = (changes: object[], steps: object[] = []) =>
  readChatReply({
    reply: 'Here is one way.',
    changesRecipe: false,
    options: [{ label: 'Try this', changes, steps }],
  })!.options[0];
const noFoods = () => null;

test('an option can use less of an ingredient', () => {
  const half = option([
    { id: 'i2', name: 'onion', section: 'Main', line: '½ medium onion, diced', grams: 57, searchTerm: 'onion', remove: false },
  ]);
  const next = applyOption(current, half, noFoods, makeIds());
  assert.equal(next.ingredients[1].grams, 57);
  assert.equal(next.ingredients[1].line, '½ medium onion, diced');
  assert.equal(next.ingredients[1].food, onion);
  assert.deepEqual(next.steps, current.steps);
  assert.equal(current.ingredients[1].grams, 113);
});

test('an option can leave an ingredient out and update the steps', () => {
  const without = option(
    [{ id: 'i2', name: 'onion', section: '', line: '', grams: null, searchTerm: '', remove: true }],
    [{ title: 'Cook', text: 'Cook the beef.' }]
  );
  const next = applyOption(current, without, noFoods, makeIds());
  assert.deepEqual(next.ingredients.map((i) => i.id), ['i1']);
  assert.equal(next.steps[0].text, 'Cook the beef.');
});

test('an option can swap or add an ingredient', () => {
  const swap = option([
    { id: 'i2', name: 'scallions', section: 'Main', line: '2 scallions, sliced', grams: 30, searchTerm: 'onions, spring', remove: false },
    { id: '', name: 'garlic', section: 'Main', line: '1 clove garlic', grams: 3, searchTerm: 'garlic, raw', remove: false },
  ]);
  const scallion = food('Onions, spring', 5);
  const next = applyOption(
    current,
    swap,
    (name) => (name === 'scallions' ? scallion : null),
    makeIds()
  );
  assert.equal(next.ingredients[1].food, scallion);
  assert.equal(next.ingredients[2].name, 'garlic');
  assert.equal(next.ingredients[2].food, null);
});

test('an option that changes nothing is left out', () => {
  const answer = readChatReply({
    reply: 'Hmm.',
    changesRecipe: false,
    options: [{ label: 'Nothing', changes: [], steps: [] }],
  });
  assert.deepEqual(answer?.options, []);
});

test('a preference to remember is kept, and is empty when none was said', () => {
  const answer = { reply: 'Noted.', changesRecipe: false, recipe: null, options: [] };
  assert.equal(readChatReply(answer)?.rememberPreference, '');
  assert.equal(
    readChatReply({ ...answer, rememberPreference: ' No cilantro ' })?.rememberPreference,
    'No cilantro'
  );
});

test('total time comes from the answer, or stays as it was', () => {
  const timed = draftOf({ ...rawRecipe, totalMinutes: 40 });
  assert.equal(timed.totalMinutes, 40);
  assert.equal(applyDraft(null, timed, 'd', makeIds()).totalMinutes, 40);
  const untimed = draftOf({ ...rawRecipe, totalMinutes: null });
  assert.equal(untimed.totalMinutes, null);
  assert.equal(applyDraft({ ...current, totalMinutes: 25 }, untimed, 'd', makeIds()).totalMinutes, 25);
  assert.equal(applyDraft(null, untimed, 'd', makeIds()).totalMinutes, undefined);
});
