import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import { toLocalDateKey } from '@/lib/client-utils';
import { pickFood } from '@/lib/food-search';
import { readRecipe } from '@/lib/recipe-book';
import {
  applyDraft,
  applyOption,
  type RecipeOption,
} from '@/lib/recipe-draft';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import type { FoodMatch, Ingredient, Recipe } from '@/lib/recipe-types';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';
import type { RecipeBookStore } from './use-recipe-book';

const STORAGE_KEY = 'ketolog_recipe_draft_v1';

export interface ChatMessage {
  id: string;
  from: 'you' | 'app';
  text: string;
  /** Changes to pick from, until the recipe next changes */
  options?: RecipeOption[];
  /** Says what was just done to the recipe, so Undo belongs with it */
  isChange?: boolean;
}

interface SavedDraft {
  recipe: Recipe | null;
  messages: ChatMessage[];
}

const EMPTY_DRAFT: SavedDraft = { recipe: null, messages: [] };

const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadDraft(): SavedDraft {
  try {
    const raw = JSON.parse(readStorage(STORAGE_KEY) ?? 'null') as {
      recipe?: unknown;
      messages?: unknown;
    } | null;
    const messages = Array.isArray(raw?.messages)
      ? (raw.messages as Array<Partial<ChatMessage> | null>).flatMap(
          (m): ChatMessage[] =>
            typeof m?.text === 'string' && typeof m.id === 'string'
              ? // Options are dropped: the foods found for them aren't kept
                [
                  {
                    id: m.id,
                    from: m.from === 'you' ? 'you' : 'app',
                    text: m.text,
                  },
                ]
              : []
        )
      : [];
    return { recipe: readRecipe(raw?.recipe), messages };
  } catch {
    return EMPTY_DRAFT;
  }
}

/** Once the recipe changes, older suggestions and Undo no longer fit it. */
const settle = (messages: ChatMessage[]): ChatMessage[] =>
  messages.map(({ id, from, text }) => ({ id, from, text }));

/**
 * The recipe being created and the conversation about it. Kept on the device,
 * so leaving the app loses neither.
 */
export function useRecipeChat({
  book,
  update,
}: Pick<RecipeBookStore, 'book' | 'update'>) {
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [previous, setPrevious] = useState<Array<Recipe | null>>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Names of foods whose nutrition is being looked up */
  const [lookingUp, setLookingUp] = useState<ReadonlySet<string>>(new Set());
  /** Names of foods no label was found for, until a photo or a skip */
  const [unlabeled, setUnlabeled] = useState<ReadonlySet<string>>(new Set());
  /** Foods found for suggested changes, by lowercased name */
  const [optionFoods, setOptionFoods] = useState<Record<string, FoodMatch>>({});

  const saved = useRef<SavedDraft>(EMPTY_DRAFT);
  const isSending = useRef(false);
  // Raised by `clear`, so an answer still on its way is ignored
  const session = useRef(0);

  const commit = useCallback((patch: Partial<SavedDraft>) => {
    const next = { ...saved.current, ...patch };
    saved.current = next;
    setRecipe(next.recipe);
    setMessages(next.messages);
    if (next.recipe || next.messages.length > 0) {
      writeStorage(STORAGE_KEY, JSON.stringify(next));
    } else {
      removeStorage(STORAGE_KEY);
    }
  }, []);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    saved.current = loadDraft();
    setRecipe(saved.current.recipe);
    setMessages(saved.current.messages);
  }, []);

  const say = useCallback(
    (message: Omit<ChatMessage, 'id'>): string => {
      const id = makeId();
      commit({ messages: [...saved.current.messages, { ...message, id }] });
      return id;
    },
    [commit]
  );

  /** Replaces the recipe as a step Undo can go back from. */
  const change = useCallback(
    (next: Recipe, text: string) => {
      const before = saved.current.recipe;
      setPrevious((steps) => [...steps, before]);
      commit({
        recipe: next,
        messages: [
          ...settle(saved.current.messages),
          // There is nothing to go back to before the first version
          { id: makeId(), from: 'app', text, isChange: before !== null },
        ],
      });
    },
    [commit]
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
    async ({ id, name }: Ingredient, searchTerm: string) => {
      const started = session.current;
      const food = await findFood(name, searchTerm);
      const current = saved.current.recipe;
      const asked = current?.ingredients.find((i) => i.id === id);
      if (session.current !== started || !food || !current || !asked) return;
      // Changed, or chosen by hand, while this was looking
      if (asked.food || asked.name !== name) return;
      commit({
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
        const { messages: now } = saved.current;
        const changed = now.findLast((m) => m.isChange !== undefined);
        // Joins the change it belongs to, so Undo stays beside it
        if (changed) {
          commit({
            messages: now.map((m) =>
              m === changed ? { ...m, text: `${m.text} ${note}` } : m
            ),
          });
        } else {
          say({ from: 'app', text: note });
        }
      }
    },
    [commit, findFood, say]
  );

  /** Looks up new foods in suggestions, so each can show its net carbs. */
  const lookUpOptions = useCallback(
    (options: RecipeOption[]) => {
      const known = new Set(
        saved.current.recipe?.ingredients.map((i) => i.name.toLowerCase())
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

  /** Says something about the recipe. Resolves true if it was answered. */
  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const message = text.trim();
      if (isSending.current || !message) return false;
      isSending.current = true;
      const started = session.current;
      setSending(true);
      setError(null);

      const history = saved.current.messages.map((m) => ({
        from: m.from,
        text: m.text,
      }));
      const sentId = say({ from: 'you', text: message });
      const result = await api.sendRecipeMessage({
        message,
        history,
        current: saved.current.recipe,
      });
      isSending.current = false;
      setSending(false);
      if (session.current !== started) return false;

      if (!result.ok) {
        // Taken back out, since the text stays in the box to send again
        commit({
          messages: saved.current.messages.filter((m) => m.id !== sentId),
        });
        setError(
          api.describeFailure(
            result,
            'Couldn’t get an answer',
            'Couldn’t reach KetoLog. Check your connection and try again.'
          )
        );
        return false;
      }

      const { reply, recipe: draft, options } = result.data;
      if (!draft) {
        say({ from: 'app', text: reply, options });
        lookUpOptions(options);
        return true;
      }
      const next = applyDraft(
        saved.current.recipe,
        draft,
        toLocalDateKey(new Date()),
        makeId
      );
      change(next, reply || 'Updated the recipe.');
      next.ingredients.forEach((ingredient, i) => {
        if (!ingredient.food) {
          void fillIn(ingredient, draft.ingredients[i].searchTerm);
        }
      });
      return true;
    },
    [change, commit, fillIn, lookUpOptions, say]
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
      const current = saved.current.recipe;
      // A change on its way back from Gemini would overwrite this one
      if (!current || isSending.current) return;
      const next = applyOption(current, option, findOptionFood, makeId);
      change(next, `Done: ${option.label}.`);
      for (const ingredient of next.ingredients) {
        const asked = option.changes.find((c) => c.name === ingredient.name);
        if (!ingredient.food && asked) {
          void fillIn(ingredient, asked.searchTerm);
        }
      }
    },
    [change, fillIn, findOptionFood]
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
      const current = saved.current.recipe;
      const before = current?.ingredients.find((i) => i.id === id);
      if (!current || !before) return;
      change(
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
    [change, update]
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
      const current = saved.current.recipe;
      const removed = current?.ingredients.find((i) => i.id === id);
      if (!current || !removed) return;
      change(
        {
          ...current,
          ingredients: current.ingredients.filter((i) => i.id !== id),
        },
        `Removed the ${removed.name}.`
      );
    },
    [change]
  );

  const undo = useCallback(() => {
    const before = previous[previous.length - 1];
    if (!before) return;
    // Foods found since that version still belong to its ingredients
    const found = new Map(
      saved.current.recipe?.ingredients.map((i) => [`${i.id} ${i.name}`, i.food])
    );
    commit({
      recipe: {
        ...before,
        ingredients: before.ingredients.map((i) => ({
          ...i,
          food: i.food ?? found.get(`${i.id} ${i.name}`) ?? null,
        })),
      },
      messages: [
        ...settle(saved.current.messages),
        { id: makeId(), from: 'app', text: 'Undone.' },
      ],
    });
    setPrevious(previous.slice(0, -1));
  }, [commit, previous]);

  /** Puts the recipe away, once it is saved or not wanted. */
  const clear = useCallback(() => {
    session.current += 1;
    commit(EMPTY_DRAFT);
    setPrevious([]);
    setOptionFoods({});
    setUnlabeled(new Set());
    setError(null);
  }, [commit]);

  const totals = useMemo(
    () => (recipe ? getRecipeTotals(recipe) : null),
    [recipe]
  );

  /** The next ingredient to ask for a label photo of */
  const needsLabel =
    recipe?.ingredients.find((i) => !i.food && unlabeled.has(i.name)) ?? null;

  return {
    recipe,
    totals,
    needsLabel,
    skipLabel,
    messages,
    sending,
    error,
    lookingUp,
    send,
    pickOption,
    previewOption,
    editIngredient,
    removeIngredient,
    undo,
    clear,
  };
}

export type RecipeChat = ReturnType<typeof useRecipeChat>;
