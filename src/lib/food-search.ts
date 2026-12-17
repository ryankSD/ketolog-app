import type { FoodMatch } from './recipe-types';

/** USDA's own spelling of foods people call something else. */
const SYNONYMS: Array<[RegExp, string]> = [
  [/\b(baby bellas?|cremini)\b/g, 'crimini'],
  [/\b(scallions?|green onions?)\b/g, 'onions spring scallions'],
  [/\bbell peppers?\b/g, 'peppers sweet'],
  [/\bzucchini\b/g, 'squash zucchini'],
];

/** Words that say how a food is prepared or sold, not which food it is. */
const PREPARATION = new Set([
  'raw', 'fresh', 'chopped', 'sliced', 'minced', 'diced', 'grated', 'large',
  'medium', 'small', 'boneless', 'skinless', 'and', 'or', 'with', 'of',
]);

/** Below this many grams of carbs, missing fiber can't matter. */
const TRACE_CARBS = 1;
const CLOSE_ENOUGH = 0.6;
/**
 * A label can print 0g for up to half a gram in a one-tablespoon serving.
 * Above this many grams per 100 g, rounding can't be the reason.
 */
const ROUNDS_TO_ZERO = 7;

export function normalizeFoodQuery(query: string): string {
  return SYNONYMS.reduce(
    (text, [pattern, name]) => text.replace(pattern, name),
    query.toLowerCase().trim()
  );
}

function toWords(text: string): string[] {
  return (normalizeFoodQuery(text).match(/[a-z]+/g) ?? [])
    .filter((word) => word.length > 1 && !PREPARATION.has(word))
    .map((word) => word.replace(/(?<=[a-z]{2}[^s])s$/, ''));
}

/** How much of what was asked for the food's name covers, from 0 to 1. */
function getCoverage(query: string, name: string): number {
  const wanted = new Set(toWords(query));
  if (wanted.size === 0) return 0;
  const found = new Set(toWords(name));
  return [...wanted].filter((word) => found.has(word)).length / wanted.size;
}

/** Whether a food is safe to use without the owner choosing it. */
export function isCloseMatch(query: string, food: FoodMatch): boolean {
  return getCoverage(query, food.name) >= CLOSE_ENOUGH;
}

function pickClosest(query: string, foods: FoodMatch[]): FoodMatch | null {
  let best: FoodMatch | null = null;
  let bestCoverage = 0;
  for (const food of foods) {
    const coverage = getCoverage(query, food.name);
    // A packaged food has to cover every word, or it may be another brand
    const enough = food.brand ? 1 : CLOSE_ENOUGH;
    if (coverage >= enough && coverage > bestCoverage) {
      best = food;
      bestCoverage = coverage;
    }
  }
  return best;
}

/** The closest food, or null when none is close enough. Earlier wins a tie. */
export function pickFood(query: string, foods: FoodMatch[]): FoodMatch | null {
  const best = pickClosest(query, foods);
  if (!best?.brand || best.per100g.totalCarbsGrams > 0) return best;

  // The label says no carbs. If the same food has a few when measured in a
  // lab, they were rounded away, so use the measured food.
  const brandWords = new Set(toWords(best.brand));
  const plainName = toWords(query)
    .filter((word) => !brandWords.has(word))
    .join(' ');
  const measured = pickClosest(
    plainName,
    foods.filter((food) => !food.brand)
  );
  const carbs = measured?.per100g.totalCarbsGrams ?? 0;
  return carbs > TRACE_CARBS && carbs <= ROUNDS_TO_ZERO ? measured : best;
}

/** Best first: covers the words asked for, then raw, then the plainest name. */
export function rankFoods(query: string, foods: FoodMatch[]): FoodMatch[] {
  const score = ({ name }: FoodMatch) =>
    getCoverage(query, name) * 10 +
    (/\braw\b/i.test(name) ? 0.5 : 0) -
    toWords(name).length * 0.1;
  return foods
    .map((food) => ({ food, score: score(food) }))
    .sort((a, b) => b.score - a.score)
    .map(({ food }) => food);
}

interface UsdaFood {
  fdcId?: unknown;
  description?: unknown;
  brandName?: unknown;
  brandOwner?: unknown;
  foodNutrients?: unknown;
}

/**
 * Reads one USDA search result. Null if it can't give trustworthy net carbs:
 * a missing number is unknown, not zero.
 */
export function toFoodMatch(raw: unknown): FoodMatch | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { fdcId, description, brandName, brandOwner, foodNutrients } =
    raw as UsdaFood;
  if (typeof description !== 'string' || !Array.isArray(foodNutrients)) {
    return null;
  }

  const read = (nutrientNumber: string): number | null => {
    const found = (
      foodNutrients as Array<{ nutrientNumber?: string; value?: unknown } | null>
    ).find((n) => n?.nutrientNumber === nutrientNumber);
    return typeof found?.value === 'number' && Number.isFinite(found.value)
      ? Math.max(0, found.value)
      : null;
  };

  const totalCarbsGrams = read('205');
  const fatGrams = read('204');
  const proteinGrams = read('203');
  if (totalCarbsGrams === null || fatGrams === null || proteinGrams === null) {
    return null;
  }
  const fiberGrams = read('291');
  if (fiberGrams === null && totalCarbsGrams > TRACE_CARBS) return null;

  const brand = [brandName, brandOwner].find(
    (b): b is string => typeof b === 'string' && b.trim() !== ''
  );
  return {
    source: 'usda',
    sourceId: String(fdcId ?? ''),
    name: brand ? `${description} (${brand})` : description,
    ...(brand ? { brand } : {}),
    per100g: {
      calories:
        read('208') ??
        read('957') ??
        read('958') ??
        fatGrams * 9 + (proteinGrams + totalCarbsGrams) * 4,
      fatGrams,
      proteinGrams,
      totalCarbsGrams,
      fiberGrams: fiberGrams ?? 0,
      sugarAlcoholsGrams: 0,
    },
  };
}
