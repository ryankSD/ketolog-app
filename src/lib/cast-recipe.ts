import { formatForScale, groupBySection } from './ingredient-line.ts';
import { formatMinutes } from './leftovers.ts';
import type { Recipe } from './recipe-types';
import { getLinkKey } from './step-links.ts';

/** KetoLog's application in the Google Cast console */
export const CAST_APP_ID = '9FC6EA80';
export const CAST_NAMESPACE = 'urn:x-cast:dev.headspin.ketolog';

/** Without a tap for this long, the display closes the recipe */
export const IDLE_MS = 2 * 60 * 60 * 1000;
/** Taps this soon after the screen changes are left over from the last one */
export const SETTLE_MS = 500;

/** A recipe as the kitchen display shows it, ready to read */
export interface CastRecipe {
  id: string;
  title: string;
  /** "Serves 2 · 35 min" */
  facts: string;
  sections: Array<{ section: string; items: Array<{ id: string; text: string }> }>;
  steps: Array<{ title: string; text: string; uses: string[] }>;
}

/** Where the display is. Page 0 is the ingredients, then one page a step. */
export interface Place {
  recipeId: string;
  page: number;
  /** Ids of the ingredients that are ready */
  checked: string[];
  /** When it was last touched */
  at: number;
}

export type ToDisplay =
  /** Shows a recipe. Unless `fresh`, one already being cooked keeps its place */
  | { type: 'show'; recipe: CastRecipe; fresh: boolean }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'stop' }
  | { type: 'status' };

/** The display's answer to every message */
export interface DisplayStatus {
  type: 'status';
  /** Null while it waits for a recipe */
  recipeId: string | null;
  page: number;
  steps: number;
}

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;
const toObjects = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter(isObject) : [];

/** The sender gets JSON as text, and the receiver gets it already read. */
function parse(raw: unknown): unknown {
  if (!isText(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function toCastRecipe(recipe: Recipe): CastRecipe {
  const links =
    recipe.stepLinks?.key === getLinkKey(recipe) ? recipe.stepLinks.uses : [];
  const lines = new Map(recipe.ingredients.map((i) => [i.id, i.line]));
  return {
    id: recipe.id,
    title: recipe.title,
    facts: [
      `Serves ${recipe.portionsMade}`,
      ...(recipe.totalMinutes ? [formatMinutes(recipe.totalMinutes)] : []),
    ].join(' · '),
    sections: groupBySection(recipe.ingredients).map(({ section, items }) => ({
      section,
      items: items.map((i) => ({ id: i.id, text: formatForScale(i.line, i.grams) })),
    })),
    steps: recipe.steps.map(({ title, text }, i) => ({
      title,
      text,
      uses: (links[i] ?? []).flatMap(({ ingredientId, amount }) => {
        const line = lines.get(ingredientId);
        return line ? [amount ?? line] : [];
      }),
    })),
  };
}

export function readCastRecipe(raw: unknown): CastRecipe | null {
  if (!isObject(raw) || !isText(raw.id) || !raw.id || !isText(raw.title)) return null;
  if (!Array.isArray(raw.sections) || !Array.isArray(raw.steps)) return null;
  return {
    id: raw.id,
    title: raw.title,
    facts: isText(raw.facts) ? raw.facts : '',
    sections: toObjects(raw.sections).map(({ section, items }) => ({
      section: isText(section) ? section : '',
      items: toObjects(items).flatMap(({ id, text }) =>
        isText(id) && isText(text) ? [{ id, text }] : []
      ),
    })),
    steps: toObjects(raw.steps).map(({ title, text, uses }) => ({
      title: isText(title) ? title : '',
      text: isText(text) ? text : '',
      uses: Array.isArray(uses) ? uses.filter(isText) : [],
    })),
  };
}

export function readToDisplay(raw: unknown): ToDisplay | null {
  const data = parse(raw);
  if (!isObject(data)) return null;
  switch (data.type) {
    case 'show': {
      const recipe = readCastRecipe(data.recipe);
      return recipe && { type: 'show', recipe, fresh: data.fresh === true };
    }
    case 'next':
    case 'back':
    case 'stop':
    case 'status':
      return { type: data.type };
    default:
      return null;
  }
}

export function readStatus(raw: unknown): DisplayStatus | null {
  const data = parse(raw);
  if (!isObject(data) || data.type !== 'status') return null;
  const { recipeId, page, steps } = data;
  if (!(recipeId === null || isText(recipeId)) || !isCount(page) || !isCount(steps)) {
    return null;
  }
  return { type: 'status', recipeId, page, steps };
}

export const describePlace = (page: number, steps: number): string =>
  page === 0 ? 'Ingredients' : `Step ${page} of ${steps}`;

/** Where to show a recipe from: where it was left, if it still fits. */
export function openPlace(
  saved: Place | null,
  recipe: CastRecipe,
  now: number,
  fresh: boolean
): Place {
  if (fresh || saved?.recipeId !== recipe.id || now - saved.at >= IDLE_MS) {
    return { recipeId: recipe.id, page: 0, checked: [], at: now };
  }
  const ids = new Set(recipe.sections.flatMap((s) => s.items.map((i) => i.id)));
  return {
    recipeId: recipe.id,
    page: Math.min(saved.page, recipe.steps.length),
    checked: saved.checked.filter((id) => ids.has(id)),
    at: now,
  };
}

export function movePlace(
  place: Place,
  by: 1 | -1,
  recipe: CastRecipe,
  now: number
): Place {
  const page = Math.min(Math.max(place.page + by, 0), recipe.steps.length);
  return { ...place, page, at: now };
}

export function toggleChecked(place: Place, id: string, now: number): Place {
  const checked = place.checked.includes(id)
    ? place.checked.filter((c) => c !== id)
    : [...place.checked, id];
  return { ...place, checked, at: now };
}

/** Reads the place the display stored, so a restart doesn't lose it. */
export function readPlace(raw: string | null): Place | null {
  const data = parse(raw);
  if (!isObject(data) || !isText(data.recipeId) || !isCount(data.page)) return null;
  if (!Array.isArray(data.checked) || !isCount(data.at)) return null;
  return {
    recipeId: data.recipeId,
    page: data.page,
    checked: data.checked.filter(isText),
    at: data.at,
  };
}
