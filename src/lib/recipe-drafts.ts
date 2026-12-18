import { readRecipe } from './recipe-book.ts';
import type { RecipeOption } from './recipe-draft';
import type { OriginalFile, Recipe } from './recipe-types';

export interface ChatMessage {
  id: string;
  from: 'you' | 'app';
  text: string;
  /** Changes to pick from, until the recipe next changes */
  options?: RecipeOption[];
  /** Says what was just done to the recipe, so Undo belongs with it */
  isChange?: boolean;
  /** A food preference the cook mentioned, to offer to remember */
  preference?: string;
}

/** A recipe being written or changed, kept on the phone until it is saved. */
export interface Draft {
  id: string;
  recipe: Recipe | null;
  messages: ChatMessage[];
  /** The saved recipe this started from, or null for a new one */
  baseId: string | null;
  /** The Drive file a new recipe is being brought in from */
  original?: OriginalFile;
}

/** What saving would change; ids, dates and counts aren't the recipe. */
const content = (r: Recipe) =>
  JSON.stringify([r.title, r.portionsMade, r.totalMinutes, r.ingredients, r.steps]);

/** Whether leaving now would lose something. */
export function isUnsaved(draft: Draft, recipes: Recipe[]): boolean {
  if (!draft.recipe) return false;
  const base = recipes.find((r) => r.id === draft.baseId && !r.deleted);
  return !base || content(base) !== content(draft.recipe);
}

function readMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];
  return (value as Array<Partial<ChatMessage> | null>).flatMap(
    (m): ChatMessage[] =>
      typeof m?.text === 'string' && typeof m.id === 'string'
        ? // Options are dropped: the foods found for them aren't kept
          [{ id: m.id, from: m.from === 'you' ? 'you' : 'app', text: m.text }]
        : []
  );
}

function readDraft(raw: unknown): Draft | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, recipe, messages, baseId, original } = raw as Record<
    string,
    unknown
  >;
  if (typeof id !== 'string' || !id) return null;
  const file = original as Partial<OriginalFile> | undefined;
  return {
    id,
    recipe: readRecipe(recipe),
    messages: readMessages(messages),
    baseId: typeof baseId === 'string' ? baseId : null,
    ...(typeof file?.id === 'string' && typeof file.name === 'string'
      ? {
          original: {
            id: file.id,
            name: file.name,
            mimeType: String(file.mimeType ?? ''),
          },
        }
      : {}),
  };
}

/** Reads the stored list, and the one draft kept by the first version. */
export function readDrafts(raw: unknown, legacy: unknown): Draft[] {
  const drafts = Array.isArray(raw)
    ? raw.flatMap((d) => {
        const draft = readDraft(d);
        return draft ? [draft] : [];
      })
    : [];
  if (typeof legacy === 'object' && legacy !== null) {
    const { recipe, messages } = legacy as Record<string, unknown>;
    const old = readDraft({ id: 'legacy', recipe, messages, baseId: null });
    if (old && (old.recipe || old.messages.length > 0)) drafts.push(old);
  }
  return drafts;
}
