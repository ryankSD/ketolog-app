import type { FoodMatch, Ingredient, Recipe, RecipeStep } from './recipe-types';

export interface DraftIngredient {
  /** The current recipe's id for it, or empty when new */
  id: string;
  name: string;
  section: string;
  line: string;
  grams: number | null;
  /** How to look it up in the food database */
  searchTerm: string;
}

/** A recipe as AI writes it: no nutrition numbers. */
export interface RecipeDraft {
  title: string;
  /** Null when AI gave no usable number */
  servings: number | null;
  /** Null when not given */
  totalMinutes: number | null;
  ingredients: DraftIngredient[];
  steps: RecipeStep[];
}

/** A change AI suggests, for the owner to pick or ignore. */
export interface RecipeOption {
  label: string;
  changes: Array<DraftIngredient & { remove: boolean }>;
  /** The steps with this change, or empty when they stay as they are */
  steps: RecipeStep[];
}

export interface ChatReply {
  reply: string;
  /** Null when the recipe stays as it is */
  recipe: RecipeDraft | null;
  options: RecipeOption[];
  /** A lasting food preference the cook just stated, or empty */
  rememberPreference: string;
}

type Raw = Record<string, unknown>;

const DEFAULT_SERVINGS = 2;
const MAX_OPTIONS = 4;

const toText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';
const toPositive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;
const toObjects = (value: unknown): Raw[] =>
  Array.isArray(value)
    ? value.filter((v): v is Raw => typeof v === 'object' && v !== null)
    : [];

function readIngredient(item: Raw): DraftIngredient {
  const name = toText(item.name);
  return {
    id: toText(item.id),
    name,
    section: toText(item.section),
    line: toText(item.line) || name,
    grams: toPositive(item.grams),
    searchTerm: toText(item.searchTerm) || name,
  };
}

function readSteps(value: unknown): RecipeStep[] {
  return toObjects(value).flatMap((step) => {
    const text = toText(step.text);
    return text ? [{ title: toText(step.title), text }] : [];
  });
}

function readRecipeDraft(value: unknown): RecipeDraft | null {
  const [data] = toObjects([value]);
  if (!data) return null;
  const title = toText(data.title);
  const ingredients = toObjects(data.ingredients)
    .map(readIngredient)
    .filter((i) => i.name);
  if (!title || ingredients.length === 0) return null;
  return {
    title,
    servings: toPositive(data.servings),
    totalMinutes: toPositive(data.totalMinutes),
    ingredients,
    steps: readSteps(data.steps),
  };
}

function readOption(item: Raw): RecipeOption[] {
  const label = toText(item.label);
  const changes = toObjects(item.changes)
    .map((change) => ({
      ...readIngredient(change),
      remove: change.remove === true,
    }))
    .filter((change) => (change.remove ? change.id : change.name));
  if (!label || changes.length === 0) return [];
  return [{ label, changes, steps: readSteps(item.steps) }];
}

/**
 * Reads AI's reply, keeping only the fields it is trusted with. The recipe is
 * dropped unless AI says it was asked to change it. Null if it is unusable.
 */
export function readChatReply(raw: unknown): ChatReply | null {
  const [data] = toObjects([raw]);
  if (!data) return null;
  const reply = toText(data.reply);
  const isChange = data.changesRecipe === true;
  const recipe = isChange ? readRecipeDraft(data.recipe) : null;
  if (isChange ? !recipe : !reply) return null;
  return {
    reply,
    recipe,
    options: isChange
      ? []
      : toObjects(data.options).flatMap(readOption).slice(0, MAX_OPTIONS),
    rememberPreference: toText(data.rememberPreference).trim(),
  };
}

const isSameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Turns a draft into the next version of the recipe. Ingredients that are
 * still the same food keep the nutrition data found for them.
 */
export function applyDraft(
  current: Recipe | null,
  draft: RecipeDraft,
  today: string,
  makeId: () => string
): Recipe {
  const before = new Map(current?.ingredients.map((i) => [i.id, i]));
  const used = new Set<string>();
  const ingredients = draft.ingredients.map(
    ({ searchTerm: _searchTerm, ...item }): Ingredient => {
      const id = before.has(item.id) && !used.has(item.id) ? item.id : makeId();
      used.add(id);
      const previous = before.get(id);
      const food =
        previous && isSameName(previous.name, item.name) ? previous.food : null;
      return { ...item, id, food };
    }
  );
  const totalMinutes = draft.totalMinutes ?? current?.totalMinutes;
  return {
    ...current,
    id: current?.id ?? makeId(),
    title: draft.title,
    portionsMade: draft.servings ?? current?.portionsMade ?? DEFAULT_SERVINGS,
    ...(totalMinutes ? { totalMinutes: Math.round(totalMinutes) } : {}),
    ingredients,
    steps: draft.steps,
    cookedOn: current?.cookedOn ?? today,
  };
}

/** The recipe as it would be with a suggested change. */
export function applyOption(
  current: Recipe,
  option: RecipeOption,
  findFood: (name: string) => FoodMatch | null,
  makeId: () => string
): Recipe {
  let ingredients = current.ingredients;
  for (const { remove, searchTerm: _searchTerm, ...change } of option.changes) {
    const previous = ingredients.find((i) => i.id === change.id);
    if (remove) {
      ingredients = ingredients.filter((i) => i.id !== change.id);
    } else if (previous) {
      const food = isSameName(previous.name, change.name)
        ? previous.food
        : findFood(change.name);
      ingredients = ingredients.map((i) =>
        i.id === change.id ? { ...change, food } : i
      );
    } else {
      ingredients = [
        ...ingredients,
        { ...change, id: makeId(), food: findFood(change.name) },
      ];
    }
  }
  return {
    ...current,
    ingredients,
    steps: option.steps.length > 0 ? option.steps : current.steps,
  };
}
