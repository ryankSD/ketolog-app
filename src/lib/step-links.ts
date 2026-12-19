import type { Recipe, StepLinks, StepUse } from './recipe-types';

type Raw = Record<string, unknown>;
type Linkable = Pick<Recipe, 'ingredients' | 'steps'>;

const toObjects = (value: unknown): Raw[] =>
  Array.isArray(value)
    ? value.filter((v): v is Raw => typeof v === 'object' && v !== null)
    : [];
const toText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

const makeUse = (ingredientId: string, amount: string): StepUse => ({
  ingredientId,
  ...(amount ? { amount } : {}),
});

/**
 * Changes when the steps do, or when an ingredient is added, removed or
 * swapped. An ingredient's amount doesn't change which step uses it.
 */
export function getLinkKey({ ingredients, steps }: Linkable): string {
  const text = JSON.stringify([
    ingredients.map((i) => [i.id, i.name]),
    steps.map((s) => [s.title, s.text]),
  ]);
  // FNV-1a: short enough to save with every recipe
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return `${(hash >>> 0).toString(36)}-${text.length.toString(36)}`;
}

/** Whether the steps' ingredients still have to be worked out. */
export function needsLinks(recipe: Recipe): boolean {
  if (recipe.steps.length === 0 || recipe.ingredients.length === 0) return false;
  return recipe.stepLinks?.key !== getLinkKey(recipe);
}

/**
 * Reads Gemini's answer, which numbers steps and ingredients from 1. Anything
 * the recipe doesn't have is ignored. Null if nothing is left.
 */
export function readStepUses(raw: unknown, recipe: Linkable): StepUse[][] | null {
  const [data] = toObjects([raw]);
  const uses: StepUse[][] = recipe.steps.map(() => []);
  for (const { step, uses: items } of toObjects(data?.steps)) {
    const list = uses[Number(step) - 1];
    if (!list) continue;
    for (const { ingredient, amount } of toObjects(items)) {
      const id = recipe.ingredients[Number(ingredient) - 1]?.id;
      if (id && !list.some((u) => u.ingredientId === id)) {
        list.push(makeUse(id, toText(amount)));
      }
    }
  }
  return uses.some((list) => list.length > 0) ? uses : null;
}

/** Reads the links saved with a recipe. */
export function readStepLinks(raw: unknown): StepLinks | null {
  const [data] = toObjects([raw]);
  const key = toText(data?.key);
  if (!key || !Array.isArray(data?.uses)) return null;
  return {
    key,
    uses: data.uses.map((list) =>
      toObjects(list).flatMap(({ ingredientId, amount }) => {
        const id = toText(ingredientId);
        return id ? [makeUse(id, toText(amount))] : [];
      })
    ),
  };
}
