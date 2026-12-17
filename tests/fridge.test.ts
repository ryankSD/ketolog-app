import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addPortions,
  eatPortion,
  getAmountLeft,
  getFollowUp,
  markStillHaveAsked,
  planPortion,
  snoozePortion,
  tossPortion,
  undoEat,
} from '../src/lib/fridge.ts';
import type { Portion, Recipe } from '../src/lib/recipe-types.ts';

const recipe: Recipe = {
  id: 'r1',
  title: 'Beef and broccoli',
  portionsMade: 2,
  ingredients: [],
  steps: [],
  cookedOn: '2026-12-16',
};

const one: Portion[] = [
  { id: 'p1', recipeId: 'r1', amount: 1, plannedDate: null, status: 'left' },
];
const planned = planPortion(one, 'p1', '2026-12-16');
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute);
const ask = (portions: Portion[], now: Date) =>
  getFollowUp(portions, [recipe], now)?.kind ?? null;

test('cooking adds one portion for each planned date', () => {
  const portions = addPortions([], recipe, ['2026-12-16', null], ['a', 'b']);
  assert.deepEqual(portions, [
    { id: 'a', recipeId: 'r1', amount: 1, plannedDate: '2026-12-16', status: 'left' },
    { id: 'b', recipeId: 'r1', amount: 1, plannedDate: null, status: 'left' },
  ]);
});

test('eating half leaves half with no date', () => {
  const portions = eatPortion(planned, 'p1', 0.5, 'log/1', 'p2');
  const eaten = portions.find((p) => p.status === 'eaten');
  const left = portions.find((p) => p.status === 'left');
  assert.equal(eaten?.amount, 0.5);
  assert.equal(eaten?.logEntryName, 'log/1');
  assert.equal(left?.id, 'p2');
  assert.equal(left?.amount, 0.5);
  assert.equal(left?.plannedDate, null);
});

test('three thirds empty a portion exactly', () => {
  let portions = eatPortion(one, 'p1', 1 / 3, 'log/1', 'p2');
  portions = eatPortion(portions, 'p2', 1 / 3, 'log/2', 'p3');
  portions = eatPortion(portions, 'p3', 0.33, 'log/3', 'p4');
  assert.equal(getAmountLeft(portions, 'r1'), 0);
});

test('eating more than is left eats what is left', () => {
  const portions = eatPortion(one, 'p1', 3, 'log/1', 'p2');
  assert.equal(portions.length, 1);
  assert.equal(portions[0].amount, 1);
});

test('a portion already eaten cannot be eaten again', () => {
  const portions = eatPortion(one, 'p1', 1, 'log/1', 'p2');
  assert.deepEqual(eatPortion(portions, 'p1', 1, 'log/2', 'p3'), portions);
});

test('eating nothing changes nothing', () => {
  assert.deepEqual(eatPortion(one, 'p1', 0, 'log/1', 'p2'), one);
});

test('undo puts back what was eaten', () => {
  const portions = undoEat(eatPortion(one, 'p1', 0.5, 'log/1', 'p2'), 'log/1');
  assert.equal(getAmountLeft(portions, 'r1'), 1);
  assert.ok(portions.every((p) => p.logEntryName === undefined));
});

test('undo for an unnamed entry changes nothing', () => {
  const portions = eatPortion(one, 'p1', 1, '', 'p2');
  assert.deepEqual(undoEat(portions, ''), portions);
});

test('thrown out portions are not left', () => {
  assert.equal(getAmountLeft(tossPortion(one, 'p1'), 'r1'), 0);
});

test('amount left counts only that recipe', () => {
  const other: Portion = { ...one[0], id: 'x', recipeId: 'r2' };
  assert.equal(getAmountLeft([...one, other], 'r1'), 1);
});

test('asks about a planned portion at 8 PM and 9 AM, then stops', () => {
  assert.equal(ask(planned, at(16, 19, 59)), null);
  assert.equal(ask(planned, at(16, 20)), 'ate');
  assert.equal(ask(planned, at(17, 8, 59)), null);
  assert.equal(ask(planned, at(17, 9)), 'ate');
  assert.equal(ask(planned, at(17, 23, 59)), 'ate');
  assert.equal(ask(planned, at(18, 0)), null);
});

test('"Not yet" waits until morning, then stops', () => {
  const once = snoozePortion(planned, 'p1', at(16, 20, 5));
  assert.equal(ask(once, at(16, 23)), null);
  assert.equal(ask(once, at(17, 9)), 'ate');
  const twice = snoozePortion(once, 'p1', at(17, 9, 5));
  assert.equal(ask(twice, at(17, 20)), null);
});

test('moving to another day asks again that day', () => {
  const snoozed = snoozePortion(planned, 'p1', at(16, 20));
  const moved = planPortion(snoozed, 'p1', '2026-12-16');
  assert.equal(ask(moved, at(16, 21)), 'ate');
});

test('asks once if an unplanned portion is still there after 7 days', () => {
  assert.equal(ask(one, at(22, 23)), null);
  assert.equal(ask(one, at(23, 0)), 'still-have');
  assert.equal(ask(markStillHaveAsked(one, 'r1'), at(23, 0)), null);
});

test('"still have" covers a plan that passed, but not one ahead', () => {
  assert.equal(ask(planned, at(23, 12)), 'still-have');
  assert.equal(ask(planPortion(one, 'p1', '2026-12-25'), at(23, 12)), null);
});

test('asks about tonight before asking about older food', () => {
  const old: Portion = { ...one[0], id: 'p0' };
  const tonight = planPortion(one, 'p1', '2026-12-23');
  assert.equal(
    getFollowUp([old, ...tonight], [recipe], at(23, 20))?.portionId,
    'p1'
  );
});

test('never asks about eaten or thrown out portions', () => {
  assert.equal(ask(tossPortion(planned, 'p1'), at(16, 21)), null);
  assert.equal(ask(eatPortion(one, 'p1', 1, 'l', 'p2'), at(24, 12)), null);
});
