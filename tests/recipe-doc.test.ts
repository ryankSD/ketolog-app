import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildRecipeHtml } from '../src/lib/recipe-doc.ts';

const text = {
  title: 'Mac & <cheese>',
  facts: ['Serving size: 2', '5g net carbs per serving'],
  sections: [
    { section: 'Main', lines: ['4 chicken thighs (12 oz)'] },
    { section: '', lines: ['1 tbsp butter'] },
  ],
  steps: [{ title: 'Cook', text: 'Cook it.' }],
};

test('the document has the facts, ingredients and steps in order', () => {
  const html = buildRecipeHtml(text);
  const order = ['Serving size: 2', '5g net carbs', 'Main', '4 chicken thighs (12 oz)', '1 tbsp butter', 'Cook it.'];
  const positions = order.map((part) => html.indexOf(part));
  assert.ok(positions.every((p) => p >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('text can’t become markup', () => {
  const html = buildRecipeHtml(text);
  assert.ok(html.includes('Mac &amp; &lt;cheese&gt;'));
  assert.ok(!html.includes('<cheese>'));
});
