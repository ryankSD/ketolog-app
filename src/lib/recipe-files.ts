import type {
  FoodMatch,
  Ingredient,
  OriginalFile,
  Recipe,
} from './recipe-types';
import type { DriveFileItem } from './types';

/** The saved recipe a Drive file is already in KetoLog as: read from it, or written to it. */
export const findFromFile = (recipes: Recipe[], fileId: string): Recipe | null =>
  recipes.find((r) => r.original?.id === fileId || r.driveFileId === fileId) ??
  null;

export const toOriginal = (file: DriveFileItem): OriginalFile => ({
  id: file.id,
  name: file.name,
  mimeType: file.mimeType,
  ...(file.modifiedTime ? { modifiedTime: file.modifiedTime } : {}),
});

/** Whether the file was edited in Drive after KetoLog read it. */
export function hasChangedInDrive(
  recipe: Recipe,
  file: DriveFileItem | undefined
): boolean {
  const read = Date.parse(recipe.original?.modifiedTime ?? '');
  const now = Date.parse(file?.modifiedTime ?? '');
  return recipe.original?.id === file?.id && now > read;
}

/** Ingredients the recipe had before keep the nutrition found for them. */
export function keepFoods(next: Recipe, before: Recipe | null): Recipe {
  const foods = new Map(
    before?.ingredients.map((i) => [i.name.toLowerCase(), i.food])
  );
  return {
    ...next,
    ingredients: next.ingredients.map((i) => ({
      ...i,
      food: i.food ?? foods.get(i.name.toLowerCase()) ?? null,
    })),
  };
}

/**
 * The recipe to save once a file was read. Reading a file again replaces what
 * the recipe says, and keeps its star, its count and its Google Doc.
 */
export function toSavedFromFile(
  read: Recipe,
  original: OriginalFile,
  base: Recipe | null
): Recipe {
  const content = {
    title: read.title,
    portionsMade: read.portionsMade,
    ...(read.totalMinutes ? { totalMinutes: read.totalMinutes } : {}),
    ingredients: read.ingredients,
    steps: read.steps,
  };
  if (!base) {
    return { ...content, id: read.id, cookedOn: read.cookedOn, made: 0, original };
  }
  const { edited: _edited, totalMinutes: _totalMinutes, ...kept } = base;
  return { ...kept, ...content, original };
}

/**
 * The recipe with nutrition found for one ingredient, or the same recipe if
 * that ingredient was changed, removed or given other data meanwhile.
 */
export function withFood(
  recipe: Recipe,
  { id, name }: Pick<Ingredient, 'id' | 'name'>,
  food: FoodMatch
): Recipe {
  if (!recipe.ingredients.some((i) => i.id === id && i.name === name && !i.food)) {
    return recipe;
  }
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((i) => {
      if (i.id !== id) return i;
      const { searchTerm: _searchTerm, ...found } = i;
      return { ...found, food };
    }),
  };
}

/**
 * Adds nutrition found after a recipe was saved. Returns the same list if it
 * no longer belongs: the recipe was deleted, or the ingredient changed.
 */
export function fillFood(
  recipes: Recipe[],
  recipeId: string,
  ingredient: Pick<Ingredient, 'id' | 'name'>,
  food: FoodMatch
): Recipe[] {
  const recipe = recipes.find((r) => r.id === recipeId);
  if (!recipe || recipe.deleted) return recipes;
  const filled = withFood(recipe, ingredient, food);
  return filled === recipe
    ? recipes
    : recipes.map((r) => (r === recipe ? filled : r));
}
