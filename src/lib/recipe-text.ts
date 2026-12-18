import { formatNumber } from './client-utils';
import { formatIngredient, groupBySection } from './ingredient-line';
import { formatMinutes } from './leftovers';
import type { RecipeText } from './recipe-doc';
import { getNetCarbs, getRecipeTotals } from './recipe-math';
import type { Nutrition, Recipe } from './recipe-types';

function describeNutrition(n: Nutrition): string {
  return [
    `${formatNumber(getNetCarbs(n))}g net carbs`,
    `${formatNumber(Math.round(n.calories))} calories`,
    `${formatNumber(n.fatGrams)}g fat`,
    `${formatNumber(n.proteinGrams)}g protein`,
    `${formatNumber(n.totalCarbsGrams)}g total carbs`,
    `${formatNumber(n.fiberGrams)}g fiber`,
  ].join(', ');
}

/** The recipe in words, for paper and for Google Docs. */
export function describeRecipe(recipe: Recipe): RecipeText {
  const { batch, perPortion, missing } = getRecipeTotals(recipe);
  return {
    title: recipe.title,
    facts: [
      `Serving size: ${recipe.portionsMade}`,
      ...(recipe.totalMinutes ? [`Total time: ${formatMinutes(recipe.totalMinutes)}`] : []),
      `Per serving: ${describeNutrition(perPortion)}`,
      `Whole recipe: ${describeNutrition(batch)}`,
      ...(missing.length > 0 ? [`Not counted: ${missing.join(', ')}`] : []),
    ],
    sections: groupBySection(recipe.ingredients).map(({ section, items }) => ({
      section,
      lines: items.map((i) => formatIngredient(i.line, i.grams)),
    })),
    steps: recipe.steps,
  };
}
