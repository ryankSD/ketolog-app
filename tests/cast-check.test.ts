import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCheck, type CheckState } from '../src/lib/cast-check.ts';

function setUp(t: { mock: { timers: { enable: (o: { apis: ['setTimeout'] }) => void } } }) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const states: CheckState[] = [];
  let asked = 0;
  const check = createCheck({ ask: () => (asked += 1), onChange: (s) => states.push(s) });
  return { check, states, asked: () => asked };
}

test('an answer in time is live, and asks only once', (t) => {
  const { check, states, asked } = setUp(t);
  check.start();
  t.mock.timers.tick(2900);
  check.answered();
  t.mock.timers.tick(60_000);
  assert.deepEqual(states, ['live']);
  assert.equal(asked(), 1);
});

test('no answer is checked again, then lost', (t) => {
  const { check, states, asked } = setUp(t);
  check.start();
  t.mock.timers.tick(3000);
  assert.deepEqual(states, ['checking']);
  t.mock.timers.tick(3000);
  t.mock.timers.tick(3000);
  assert.deepEqual(states, ['checking', 'lost']);
  assert.equal(asked(), 3);
});

test('tapping again while waiting doesn’t put off finding out', (t) => {
  const { check, states } = setUp(t);
  check.start();
  for (let i = 0; i < 9; i++) {
    t.mock.timers.tick(1000);
    check.start();
  }
  assert.equal(states.includes('lost'), true);
});

test('a late answer brings it back', (t) => {
  const { check, states } = setUp(t);
  check.start();
  for (let i = 0; i < 3; i++) t.mock.timers.tick(3000);
  check.answered();
  assert.equal(states.at(-1), 'live');
});

test('stopping says nothing more', (t) => {
  const { check, states, asked } = setUp(t);
  check.start();
  check.stop();
  t.mock.timers.tick(60_000);
  assert.deepEqual(states, []);
  assert.equal(asked(), 1);
});
