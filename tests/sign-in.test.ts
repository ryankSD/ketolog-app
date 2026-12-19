import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const API = new URL('../src/app/api/', import.meta.url);
const routes = readdirSync(API, { recursive: true, encoding: 'utf8' })
  .filter((path) => path.endsWith('route.ts'))
  .map((path) => ({
    path: path.replaceAll('\\', '/'),
    code: readFileSync(new URL(path.replaceAll('\\', '/'), API), 'utf8'),
  }));
/** Each handler's own code, from its start to the next one */
const handlers = (code: string) =>
  code.split(/(?=^export async function (?:GET|POST|PUT|PATCH|DELETE)\b)/m).slice(1);

test('whatever uses the owner’s keys asks for a sign-in first', () => {
  const paid = routes.filter(({ code }) => /process\.env\.\w*API_KEY/.test(code));
  assert.ok(paid.length >= 6, 'found the routes that use a key');
  for (const { path, code } of paid) {
    for (const handler of handlers(code)) {
      const check = handler.indexOf('await requireSignIn()');
      const key = handler.indexOf('process.env.');
      assert.ok(check > 0 && (key < 0 || check < key), `${path} checks before using a key`);
    }
  }
});
