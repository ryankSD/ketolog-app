import type { Recipe, RecipeStep } from './recipe-types';

export interface DraftIngredient {
  /** The current recipe's id for it, or empty when new */
  id: string;
  name: string;
  section: string;
  amountText: string;
  grams: number | null;
  /** How to look it up in the food database */
  searchTerm: string;
}

/** A recipe as AI writes it: no nutrition numbers. */
export interface RecipeDraft {
  title: string;
  /** Null when AI gave no usable number */
  portionsMade: number | null;
  ingredients: DraftIngredient[];
  steps: RecipeStep[];
  reply: string;
}

type Raw = Record<string, unknown>;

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

/** Reads AI's reply, keeping only the fields it is trusted with. */
export function readDraft(raw: unknown): RecipeDraft | null {
  const [data] = toObjects([raw]);
  if (!data) return null;
  const title = toText(data.title);
  const ingredients = toObjects(data.ingredients).flatMap((item) => {
    const name = toText(item.name);
    if (!name) return [];
    return [
      {
        id: toText(item.id),
        name,
        section: toText(item.section),
        amountText: toText(item.amountText),
        grams: toPositive(item.grams),
        searchTerm: toText(item.searchTerm) || name,
      },
    ];
  });
  if (!title || ingredients.length === 0) return null;
  return {
    title,
    portionsMade: toPositive(data.portionsMade),
    ingredients,
    steps: toObjects(data.steps).flatMap((step) => {
      const text = toText(step.text);
      return text ? [{ title: toText(step.title), text }] : [];
    }),
    reply: toText(data.reply),
  };
}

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
    ({ searchTerm: _searchTerm, ...item }) => {
      const id = before.has(item.id) && !used.has(item.id) ? item.id : makeId();
      used.add(id);
      const previous = before.get(id);
      const isSameFood =
        previous?.name.toLowerCase() === item.name.toLowerCase();
      return { ...item, id, food: isSameFood ? previous!.food : null };
    }
  );
  return {
    ...current,
    id: current?.id ?? makeId(),
    title: draft.title,
    portionsMade: draft.portionsMade ?? current?.portionsMade ?? 1,
    ingredients,
    steps: draft.steps,
    cookedOn: current?.cookedOn ?? today,
  };
}
