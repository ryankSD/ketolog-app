import assert from 'node:assert/strict';
import { test } from 'node:test';
import { guessIntent } from '../src/lib/intent.ts';

test('food that was eaten is logged', () => {
  for (const text of ['I had 2 eggs', 'ate a burger', 'We ate the chili', 'a serving of turkey chili', '¼ of my pizza sauce', 'half of the egg roll bowl', 'half a serving of turkey chili', 'a bowl of chili', '¼ of my pizza sauce recipe']) {
    assert.equal(guessIntent(text, false), 'log', text);
  }
});

test('anything with a photo is logged, as before', () => {
  assert.equal(guessIntent('what can I make?', true), 'log');
});

test('asking for a recipe starts one', () => {
  for (const text of ['what can I make with chicken and cabbage?', 'beef and broccoli, 9 oz steak, make it', 'I have 4 chicken thighs and half a cabbage', 'a recipe for keto chili', 'a couple of steaks, what can I make?']) {
    assert.equal(guessIntent(text, false), 'make', text);
  }
});

test('when it can’t tell, it asks', () => {
  for (const text of ['turkey chili', 'beef and broccoli', '9 oz steak']) {
    assert.equal(guessIntent(text, false), 'ask', text);
  }
});
