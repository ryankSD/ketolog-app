import type { Ingredient, Nutrition, Recipe } from './recipe-types';

const NUTRIENTS = [
  'calories',
  'fatGrams',
  'proteinGrams',
  'totalCarbsGrams',
  'fiberGrams',
  'sugarAlcoholsGrams',
] as const satisfies ReadonlyArray<keyof Nutrition>;

function buildNutrition(value: (key: keyof Nutrition) => number): Nutrition {
  return Object.fromEntries(
    NUTRIENTS.map((key) => [key, value(key)])
  ) as unknown as Nutrition;
}

/** Null when the weight or the nutrition data isn't known. */
export function getIngredientNutrition({
  grams,
  food,
}: Ingredient): Nutrition | null {
  if (grams === null || food === null) return null;
  return buildNutrition((key) => (food.per100g[key] * grams) / 100);
}

export interface RecipeTotals {
  batch: Nutrition;
  perPortion: Nutrition;
  /** Names of ingredients the totals leave out because they have no data */
  missing: string[];
}

/** Full precision. Round only when showing a number. */
export function getRecipeTotals(recipe: Recipe): RecipeTotals {
  const missing: string[] = [];
  const known: Nutrition[] = [];
  for (const ingredient of recipe.ingredients) {
    const nutrition = getIngredientNutrition(ingredient);
    if (nutrition) known.push(nutrition);
    else missing.push(ingredient.name);
  }
  const batch = buildNutrition((key) =>
    known.reduce((sum, nutrition) => sum + nutrition[key], 0)
  );
  return {
    batch,
    perPortion: buildNutrition((key) => batch[key] / recipe.portionsMade),
    missing,
  };
}

export function getNetCarbs(n: Nutrition): number {
  return Math.max(0, n.totalCarbsGrams - n.fiberGrams - n.sugarAlcoholsGrams);
}
