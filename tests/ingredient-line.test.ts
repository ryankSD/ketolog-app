import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatIngredient, formatWeight } from '../src/lib/ingredient-line.ts';

test('counted ingredients show their weight', () => {
  assert.equal(formatIngredient('4 chicken thighs', 340), '4 chicken thighs (12 oz)');
  assert.equal(
    formatIngredient('1 medium onion, diced', 113),
    '1 medium onion, diced (4 oz)'
  );
});

test('a line that already has a measure is left alone', () => {
  for (const line of [
    '9 oz flank steak',
    '1 lb ground beef',
    '200 g cabbage',
    '¼ cup heavy cream',
    '1½ tbsp avocado oil',
    '2 cloves garlic, minced',
    'Pinch of salt',
  ]) {
    assert.equal(formatIngredient(line, 60), line);
  }
});

test('words that only look like a measure do not count', () => {
  assert.equal(formatIngredient('1 large egg', 50), '1 large egg (1.8 oz)');
  assert.equal(formatIngredient('1 cupcake liner', 50), '1 cupcake liner (1.8 oz)');
});

test('an unknown or tiny weight is not shown', () => {
  assert.equal(formatIngredient('1 packet noodles', null), '1 packet noodles');
  assert.equal(formatIngredient('1 bay leaf', 0.5), '1 bay leaf');
});

test('weights read naturally', () => {
  assert.equal(formatWeight(340), '12 oz');
  assert.equal(formatWeight(100), '3.5 oz');
});
