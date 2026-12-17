import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatIngredient,
  formatWeight,
  groupBySection,
  readOunces,
  replaceOunces,
} from '../src/lib/ingredient-line.ts';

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

test('ingredients are grouped under their section, in order', () => {
  const items = [
    { name: 'beef', section: 'Main' },
    { name: 'soy', section: 'Sauce' },
    { name: 'onion', section: 'Main' },
  ];
  assert.deepEqual(
    groupBySection(items).map((g) => [g.section, g.items.map((i) => i.name)]),
    [['Main', ['beef', 'onion']], ['Sauce', ['soy']]]
  );
});

test('ounces written in a line are read and replaced', () => {
  assert.equal(readOunces('9 oz flank steak'), 9);
  assert.equal(readOunces('4.5 oz mushrooms'), 4.5);
  assert.equal(readOunces('1 medium onion'), null);
  assert.equal(readOunces('1½ oz cheese'), null);
  assert.equal(replaceOunces('9 oz flank steak', 12), '12 oz flank steak');
  assert.equal(replaceOunces('1 medium onion', 5), '1 medium onion');
});
