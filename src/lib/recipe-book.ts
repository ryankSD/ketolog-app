import type {
  Batch,
  FoodMatch,
  Ingredient,
  Nutrition,
  OriginalFile,
  Plan,
  Recipe,
  RecipeBook,
  RecipeStep,
} from './recipe-types';
import { readStepLinks } from './step-links.ts';
import type { MealType } from './types';

export const EMPTY_BOOK: RecipeBook = {
  version: 2,
  updatedAt: 0,
  recipes: [],
  batches: [],
  plans: [],
  foodMatches: {},
};

// Listed here so Node can test this file without the app's types.ts
const MEALS: readonly MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== '';
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isDateKey = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const toText = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** Reads each item, leaving out those that can't be read. */
function readList<T>(value: unknown, read: (raw: Raw) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const item = isObject(raw) ? read(raw) : null;
    return item ? [item] : [];
  });
}

function readNutrition(raw: unknown): Nutrition | null {
  if (!isObject(raw)) return null;
  const {
    calories,
    fatGrams,
    proteinGrams,
    totalCarbsGrams,
    fiberGrams,
    sugarAlcoholsGrams,
  } = raw;
  if (
    !isAmount(calories) ||
    !isAmount(fatGrams) ||
    !isAmount(proteinGrams) ||
    !isAmount(totalCarbsGrams) ||
    !isAmount(fiberGrams) ||
    !isAmount(sugarAlcoholsGrams)
  ) {
    return null;
  }
  return {
    calories,
    fatGrams,
    proteinGrams,
    totalCarbsGrams,
    fiberGrams,
    sugarAlcoholsGrams,
  };
}

export function readFoodMatch(raw: unknown): FoodMatch | null {
  if (!isObject(raw) || !isText(raw.name)) return null;
  const per100g = readNutrition(raw.per100g);
  if (!per100g) return null;
  return {
    source: raw.source === 'label' ? 'label' : 'usda',
    sourceId: toText(raw.sourceId),
    name: raw.name,
    per100g,
    ...(isText(raw.brand) ? { brand: raw.brand } : {}),
    ...(isText(raw.sourceUrl) ? { sourceUrl: raw.sourceUrl } : {}),
  };
}

function readIngredient(raw: Raw): Ingredient | null {
  if (!isText(raw.id) || !isText(raw.name)) return null;
  return {
    id: raw.id,
    name: raw.name,
    section: toText(raw.section),
    line: toText(raw.line) || raw.name,
    grams: isAmount(raw.grams) ? raw.grams : null,
    food: readFoodMatch(raw.food),
    ...(isText(raw.searchTerm) ? { searchTerm: raw.searchTerm } : {}),
  };
}

function readStep(raw: Raw): RecipeStep | null {
  return isText(raw.text) ? { title: toText(raw.title), text: raw.text } : null;
}

export function readRecipe(raw: unknown): Recipe | null {
  if (!isObject(raw) || !isText(raw.id) || !isText(raw.title)) return null;
  if (!isDateKey(raw.cookedOn)) return null;
  if (!isAmount(raw.portionsMade) || raw.portionsMade === 0) return null;
  const stepLinks = readStepLinks(raw.stepLinks);
  const original = readOriginal(raw.original);
  return {
    id: raw.id,
    title: raw.title,
    portionsMade: raw.portionsMade,
    ...(isAmount(raw.totalMinutes) && raw.totalMinutes > 0 ? { totalMinutes: raw.totalMinutes } : {}),
    ingredients: readList(raw.ingredients, readIngredient),
    steps: readList(raw.steps, readStep),
    ...(stepLinks ? { stepLinks } : {}),
    cookedOn: raw.cookedOn,
    ...(isText(raw.driveFileId) ? { driveFileId: raw.driveFileId } : {}),
    ...(isText(raw.docModifiedTime)
      ? { docModifiedTime: raw.docModifiedTime }
      : {}),
    ...(isAmount(raw.made) ? { made: raw.made } : {}),
    ...(raw.starred === true ? { starred: true } : {}),
    ...(isText(raw.variationOf) ? { variationOf: raw.variationOf } : {}),
    ...(original ? { original } : {}),
    ...(raw.edited === true ? { edited: true } : {}),
    ...(raw.deleted === true ? { deleted: true } : {}),
    ...(isAmount(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function readOriginal(raw: unknown): OriginalFile | null {
  if (!isObject(raw) || !isText(raw.id) || !isText(raw.name)) return null;
  return {
    id: raw.id,
    name: raw.name,
    mimeType: toText(raw.mimeType),
    ...(isText(raw.modifiedTime) ? { modifiedTime: raw.modifiedTime } : {}),
  };
}

function readBatch(raw: Raw): Batch | null {
  const { id, recipeId, servingsLeft, madeOn } = raw;
  if (!isText(id) || !isText(recipeId) || !isAmount(servingsLeft)) return null;
  if (!isDateKey(madeOn)) return null;
  return {
    id,
    recipeId,
    servingsLeft,
    madeOn,
    ...(raw.stillHaveAsked === true ? { stillHaveAsked: true } : {}),
    ...(raw.deleted === true ? { deleted: true } : {}),
    ...(isAmount(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
}

function readPlan(raw: Raw): Plan | null {
  const { id, recipeId, servings, day, meal } = raw;
  if (!isText(id) || !isText(recipeId) || !isAmount(servings)) return null;
  if (!isDateKey(day) || !MEALS.includes(meal as MealType)) return null;
  return {
    id,
    recipeId,
    batchId: isText(raw.batchId) ? raw.batchId : null,
    servings,
    day,
    meal: meal as MealType,
    ...(raw.deleted === true ? { deleted: true } : {}),
    ...(isAmount(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
}

/**
 * The first version kept one item per serving. Each recipe's servings left
 * become one batch, and those with a day become plans from it.
 */
function readPortions(
  value: unknown,
  recipes: Recipe[]
): { batches: Batch[]; plans: Plan[] } {
  const batches: Batch[] = [];
  const plans: Plan[] = [];
  const left = readList(value, (raw) =>
    raw.status === 'left' && isText(raw.recipeId) && isAmount(raw.amount)
      ? {
          recipeId: raw.recipeId,
          amount: raw.amount,
          day: isDateKey(raw.plannedDate) ? raw.plannedDate : null,
        }
      : null
  );
  for (const recipe of recipes) {
    const mine = left.filter((p) => p.recipeId === recipe.id);
    if (mine.length === 0) continue;
    const batchId = `${recipe.id}-left`;
    batches.push({
      id: batchId,
      recipeId: recipe.id,
      servingsLeft: mine.reduce((sum, p) => sum + p.amount, 0),
      madeOn: recipe.cookedOn,
    });
    mine.forEach(({ amount, day }, i) => {
      if (day) {
        plans.push({
          id: `${batchId}-${i}`,
          recipeId: recipe.id,
          batchId,
          servings: amount,
          day,
          meal: 'DINNER',
        });
      }
    });
  }
  return { batches, plans };
}

/** Reads a saved book. Items that can't be read are left out. */
export function sanitizeRecipeBook(raw: unknown): RecipeBook {
  if (!isObject(raw)) return EMPTY_BOOK;
  const foodMatches: Record<string, FoodMatch> = {};
  if (isObject(raw.foodMatches)) {
    for (const [name, value] of Object.entries(raw.foodMatches)) {
      const match = readFoodMatch(value);
      if (match) foodMatches[name] = match;
    }
  }
  const recipes = readList(raw.recipes, readRecipe);
  const leftovers =
    raw.version === 1 || Array.isArray(raw.portions)
      ? readPortions(raw.portions, recipes)
      : {
          batches: readList(raw.batches, readBatch),
          plans: readList(raw.plans, readPlan),
        };
  return {
    version: 2,
    updatedAt: isAmount(raw.updatedAt) ? raw.updatedAt : 0,
    recipes,
    ...leftovers,
    foodMatches,
  };
}

interface Item {
  id: string;
  updatedAt?: number;
}

function mergeItems<T extends Item>(local: T[], remote: T[]): T[] {
  const byId = new Map(remote.map((item) => [item.id, item]));
  for (const item of local) {
    const other = byId.get(item.id);
    if (!other || (item.updatedAt ?? 0) > (other.updatedAt ?? 0)) {
      byId.set(item.id, item);
    }
  }
  return [...byId.values()];
}

/**
 * Combines two copies item by item, so a device that has been offline can't
 * erase what another one added. The newer copy of each item wins, and a
 * deleted item stays deleted.
 */
export function mergeBooks(
  local: RecipeBook,
  remote: RecipeBook | null
): RecipeBook {
  if (!remote) return local;
  return {
    version: 2,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    recipes: mergeItems(local.recipes, remote.recipes),
    batches: mergeItems(local.batches, remote.batches),
    plans: mergeItems(local.plans, remote.plans),
    foodMatches:
      local.updatedAt > remote.updatedAt
        ? { ...remote.foodMatches, ...local.foodMatches }
        : { ...local.foodMatches, ...remote.foodMatches },
  };
}

/** Whether a book merged from `remote` holds anything `remote` doesn't. */
export function isAhead(merged: RecipeBook, remote: RecipeBook | null): boolean {
  const base = remote ?? EMPTY_BOOK;
  return (
    merged.recipes.some((r) => !base.recipes.includes(r)) ||
    merged.batches.some((b) => !base.batches.includes(b)) ||
    merged.plans.some((p) => !base.plans.includes(p)) ||
    Object.entries(merged.foodMatches).some(
      ([name, match]) => base.foodMatches[name] !== match
    )
  );
}

/**
 * Marks the items that differ from `before` as changed at `now`, or just after
 * their last change if that was this same moment, so a sync keeps the newer one.
 */
export function stampChanges(
  before: RecipeBook,
  after: RecipeBook,
  now: number
): RecipeBook {
  const stamp = <T extends Item>(previous: T[], next: T[]): T[] =>
    next.map((item) => {
      if (previous.includes(item)) return item;
      const last = previous.find((p) => p.id === item.id)?.updatedAt ?? 0;
      return { ...item, updatedAt: Math.max(now, last + 1) };
    });
  return {
    ...after,
    updatedAt: now,
    recipes: stamp(before.recipes, after.recipes),
    batches: stamp(before.batches, after.batches),
    plans: stamp(before.plans, after.plans),
  };
}

/** The book as the app shows it, without what was deleted. */
export function liveBook(book: RecipeBook): RecipeBook {
  return {
    ...book,
    recipes: book.recipes.filter((r) => !r.deleted),
    batches: book.batches.filter((b) => !b.deleted),
    plans: book.plans.filter((p) => !p.deleted),
  };
}

/**
 * Undoes one change: each field it changed goes back to how it was `before`,
 * unless that field was changed again since, and an item it added is deleted.
 * Other changes made since, even to the same item, stay.
 */
export function revertChanges(
  current: RecipeBook,
  before: RecipeBook,
  after: RecipeBook
): RecipeBook {
  const revert = <T extends Item & { deleted?: boolean }>(
    now: T[],
    old: T[],
    changed: T[]
  ): T[] => {
    const previous = new Map(old.map((item) => [item.id, item]));
    const touched = new Map(
      changed
        .filter((item) => previous.get(item.id) !== item)
        .map((item) => [item.id, item])
    );
    return now.map((item) => {
      const done = touched.get(item.id);
      if (!done) return item;
      const was = previous.get(item.id);
      if (!was) return { ...item, deleted: true };
      const fields = new Set([...Object.keys(was), ...Object.keys(done)]);
      fields.delete('updatedAt');
      const next = { ...item } as Record<string, unknown>;
      let reverted = false;
      for (const key of fields) {
        const k = key as keyof T;
        if (done[k] === was[k] || item[k] !== done[k]) continue;
        reverted = true;
        if (was[k] === undefined) delete next[key];
        else next[key] = was[k];
      }
      return reverted ? (next as T) : item;
    });
  };
  return {
    ...current,
    recipes: revert(current.recipes, before.recipes, after.recipes),
    batches: revert(current.batches, before.batches, after.batches),
    plans: revert(current.plans, before.plans, after.plans),
  };
}
