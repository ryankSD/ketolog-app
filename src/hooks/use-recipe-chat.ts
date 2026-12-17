import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import { toLocalDateKey } from '@/lib/client-utils';
import { pickFood } from '@/lib/food-search';
import {
  applyDraft,
  applyOption,
  type RecipeOption,
} from '@/lib/recipe-draft';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import {
  isUnsaved,
  readDrafts,
  type ChatMessage,
  type Draft,
} from '@/lib/recipe-drafts';
import type {
  FoodMatch,
  Ingredient,
  OriginalFile,
  Recipe,
} from '@/lib/recipe-types';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';
import type { RecipeBookStore } from './use-recipe-book';

const STORAGE_KEY = 'ketolog_recipe_drafts_v2';
/** The one draft the first version kept */
const LEGACY_KEY = 'ketolog_recipe_draft_v1';

export type { ChatMessage, Draft };

const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function readJson(key: string): unknown {
  try {
    return JSON.parse(readStorage(key) ?? 'null');
  } catch {
    return null;
  }
}

function loadDrafts(): Draft[] {
  const drafts = readDrafts(readJson(STORAGE_KEY), readJson(LEGACY_KEY));
  removeStorage(LEGACY_KEY);
  return drafts;
}

/** Once the recipe changes, older suggestions and Undo no longer fit it. */
const settle = (messages: ChatMessage[]): ChatMessage[] =>
  messages.map(({ id, from, text }) => ({ id, from, text }));

/**
 * The recipe being created and the conversation about it. Kept on the device,
 * so leaving the app loses neither.
 */
export function useRecipeChat(
  { book, update }: Pick<RecipeBookStore, 'book' | 'update'>,
  /** Sent with every message, never shared */
  foodPreferences: string[]
) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  /** Earlier versions of the open recipe, for Undo */
  const [previous, setPrevious] = useState<Array<Recipe | null>>([]);
  /** Drafts waiting for an answer. Each draft asks one thing at a time. */
  const [sendingIds, setSendingIds] = useState<ReadonlySet<string>>(new Set());
  const sendingRef = useRef<ReadonlySet<string>>(new Set());
  const setSending = useCallback((id: string, on: boolean) => {
    const next = new Set(sendingRef.current);
    if (on) next.add(id);
    else next.delete(id);
    sendingRef.current = next;
    setSendingIds(next);
  }, []);
  /** Changing a recipe while an answer about it is on its way would be lost */
  const busy = useCallback(
    (id: string) => {
      if (!sendingRef.current.has(id)) return false;
      setError('Wait for the answer, then change it.');
      return true;
    },
    []
  );
  const [error, setError] = useState<string | null>(null);
  /** Names of foods whose nutrition is being looked up */
  const [lookingUp, setLookingUp] = useState<ReadonlySet<string>>(new Set());
  /** Names of foods no label was found for, until a photo or a skip */
  const [unlabeled, setUnlabeled] = useState<ReadonlySet<string>>(new Set());
  /** Foods found for suggested changes, by lowercased name */
  const [optionFoods, setOptionFoods] = useState<Record<string, FoodMatch>>({});

  const current = drafts.find((d) => d.id === openId) ?? null;
  const recipe = current?.recipe ?? null;
  const messages = current?.messages ?? [];

  const draftsRef = useRef<Draft[]>([]);
  const openRef = useRef<string | null>(null);
  const preferencesRef = useRef(foodPreferences);
  preferencesRef.current = foodPreferences;
  const recipesRef = useRef(book.recipes);
  recipesRef.current = book.recipes;

  const store = useCallback((next: Draft[]) => {
    draftsRef.current = next;
    setDrafts(next);
    if (next.length > 0) writeStorage(STORAGE_KEY, JSON.stringify(next));
    else removeStorage(STORAGE_KEY);
  }, []);

  /** Changes one draft. Answers still on their way find theirs by id. */
  const commitTo = useCallback(
    (id: string, patch: Partial<Draft>) => {
      if (!draftsRef.current.some((d) => d.id === id)) return;
      store(
        draftsRef.current.map((d) => (d.id === id ? { ...d, ...patch } : d))
      );
    },
    [store]
  );

  const draftOf = (id: string | null) =>
    draftsRef.current.find((d) => d.id === id) ?? null;

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    store(loadDrafts());
  }, [store]);

  const open = useCallback((id: string | null) => {
    openRef.current = id;
    setOpenId(id);
    setPrevious([]);
    setOptionFoods({});
    setUnlabeled(new Set());
    setError(null);
  }, []);

  const say = useCallback(
    (id: string, message: Omit<ChatMessage, 'id'>): string => {
      const messageId = makeId();
      const draft = draftOf(id);
      if (draft) {
        commitTo(id, {
          messages: [...draft.messages, { ...message, id: messageId }],
        });
      }
      return messageId;
    },
    [commitTo]
  );

  /** Replaces the recipe as a step Undo can go back from. */
  const change = useCallback(
    (id: string, next: Recipe, text: string) => {
      const draft = draftOf(id);
      if (!draft) return;
      const before = draft.recipe;
      if (openRef.current === id) setPrevious((steps) => [...steps, before]);
      commitTo(id, {
        recipe: next,
        messages: [
          ...settle(draft.messages),
          // There is nothing to go back to before the first version
          { id: makeId(), from: 'app', text, isChange: before !== null },
        ],
      });
    },
    [commitTo]
  );

  /** USDA first, packaged foods included, then a web search for the label. */
  const findFood = useCallback(
    async (name: string, searchTerm: string): Promise<FoodMatch | null> => {
      const remembered = book.foodMatches[name.toLowerCase()];
      if (remembered) return remembered;

      setLookingUp((names) => new Set(names).add(name));
      try {
        const found = await api.searchFoods(searchTerm);
        const match = found.ok ? pickFood(searchTerm, found.data) : null;
        if (match) return match;
        // Fresh food that USDA couldn't be asked about has no label to find,
        // so say what went wrong instead
        if (!found.ok) {
          setError(
            api.describeFailure(
              found,
              'Couldn’t look up nutrition',
              'Couldn’t look up nutrition. Check your connection.'
            )
          );
          return null;
        }
        const label = await api.findLabel(name);
        if (label.ok && label.data) return label.data;
        setUnlabeled((names) => new Set(names).add(name));
        return null;
      } finally {
        setLookingUp((names) => {
          const next = new Set(names);
          next.delete(name);
          return next;
        });
      }
    },
    [book.foodMatches]
  );

  /** Fills in one ingredient's data. Undo doesn't step back through this. */
  const fillIn = useCallback(
    async (draftId: string, { id, name }: Ingredient, searchTerm: string) => {
      const food = await findFood(name, searchTerm);
      const current = draftOf(draftId)?.recipe;
      const asked = current?.ingredients.find((i) => i.id === id);
      if (!food || !current || !asked) return;
      // Changed, or chosen by hand, while this was looking
      if (asked.food || asked.name !== name) return;
      commitTo(draftId, {
        recipe: {
          ...current,
          ingredients: current.ingredients.map((i) =>
            i.id === id ? { ...i, food } : i
          ),
        },
      });
      const { brand } = food;
      if (brand && !name.toLowerCase().includes(brand.toLowerCase())) {
        const note = `I used the ${brand} label for the ${name}. Different brand? Tell me which.`;
        const now = draftOf(draftId)?.messages ?? [];
        const changed = now.findLast((m) => m.isChange !== undefined);
        // Joins the change it belongs to, so Undo stays beside it
        if (changed) {
          commitTo(draftId, {
            messages: now.map((m) =>
              m === changed ? { ...m, text: `${m.text} ${note}` } : m
            ),
          });
        } else {
          say(draftId, { from: 'app', text: note });
        }
      }
    },
    [commitTo, findFood, say]
  );

  /** Looks up new foods in suggestions, so each can show its net carbs. */
  const lookUpOptions = useCallback(
    (options: RecipeOption[]) => {
      const known = new Set(
        draftOf(openRef.current)?.recipe?.ingredients.map((i) =>
          i.name.toLowerCase()
        )
      );
      for (const item of options.flatMap((o) => o.changes)) {
        const key = item.name.toLowerCase();
        if (item.remove || known.has(key)) continue;
        known.add(key);
        void findFood(item.name, item.searchTerm).then((food) => {
          if (food) setOptionFoods((foods) => ({ ...foods, [key]: food }));
        });
      }
    },
    [findFood]
  );

  /**
   * Says something about the open recipe. Resolves true if it was answered.
   * A `file` is read into a new recipe, as it is written.
   */
  const send = useCallback(
    async (text: string, file?: OriginalFile): Promise<boolean> => {
      const message = text.trim();
      const id = openRef.current;
      const draft = draftOf(id);
      if (!message || !id || !draft || sendingRef.current.has(id)) return false;
      setSending(id, true);
      setError(null);

      const history = draft.messages.map((m) => ({ from: m.from, text: m.text }));
      const sentId = say(id, { from: 'you', text: message });
      const result = await api.sendRecipeMessage({
        message,
        history,
        current: draft.recipe,
        preferences: preferencesRef.current,
        ...(file ? { file } : {}),
      });
      setSending(id, false);
      const now = draftOf(id);
      if (!now) return false;

      if (!result.ok) {
        // Taken back out, since the text stays in the box to send again
        commitTo(id, { messages: now.messages.filter((m) => m.id !== sentId) });
        if (openRef.current === id) {
          setError(
            api.describeFailure(
              result,
              'Couldn’t get an answer',
              'Couldn’t reach KetoLog. Check your connection and try again.'
            )
          );
        }
        return false;
      }

      const { reply, recipe: answer, options, rememberPreference } = result.data;
      const preference =
        rememberPreference &&
        !preferencesRef.current.some(
          (p) => p.toLowerCase() === rememberPreference.toLowerCase()
        )
          ? { preference: rememberPreference }
          : {};
      if (!answer) {
        say(id, { from: 'app', text: reply, options, ...preference });
        lookUpOptions(options);
        return true;
      }
      const next = applyDraft(
        now.recipe,
        answer,
        toLocalDateKey(new Date()),
        makeId
      );
      change(id, next, reply || 'Updated the recipe.');
      if (preference.preference) say(id, { from: 'app', text: '', ...preference });
      next.ingredients.forEach((ingredient, i) => {
        if (!ingredient.food) {
          void fillIn(id, ingredient, answer.ingredients[i].searchTerm);
        }
      });
      return true;
    },
    [change, commitTo, fillIn, lookUpOptions, say, setSending]
  );

  const findOptionFood = useCallback(
    (name: string) =>
      optionFoods[name.toLowerCase()] ??
      book.foodMatches[name.toLowerCase()] ??
      null,
    [book.foodMatches, optionFoods]
  );

  const pickOption = useCallback(
    (option: RecipeOption) => {
      const id = openRef.current;
      const current = draftOf(id)?.recipe;
      // A change on its way back from Gemini would overwrite this one
      if (!id || !current || busy(id)) return;
      const next = applyOption(current, option, findOptionFood, makeId);
      change(id, next, `Done: ${option.label}.`);
      for (const ingredient of next.ingredients) {
        const asked = option.changes.find((c) => c.name === ingredient.name);
        if (!ingredient.food && asked) {
          void fillIn(id, ingredient, asked.searchTerm);
        }
      }
    },
    [busy, change, fillIn, findOptionFood]
  );

  /**
   * Net carbs per serving with a suggested change. Null while its foods are
   * looked up, or if they have no data.
   */
  const previewOption = useCallback(
    (option: RecipeOption): number | null => {
      if (!recipe) return null;
      const before = new Set(getRecipeTotals(recipe).missing);
      const { perPortion, missing } = getRecipeTotals(
        applyOption(recipe, option, findOptionFood, () => 'preview')
      );
      // What is already missing is missing from the total at the top as well
      return missing.every((name) => before.has(name))
        ? getNetCarbs(perPortion)
        : null;
    },
    [findOptionFood, recipe]
  );

  /** Changes an ingredient by hand. A food chosen is remembered for next time. */
  const editIngredient = useCallback(
    (id: string, values: Pick<Ingredient, 'line' | 'grams' | 'food'>) => {
      const draftId = openRef.current;
      const current = draftOf(draftId)?.recipe;
      const before = current?.ingredients.find((i) => i.id === id);
      if (!draftId || !current || !before || busy(draftId)) return;
      change(
        draftId,
        {
          ...current,
          ingredients: current.ingredients.map((i) =>
            i.id === id ? { ...i, ...values } : i
          ),
        },
        `Updated the ${before.name}.`
      );
      const { food } = values;
      if (food && food !== before.food) {
        update((b) => ({
          ...b,
          foodMatches: { ...b.foodMatches, [before.name.toLowerCase()]: food },
        }));
      }
    },
    [busy, change, update]
  );

  /** Stops asking for a photo of this food's label. */
  const skipLabel = useCallback(
    (name: string) =>
      setUnlabeled((names) => {
        const next = new Set(names);
        next.delete(name);
        return next;
      }),
    []
  );

  const removeIngredient = useCallback(
    (id: string) => {
      const draftId = openRef.current;
      const current = draftOf(draftId)?.recipe;
      const removed = current?.ingredients.find((i) => i.id === id);
      if (!draftId || !current || !removed || busy(draftId)) return;
      change(
        draftId,
        {
          ...current,
          ingredients: current.ingredients.filter((i) => i.id !== id),
        },
        `Removed the ${removed.name}.`
      );
    },
    [busy, change]
  );

  const undo = useCallback(() => {
    const id = openRef.current;
    const draft = draftOf(id);
    const before = previous[previous.length - 1];
    if (!id || !draft || !before || busy(id)) return;
    // Foods found since that version still belong to its ingredients
    const found = new Map(
      draft.recipe?.ingredients.map((i) => [`${i.id} ${i.name}`, i.food])
    );
    commitTo(id, {
      recipe: {
        ...before,
        ingredients: before.ingredients.map((i) => ({
          ...i,
          food: i.food ?? found.get(`${i.id} ${i.name}`) ?? null,
        })),
      },
      messages: [
        ...settle(draft.messages),
        { id: makeId(), from: 'app', text: 'Undone.' },
      ],
    });
    setPrevious(previous.slice(0, -1));
  }, [busy, commitTo, previous]);

  /** Opens a new recipe, brought in from `original` if given. */
  const startNew = useCallback(
    (original?: OriginalFile) => {
      const draft: Draft = {
        id: makeId(),
        recipe: null,
        messages: [],
        baseId: null,
        ...(original ? { original } : {}),
      };
      store([draft, ...draftsRef.current]);
      open(draft.id);
      return draft.id;
    },
    [open, store]
  );

  /** Opens a saved recipe, or the changes to it that weren't saved. */
  const openSaved = useCallback(
    (recipe: Recipe) => {
      const waiting = draftsRef.current.find((d) => d.baseId === recipe.id);
      if (waiting) return open(waiting.id);
      const draft: Draft = { id: makeId(), recipe, messages: [], baseId: recipe.id };
      store([draft, ...draftsRef.current]);
      open(draft.id);
    },
    [open, store]
  );

  /**
   * Leaves the open recipe. It stays on the phone only if it has changes, or
   * an answer is on its way, which then arrives under "Not saved yet".
   */
  const close = useCallback(() => {
    const draft = draftOf(openRef.current);
    if (
      draft &&
      !sendingRef.current.has(draft.id) &&
      !isUnsaved(draft, recipesRef.current)
    ) {
      store(draftsRef.current.filter((d) => d !== draft));
    }
    open(null);
  }, [open, store]);

  const discard = useCallback(
    (id: string) => {
      store(draftsRef.current.filter((d) => d.id !== id));
      if (openRef.current === id) open(null);
    },
    [open, store]
  );

  /** Puts a discarded draft back, for Undo. */
  const restore = useCallback(
    (draft: Draft) => store([draft, ...draftsRef.current.filter((d) => d.id !== draft.id)]),
    [store]
  );

  /** After saving: the draft now starts from the saved recipe. */
  const markSaved = useCallback(
    (id: string, saved: Recipe) => {
      commitTo(id, { recipe: saved, baseId: saved.id, original: undefined });
      setPrevious([]);
    },
    [commitTo]
  );

  /** Undo changes: back to the saved recipe. */
  const revert = useCallback(() => {
    const draft = draftOf(openRef.current);
    const base = recipesRef.current.find((r) => r.id === draft?.baseId);
    if (!draft || !base || busy(draft.id)) return;
    commitTo(draft.id, {
      recipe: base,
      messages: [
        ...settle(draft.messages),
        { id: makeId(), from: 'app', text: 'Changes undone.' },
      ],
    });
    setPrevious([]);
  }, [busy, commitTo]);

  /** Forgets one offer to remember a preference. */
  const dismissPreference = useCallback(
    (messageId: string) => {
      const draft = draftOf(openRef.current);
      if (!draft) return;
      commitTo(draft.id, {
        messages: draft.messages.flatMap((m) =>
          m.id !== messageId
            ? [m]
            : m.text
              ? [{ id: m.id, from: m.from, text: m.text }]
              : []
        ),
      });
    },
    [commitTo]
  );

  const totals = useMemo(
    () => (recipe ? getRecipeTotals(recipe) : null),
    [recipe]
  );

  /** The next ingredient to ask for a label photo of */
  const needsLabel =
    recipe?.ingredients.find((i) => !i.food && unlabeled.has(i.name)) ?? null;

  return {
    drafts,
    openId,
    current,
    recipe,
    totals,
    needsLabel,
    skipLabel,
    messages,
    sending: openId !== null && sendingIds.has(openId),
    error,
    lookingUp,
    send,
    pickOption,
    previewOption,
    editIngredient,
    removeIngredient,
    undo,
    canUndo: previous.length > 0,
    startNew,
    openSaved,
    open,
    close,
    discard,
    restore,
    markSaved,
    revert,
    dismissPreference,
  };
}

export type RecipeChat = ReturnType<typeof useRecipeChat>;
