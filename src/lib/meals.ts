import { sumMacros, type MacroTotals } from './macros';
import { MEAL_TYPES, type MealType, type NutritionLogEntry } from './types';

export type SortField = 'time' | 'netCarbs';
/** down: newest or highest first. up: oldest or lowest first. */
export type SortDirection = 'down' | 'up';

export interface LogSort {
  field: SortField;
  direction: SortDirection;
}

export interface Meal {
  type: MealType;
  foods: NutritionLogEntry[];
  totals: MacroTotals;
}

const byNewest = (a: NutritionLogEntry, b: NutritionLogEntry) =>
  Date.parse(b.timestamp) - Date.parse(a.timestamp);

export function sortEntries(
  entries: NutritionLogEntry[],
  { field, direction }: LogSort
): NutritionLogEntry[] {
  const sign = direction === 'down' ? 1 : -1;
  return [...entries].sort((a, b) =>
    field === 'time'
      ? sign * byNewest(a, b)
      : sign * (b.netCarbsGrams - a.netCarbsGrams) || byNewest(a, b)
  );
}

/** Splits entries by meal, breakfast first, keeping their order within each. */
export function groupByMeal(entries: NutritionLogEntry[]): Meal[] {
  return MEAL_TYPES.map((type) => {
    const foods = entries.filter((e) => e.mealType === type);
    return { type, foods, totals: sumMacros(foods) };
  }).filter((meal) => meal.foods.length > 0);
}
