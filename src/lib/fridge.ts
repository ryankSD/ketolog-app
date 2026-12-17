import type { Portion, Recipe } from './recipe-types';

/** Smaller remainders come from rounding fractions, not from food. */
const CRUMB = 0.005;
const EVENING_HOUR = 20;
const MORNING_HOUR = 9;
const STILL_HAVE_DAYS = 7;

export type FollowUp = { kind: 'ate' | 'still-have'; portionId: string };

function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return toDateKey(new Date(year, month - 1, day + days));
}

function change(
  portions: Portion[],
  id: string,
  update: (portion: Portion) => Portion[]
): Portion[] {
  return portions.flatMap((p) =>
    p.id === id && p.status === 'left' ? update(p) : [p]
  );
}

/** One portion for each date, or for each null when there is no plan. */
export function addPortions(
  portions: Portion[],
  recipe: Recipe,
  plannedDates: (string | null)[],
  ids: string[]
): Portion[] {
  return [
    ...portions,
    ...plannedDates.map(
      (plannedDate, i): Portion => ({
        id: ids[i],
        recipeId: recipe.id,
        amount: 1,
        plannedDate,
        status: 'left',
      })
    ),
  ];
}

/** What isn't eaten goes back as a portion with no date. */
export function eatPortion(
  portions: Portion[],
  id: string,
  amount: number,
  logEntryName: string,
  newId: string
): Portion[] {
  if (!(amount > 0)) return portions;
  return change(portions, id, (portion) => {
    const remainder = portion.amount - amount;
    const hasRemainder = remainder >= CRUMB;
    const eaten: Portion = {
      ...portion,
      amount: hasRemainder ? amount : portion.amount,
      status: 'eaten',
      logEntryName,
    };
    if (!hasRemainder) return [eaten];
    const { snoozedOn: _snoozedOn, ...rest } = portion;
    return [
      eaten,
      { ...rest, id: newId, amount: remainder, plannedDate: null },
    ];
  });
}

/** Puts back what a log entry took, after the entry is undone or deleted. */
export function undoEat(portions: Portion[], logEntryName: string): Portion[] {
  if (!logEntryName) return portions;
  return portions.map((portion) => {
    if (portion.status !== 'eaten' || portion.logEntryName !== logEntryName) {
      return portion;
    }
    const { logEntryName: _logEntryName, ...rest } = portion;
    return { ...rest, status: 'left' };
  });
}

/** Sets the day to eat a portion, or clears it with null. */
export function planPortion(
  portions: Portion[],
  id: string,
  date: string | null
): Portion[] {
  return change(portions, id, ({ snoozedOn: _snoozedOn, ...portion }) => [
    { ...portion, plannedDate: date },
  ]);
}

export function tossPortion(portions: Portion[], id: string): Portion[] {
  return change(portions, id, (portion) => [{ ...portion, status: 'tossed' }]);
}

/** "Not yet" */
export function snoozePortion(
  portions: Portion[],
  id: string,
  now: Date
): Portion[] {
  return change(portions, id, (portion) => [
    { ...portion, snoozedOn: toDateKey(now) },
  ]);
}

/** Covers every portion of the recipe, so it is asked about once. */
export function markStillHaveAsked(
  portions: Portion[],
  recipeId: string
): Portion[] {
  return portions.map((portion) =>
    portion.recipeId === recipeId
      ? { ...portion, stillHaveAsked: true }
      : portion
  );
}

export function getAmountLeft(portions: Portion[], recipeId: string): number {
  return portions
    .filter((p) => p.recipeId === recipeId && p.status === 'left')
    .reduce((sum, p) => sum + p.amount, 0);
}

function isDueToAsk(portion: Portion, now: Date): boolean {
  const { plannedDate, snoozedOn } = portion;
  const today = toDateKey(now);
  if (plannedDate === null || snoozedOn === today) return false;
  if (plannedDate === today) return now.getHours() >= EVENING_HOUR;
  return (
    addDays(plannedDate, 1) === today && now.getHours() >= MORNING_HOUR
  );
}

/** The one question to ask now, if any. */
export function getFollowUp(
  portions: Portion[],
  recipes: Recipe[],
  now: Date
): FollowUp | null {
  const left = portions.filter((p) => p.status === 'left');

  const due = left.find((p) => isDueToAsk(p, now));
  if (due) return { kind: 'ate', portionId: due.id };

  const today = toDateKey(now);
  const yesterday = addDays(today, -1);
  const forgotten = left.find((portion) => {
    const recipe = recipes.find((r) => r.id === portion.recipeId);
    return (
      recipe !== undefined &&
      !portion.stillHaveAsked &&
      (portion.plannedDate === null || portion.plannedDate < yesterday) &&
      today >= addDays(recipe.cookedOn, STILL_HAVE_DAYS)
    );
  });
  return forgotten ? { kind: 'still-have', portionId: forgotten.id } : null;
}
