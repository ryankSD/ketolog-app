import { toDayKey, toFoodItem } from './leftovers.ts';
import type { Recipe } from './recipe-types';
import type { ParsedFoodItem } from './types';

/**
 * Foods the Log chat matched to a saved recipe get that recipe's own numbers,
 * for the servings eaten, never numbers Gemini worked out. When and which meal
 * stay as the chat understood them. A recipe that isn't there any more, or no
 * amount, leaves the item as Gemini gave it, without the link.
 */
export function applySavedRecipes(
  items: ParsedFoodItem[],
  recipes: Recipe[],
  now: Date
): ParsedFoodItem[] {
  return items.map((item) => {
    const { recipeId, recipeServings, ...rest } = item;
    if (!recipeId) return item;
    const recipe = recipes.find((r) => r.id === recipeId && !r.deleted);
    if (!recipe || !(recipeServings && recipeServings > 0)) return rest;
    const day = toDayKey(new Date(item.timestamp));
    return {
      ...toFoodItem(recipe, recipeServings, day, item.mealType, now),
      timestamp: item.timestamp,
      ...(item.utcOffsetSeconds !== undefined
        ? { utcOffsetSeconds: item.utcOffsetSeconds }
        : {}),
    };
  });
}
