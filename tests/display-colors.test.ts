import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(`../src/app/${path}`, import.meta.url), 'utf8');

test('the kitchen display uses the app’s dark colors', () => {
  const app = new Map(
    [...read('globals.css').matchAll(/--color-([\w-]+): light-dark\([^,]+, (#\w+)\)/g)].map((m) => [m[1], m[2]])
  );
  const display = [...read('cast/display.css').matchAll(/--color-([\w-]+): (#\w+)/g)];
  assert.ok(display.length >= 6);
  for (const [, name, value] of display) assert.equal(value, app.get(name), name);
});
