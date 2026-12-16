import { formatNumber } from './client-utils';
import type { DailyTargets, NutritionLogEntry } from './types';

/** Amounts eaten, with the same keys as the daily targets they count toward. */
export type MacroTotals = DailyTargets;
export type MacroKey = keyof DailyTargets;

/** Net carbs, calories and fat are limits. Protein is a goal: passing it is fine. */
const LIMITS: MacroKey[] = ['netCarbsGrams', 'calories', 'fatGrams'];

const round1 = (n: number) => Math.round(n * 10) / 10;

export function sumMacros(entries: NutritionLogEntry[]): MacroTotals {
  const totals: MacroTotals = {
    calories: 0,
    fatGrams: 0,
    proteinGrams: 0,
    netCarbsGrams: 0,
  };
  for (const entry of entries) {
    totals.calories += entry.calories;
    totals.fatGrams += entry.totalFatGrams;
    totals.proteinGrams += entry.proteinGrams;
    totals.netCarbsGrams += entry.netCarbsGrams;
  }
  return {
    calories: Math.round(totals.calories),
    fatGrams: round1(totals.fatGrams),
    proteinGrams: round1(totals.proteinGrams),
    netCarbsGrams: round1(totals.netCarbsGrams),
  };
}

export interface MacroStatus {
  eaten: number;
  /** Eaten as a share of the target; above 1 is past it */
  ratio: number;
  /** Distance from the target, always zero or more */
  amount: number;
  state: 'left' | 'over' | 'to go' | 'past goal';
}

export function getMacroStatus(
  key: MacroKey,
  totals: MacroTotals,
  targets: DailyTargets
): MacroStatus {
  const eaten = totals[key];
  const target = targets[key];
  const remaining = round1(target - eaten);
  const isLimit = LIMITS.includes(key);
  let state: MacroStatus['state'];
  if (isLimit) state = remaining < 0 ? 'over' : 'left';
  else state = remaining > 0 ? 'to go' : 'past goal';
  return {
    eaten,
    // With a target of zero, anything eaten fills the level completely
    ratio: target > 0 ? eaten / target : eaten > 0 ? 2 : 0,
    amount: Math.abs(remaining),
    state,
  };
}

export function isOverAnyLimit(
  totals: MacroTotals,
  targets: DailyTargets
): boolean {
  return LIMITS.some(
    (key) => getMacroStatus(key, totals, targets).state === 'over'
  );
}

/**
 * Fat and protein where space is tight: whole grams, except below 10, so a
 * small amount over a limit never reads as "0g over".
 */
export function formatGlance(n: number): string {
  return formatNumber(Math.abs(n) < 10 ? n : Math.round(n));
}
