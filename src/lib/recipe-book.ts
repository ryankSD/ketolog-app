import type {
  FoodMatch,
  Ingredient,
  Nutrition,
  Portion,
  Recipe,
  RecipeBook,
  RecipeStep,
} from './recipe-types';

export const EMPTY_BOOK: RecipeBook = {
  version: 1,
  updatedAt: 0,
  recipes: [],
  portions: [],
  foodMatches: {},
};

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
  };
}

function readStep(raw: Raw): RecipeStep | null {
  return isText(raw.text) ? { title: toText(raw.title), text: raw.text } : null;
}

export function readRecipe(raw: unknown): Recipe | null {
  if (!isObject(raw) || !isText(raw.id) || !isText(raw.title)) return null;
  if (!isDateKey(raw.cookedOn)) return null;
  if (!isAmount(raw.portionsMade) || raw.portionsMade === 0) return null;
  return {
    id: raw.id,
    title: raw.title,
    portionsMade: raw.portionsMade,
    ingredients: readList(raw.ingredients, readIngredient),
    steps: readList(raw.steps, readStep),
    cookedOn: raw.cookedOn,
    ...(isText(raw.driveFileId) ? { driveFileId: raw.driveFileId } : {}),
    ...(isAmount(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
}

function readPortion(raw: Raw): Portion | null {
  const { id, recipeId, amount, status } = raw;
  if (!isText(id) || !isText(recipeId) || !isAmount(amount)) return null;
  if (status !== 'left' && status !== 'eaten' && status !== 'tossed') {
    return null;
  }
  return {
    id,
    recipeId,
    amount,
    plannedDate: isDateKey(raw.plannedDate) ? raw.plannedDate : null,
    status,
    ...(isText(raw.logEntryName) ? { logEntryName: raw.logEntryName } : {}),
    ...(isDateKey(raw.snoozedOn) ? { snoozedOn: raw.snoozedOn } : {}),
    ...(raw.stillHaveAsked === true ? { stillHaveAsked: true } : {}),
    ...(isAmount(raw.updatedAt) ? { updatedAt: raw.updatedAt } : {}),
  };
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
  return {
    version: 1,
    updatedAt: isAmount(raw.updatedAt) ? raw.updatedAt : 0,
    recipes: readList(raw.recipes, readRecipe),
    portions: readList(raw.portions, readPortion),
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
 * erase what another one added. The newer copy of each item wins.
 */
export function mergeBooks(
  local: RecipeBook,
  remote: RecipeBook | null
): RecipeBook {
  if (!remote) return local;
  return {
    version: 1,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    recipes: mergeItems(local.recipes, remote.recipes),
    portions: mergeItems(local.portions, remote.portions),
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
    merged.portions.some((p) => !base.portions.includes(p)) ||
    Object.entries(merged.foodMatches).some(
      ([name, match]) => base.foodMatches[name] !== match
    )
  );
}

/** Marks the items that differ from `before` as changed at `now`. */
export function stampChanges(
  before: RecipeBook,
  after: RecipeBook,
  now: number
): RecipeBook {
  const stamp = <T extends Item>(previous: T[], next: T[]): T[] =>
    next.map((item) =>
      previous.includes(item) ? item : { ...item, updatedAt: now }
    );
  return {
    ...after,
    updatedAt: now,
    recipes: stamp(before.recipes, after.recipes),
    portions: stamp(before.portions, after.portions),
  };
}
