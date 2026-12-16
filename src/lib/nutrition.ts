import type { MealType, OtherNutrient, ParsedFoodItem } from './types';

const SA_TAG_REGEX = /\s*\[SA:(\d+(?:\.\d+)?)g\]\s*/i;
const VALID_MEAL_TYPES: readonly MealType[] = [
  'BREAKFAST',
  'LUNCH',
  'DINNER',
  'SNACK',
];

export function roundMacro(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function clampNonNegative(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, roundMacro(value));
}

export function calculateNetCarbs(
  totalCarbsGrams: number,
  dietaryFiberGrams: number,
  sugarAlcoholsGrams: number
): number {
  const total = Number.isFinite(totalCarbsGrams) ? totalCarbsGrams : 0;
  const fiber = Number.isFinite(dietaryFiberGrams) ? dietaryFiberGrams : 0;
  const sa = Number.isFinite(sugarAlcoholsGrams) ? sugarAlcoholsGrams : 0;
  return Math.max(0, roundMacro(total - fiber - sa));
}

/**
 * Strips any `[SA:<grams>g]` tag from a Google Health `foodDisplayName`
 * and extracts the parsed sugar alcohols value in grams.
 */
export function parseSugarAlcoholTag(rawName: string): {
  displayName: string;
  sugarAlcoholsGrams: number;
} {
  const match = rawName.match(SA_TAG_REGEX);
  const sugarAlcoholsGrams = match ? clampNonNegative(parseFloat(match[1])) : 0;
  const displayName = rawName.replace(SA_TAG_REGEX, ' ').replace(/\s+/g, ' ').trim();
  return {
    displayName: displayName || 'Unnamed Food',
    sugarAlcoholsGrams,
  };
}

/**
 * Formats a `foodDisplayName` for saving to Google Health.
 * Per GOOGLE_HEALTH_API_SPEC.md:
 * If sugarAlcoholsGrams > 0, append `[SA:<grams>g]` (e.g. "Keto Bar [SA:4g]").
 */
export function formatFoodDisplayNameWithSA(
  displayName: string,
  sugarAlcoholsGrams: number
): string {
  const cleanName = displayName.replace(SA_TAG_REGEX, ' ').replace(/\s+/g, ' ').trim();
  const safeName = cleanName || 'Unnamed Food';
  const sa = clampNonNegative(sugarAlcoholsGrams);
  if (sa > 0) {
    const formatted = Number.isInteger(sa) ? String(sa) : String(roundMacro(sa));
    return `${safeName} [SA:${formatted}g]`;
  }
  return safeName;
}

export function normalizeMealType(value: unknown, fallbackTimestamp?: string): MealType {
  if (typeof value === 'string') {
    const upper = value.toUpperCase() as MealType;
    if (VALID_MEAL_TYPES.includes(upper)) {
      return upper;
    }
  }
  if (fallbackTimestamp) {
    const date = new Date(fallbackTimestamp);
    if (!Number.isNaN(date.getTime())) {
      const hour = date.getHours();
      if (hour >= 4 && hour < 11) return 'BREAKFAST';
      if (hour >= 11 && hour < 15) return 'LUNCH';
      if (hour >= 17 && hour < 22) return 'DINNER';
      return 'SNACK';
    }
  }
  return 'SNACK';
}

export function normalizeTimestamp(value: unknown): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

const ENUM_NAME = /^[A-Z][A-Z0-9_]*$/;

/** Not rounded like the macros: a gram of sodium is a lot. */
function sanitizeOtherNutrients(raw: unknown): OtherNutrient[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Array<Partial<OtherNutrient> | null>).flatMap((n) => {
    if (typeof n?.nutrient !== 'string' || !ENUM_NAME.test(n.nutrient)) return [];
    if (typeof n.grams !== 'number' || !(n.grams >= 0 && n.grams <= 100000)) {
      return [];
    }
    const hasUnit = typeof n.unit === 'string' && ENUM_NAME.test(n.unit);
    return [
      {
        nutrient: n.nutrient,
        grams: n.grams,
        ...(hasUnit ? { unit: n.unit } : {}),
      },
    ];
  });
}

export function sanitizeParsedFoodItem(raw: Partial<ParsedFoodItem>): ParsedFoodItem {
  const timestamp = normalizeTimestamp(raw.timestamp);
  const { displayName, sugarAlcoholsGrams: tagSA } = parseSugarAlcoholTag(
    typeof raw.foodDisplayName === 'string' ? raw.foodDisplayName : 'Unnamed Food'
  );
  const calories = Math.round(clampNonNegative(Number(raw.calories ?? 0)));
  const totalFatGrams = clampNonNegative(Number(raw.totalFatGrams ?? 0));
  const proteinGrams = clampNonNegative(Number(raw.proteinGrams ?? 0));
  const totalCarbsGrams = clampNonNegative(Number(raw.totalCarbsGrams ?? 0));
  const dietaryFiberGrams = clampNonNegative(Number(raw.dietaryFiberGrams ?? 0));
  const rawSA = Number(raw.sugarAlcoholsGrams);
  const sugarAlcoholsGrams =
    Number.isFinite(rawSA) && rawSA >= 0 ? clampNonNegative(rawSA) : tagSA;
  const netCarbsGrams = calculateNetCarbs(
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams
  );
  const otherNutrients = sanitizeOtherNutrients(raw.otherNutrients);
  const rawOffset = Number(raw.utcOffsetSeconds);
  const utcOffsetSeconds =
    Number.isFinite(rawOffset) && rawOffset >= -43200 && rawOffset <= 50400
      ? Math.round(rawOffset)
      : undefined;

  return {
    foodDisplayName: displayName,
    timestamp,
    ...(utcOffsetSeconds !== undefined ? { utcOffsetSeconds } : {}),
    mealType: normalizeMealType(raw.mealType, timestamp),
    calories,
    totalFatGrams,
    proteinGrams,
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams,
    netCarbsGrams,
    ...(otherNutrients.length > 0 ? { otherNutrients } : {}),
  };
}
