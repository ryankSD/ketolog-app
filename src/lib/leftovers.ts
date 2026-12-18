import { getNetCarbs, getRecipeTotals } from './recipe-math.ts';
import type { Batch, Plan, Recipe } from './recipe-types';
import type { MealType, ParsedFoodItem } from './types';

/** Smaller remainders come from rounding fractions, not from food. */
const CRUMB = 0.005;
const STILL_HAVE_DAYS = 7;

/** The hour each meal starts, as the app already guesses meals. */
export const MEAL_STARTS: Record<MealType, number> = {
  BREAKFAST: 4,
  LUNCH: 11,
  DINNER: 17,
  SNACK: 0,
};

/** When food for a past day is logged, as hours and minutes. */
const USUAL_TIMES: Record<MealType, [number, number]> = {
  BREAKFAST: [8, 0],
  LUNCH: [12, 30],
  DINNER: [18, 30],
  SNACK: [15, 0],
};

const pad = (n: number) => String(n).padStart(2, '0');

export function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  return toDayKey(new Date(year, month - 1, day + days));
}

function toDate(dayKey: string, hours = 12, minutes = 0): Date {
  const [year, month, day] = dayKey.split('-').map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/** Once a meal has started it may have been eaten, so it can be logged. */
export function hasMealStarted(day: string, meal: MealType, now: Date): boolean {
  const today = toDayKey(now);
  if (day !== today) return day < today;
  return now.getHours() >= MEAL_STARTS[meal];
}

/**
 * Takes servings from one batch, or from the recipe's oldest first. A batch
 * that is used up is ended. `taken` can be less than asked if less is left.
 */
export function takeServings(
  batches: Batch[],
  recipeId: string,
  servings: number,
  fromBatchId: string | null
): { batches: Batch[]; taken: number } {
  const order = batches
    .filter(
      (b) =>
        !b.deleted &&
        b.recipeId === recipeId &&
        (fromBatchId === null || b.id === fromBatchId)
    )
    .sort((a, b) => a.madeOn.localeCompare(b.madeOn));
  let wanted = servings;
  const changed = new Map<string, Batch>();
  for (const batch of order) {
    if (wanted < CRUMB) break;
    const used = Math.min(batch.servingsLeft, wanted);
    wanted -= used;
    const left = batch.servingsLeft - used;
    changed.set(
      batch.id,
      left < CRUMB
        ? { ...batch, servingsLeft: 0, deleted: true }
        : { ...batch, servingsLeft: left }
    );
  }
  return {
    batches: batches.map((b) => changed.get(b.id) ?? b),
    taken: servings - Math.max(0, wanted),
  };
}

export function getServingsLeft(batches: Batch[], recipeId: string): number {
  return batches
    .filter((b) => !b.deleted && b.recipeId === recipeId)
    .reduce((sum, b) => sum + b.servingsLeft, 0);
}

const FRACTIONS: Array<[number, string]> = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

/** "1 serving", "½ serving", "2½ servings", "0.4 serving" */
export function formatServings(n: number): string {
  const whole = Math.floor(n + CRUMB);
  const rest = n - whole;
  const fraction = FRACTIONS.find(([value]) => Math.abs(rest - value) < 0.01);
  const amount =
    rest < 0.01
      ? String(whole)
      : fraction
        ? `${whole || ''}${fraction[1]}`
        : String(Math.round(n * 10) / 10);
  return `${amount} ${n > 1 + CRUMB ? 'servings' : 'serving'}`;
}

const mealName = (meal: MealType) => meal.toLowerCase();
const shortDate = (dayKey: string) =>
  toDate(dayKey).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

/** "Today", "Tomorrow", "Saturday", or "Fri, Dec 25" past next week */
export function dayName(dayKey: string, now: Date): string {
  const today = toDayKey(now);
  if (dayKey === today) return 'Today';
  if (dayKey === addDays(today, 1)) return 'Tomorrow';
  if (dayKey === addDays(today, -1)) return 'Yesterday';
  if (dayKey > today && dayKey < addDays(today, 7)) {
    return toDate(dayKey).toLocaleDateString('en-US', { weekday: 'long' });
  }
  return shortDate(dayKey);
}

/** "today at dinner", "Saturday, snack" */
export function describeWhen(day: string, meal: MealType, now: Date): string {
  const name = dayName(day, now);
  return meal === 'SNACK' ? `${name}, snack` : `${name} at ${mealName(meal)}`;
}

/** Worded so a past day can't be read as a future one. */
export function describePlan(
  plan: Plan,
  now: Date
): { text: string; when: 'past' | 'today' | 'later' } {
  const today = toDayKey(now);
  if (plan.day < today) {
    const meal = plan.meal === 'SNACK' ? 'a snack' : mealName(plan.meal);
    const day =
      plan.day === addDays(today, -1) ? 'yesterday' : shortDate(plan.day);
    return { text: `Was for ${meal} ${day}`, when: 'past' };
  }
  return {
    text: describeWhen(plan.day, plan.meal, now),
    when: plan.day === today ? 'today' : 'later',
  };
}

/** "40 min", "1 hr", "1 hr 35 min" */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}

const MEAL_ORDER: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

/** Planned meals the Log screen shows: today's and any missed, earliest first. */
export function getDuePlans(plans: Plan[], now: Date): Plan[] {
  const today = toDayKey(now);
  return plans
    .filter((p) => !p.deleted && p.day <= today)
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) ||
        MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal)
    );
}

/** "Leftovers scheduled for lunch yesterday", "Recipe to make for dinner today" */
export function describeDue(plan: Plan, now: Date): string {
  const today = toDayKey(now);
  const meal = plan.meal === 'SNACK' ? 'a snack' : mealName(plan.meal);
  const day =
    plan.day === today
      ? 'today'
      : plan.day === addDays(today, -1)
        ? 'yesterday'
        : `on ${shortDate(plan.day)}`;
  const kind = plan.batchId ? 'Leftovers scheduled' : 'Recipe to make';
  return `${kind} for ${meal} ${day}`;
}

/** Leftovers still there a week after cooking are asked about once. */
export function needsStillHave(batch: Batch, now: Date): boolean {
  return (
    !batch.deleted &&
    !batch.stillHaveAsked &&
    toDayKey(now) >= addDays(batch.madeOn, STILL_HAVE_DAYS)
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export type RecipeFoodItem = ParsedFoodItem & {
  recipeId: string;
  recipeServings: number;
};

/**
 * An amount of a recipe as a food log entry, from KetoLog's own numbers.
 * Rounded to 0.1 g, and net carbs worked out from the rounded figures, so the
 * food form agrees with them.
 */
export function toFoodItem(
  recipe: Recipe,
  servings: number,
  day: string,
  meal: MealType,
  now: Date
): RecipeFoodItem {
  const { perPortion: p } = getRecipeTotals(recipe);
  const at =
    day === toDayKey(now) ? now : toDate(day, ...USUAL_TIMES[meal]);
  const totalCarbsGrams = round1(p.totalCarbsGrams * servings);
  const dietaryFiberGrams = round1(p.fiberGrams * servings);
  const sugarAlcoholsGrams = round1(p.sugarAlcoholsGrams * servings);
  const amount = Math.abs(servings - 1) < CRUMB ? '' : ` (${formatServings(servings)})`;
  return {
    foodDisplayName: `${recipe.title}${amount}`,
    timestamp: at.toISOString(),
    utcOffsetSeconds: -at.getTimezoneOffset() * 60,
    mealType: meal,
    calories: Math.round(p.calories * servings),
    totalFatGrams: round1(p.fatGrams * servings),
    proteinGrams: round1(p.proteinGrams * servings),
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams,
    netCarbsGrams: round1(
      getNetCarbs({
        calories: 0,
        fatGrams: 0,
        proteinGrams: 0,
        totalCarbsGrams,
        fiberGrams: dietaryFiberGrams,
        sugarAlcoholsGrams,
      })
    ),
    recipeId: recipe.id,
    recipeServings: servings,
  };
}
