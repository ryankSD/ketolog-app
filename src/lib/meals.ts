import { sumMacros, type MacroTotals } from './macros';
import type { MealType, NutritionLogEntry } from './types';

export interface Meal {
  type: MealType;
  /** In the order they were eaten */
  foods: NutritionLogEntry[];
  totals: MacroTotals;
}

/** A day's entries grouped by meal, latest meal first. */
export function groupMeals(entries: NutritionLogEntry[]): Meal[] {
  const byType = new Map<MealType, NutritionLogEntry[]>();
  const inOrder = [...entries].sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)
  );
  for (const entry of inOrder) {
    const foods = byType.get(entry.mealType);
    if (foods) foods.push(entry);
    else byType.set(entry.mealType, [entry]);
  }
  return [...byType]
    .map(([type, foods]) => ({ type, foods, totals: sumMacros(foods) }))
    .reverse();
}

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
};

/** "8:15 – 8:20 AM", or one time when the meal was eaten all at once. */
export function formatMealTimes(foods: NutritionLogEntry[]): string {
  const times = foods.map((f) => new Date(f.timestamp));
  if (times.length === 0 || times.some((t) => Number.isNaN(t.getTime()))) {
    return '--:--';
  }
  return new Intl.DateTimeFormat([], TIME_FORMAT).formatRange(
    times[0],
    times[times.length - 1]
  );
}
