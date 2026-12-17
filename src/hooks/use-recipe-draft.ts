import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import { toLocalDateKey } from '@/lib/client-utils';
import { isCloseMatch } from '@/lib/food-search';
import { readRecipe } from '@/lib/recipe-book';
import { applyDraft } from '@/lib/recipe-draft';
import { getRecipeTotals } from '@/lib/recipe-math';
import type { FoodMatch, Ingredient, Recipe } from '@/lib/recipe-types';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';
import type { DailyTargets } from '@/lib/types';
import type { RecipeBookStore } from './use-recipe-book';

const STORAGE_KEY = 'ketolog_recipe_draft_v1';

const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadDraft(): Recipe | null {
  try {
    return readRecipe(JSON.parse(readStorage(STORAGE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

/** The recipe being created. Kept on the device, so leaving doesn't lose it. */
export function useRecipeDraft(
  { book, update }: Pick<RecipeBookStore, 'book' | 'update'>,
  remaining: DailyTargets
) {
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [previous, setPrevious] = useState<Array<Recipe | null>>([]);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Ingredients whose nutrition is being looked up */
  const [lookingUp, setLookingUp] = useState<ReadonlySet<string>>(new Set());

  const recipeRef = useRef<Recipe | null>(null);
  const isSending = useRef(false);
  // Raised by `clear`, so an answer still on its way is ignored
  const session = useRef(0);

  const commit = useCallback((next: Recipe | null) => {
    recipeRef.current = next;
    setRecipe(next);
    if (next) writeStorage(STORAGE_KEY, JSON.stringify(next));
    else removeStorage(STORAGE_KEY);
  }, []);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    recipeRef.current = loadDraft();
    setRecipe(recipeRef.current);
  }, []);

  const change = useCallback(
    (next: Recipe) => {
      const before = recipeRef.current;
      setPrevious((steps) => [...steps, before]);
      commit(next);
    },
    [commit]
  );

  const changeIngredient = useCallback(
    (id: string, values: Partial<Ingredient>): Recipe | null => {
      const current = recipeRef.current;
      if (!current) return null;
      return {
        ...current,
        ingredients: current.ingredients.map((i) =>
          i.id === id ? { ...i, ...values } : i
        ),
      };
    },
    []
  );

  /** Finds nutrition for one ingredient. Not a step that Undo goes back to. */
  const lookUp = useCallback(
    async (ingredient: Ingredient, searchTerm: string, started: number) => {
      setLookingUp((ids) => new Set(ids).add(ingredient.id));
      const result = await api.searchFoods(searchTerm);
      setLookingUp((ids) => {
        const next = new Set(ids);
        next.delete(ingredient.id);
        return next;
      });
      if (session.current !== started) return;
      if (!result.ok) {
        setError(
          api.describeFailure(
            result,
            'Couldn’t look up nutrition',
            'Couldn’t look up nutrition. Check your connection.'
          )
        );
        return;
      }
      const match = result.data.find((food) => isCloseMatch(searchTerm, food));
      const now = recipeRef.current?.ingredients.find(
        (i) => i.id === ingredient.id
      );
      // Changed or chosen by hand while this was looking
      if (!match || !now || now.food || now.name !== ingredient.name) return;
      commit(changeIngredient(ingredient.id, { food: match }));
    },
    [changeIngredient, commit]
  );

  /** Starts or changes the recipe in plain words. Resolves true if it worked. */
  const send = useCallback(
    async (message: string): Promise<boolean> => {
      if (isSending.current || !message.trim()) return false;
      isSending.current = true;
      const started = session.current;
      setSending(true);
      setError(null);
      const result = await api.draftRecipe({
        message,
        current: recipeRef.current,
        remaining,
      });
      isSending.current = false;
      setSending(false);
      if (session.current !== started) return false;
      if (!result.ok) {
        setError(
          api.describeFailure(
            result,
            'Couldn’t write the recipe',
            'Couldn’t reach KetoLog. Check your connection and try again.'
          )
        );
        return false;
      }

      const draft = result.data;
      const drafted = applyDraft(
        recipeRef.current,
        draft,
        toLocalDateKey(new Date()),
        makeId
      );
      const next = {
        ...drafted,
        ingredients: drafted.ingredients.map((i) => ({
          ...i,
          food: i.food ?? book.foodMatches[i.name.toLowerCase()] ?? null,
        })),
      };
      change(next);
      setReply(draft.reply);
      next.ingredients.forEach((ingredient, i) => {
        if (!ingredient.food) {
          void lookUp(ingredient, draft.ingredients[i].searchTerm, started);
        }
      });
      return true;
    },
    [book.foodMatches, change, lookUp, remaining]
  );

  const setGrams = useCallback(
    (id: string, grams: number, amountText = `${Math.round(grams)} g`) => {
      const next = changeIngredient(id, { grams, amountText });
      if (next) change(next);
    },
    [change, changeIngredient]
  );

  /** Uses this food for the ingredient now, and whenever it comes up again. */
  const setFood = useCallback(
    (id: string, match: FoodMatch) => {
      const name = recipeRef.current?.ingredients.find((i) => i.id === id)?.name;
      const next = changeIngredient(id, { food: match });
      if (!name || !next) return;
      change(next);
      update((b) => ({
        ...b,
        foodMatches: { ...b.foodMatches, [name.toLowerCase()]: match },
      }));
    },
    [change, changeIngredient, update]
  );

  const undo = useCallback(() => {
    if (previous.length === 0) return;
    commit(previous[previous.length - 1]);
    setPrevious(previous.slice(0, -1));
    setReply('');
  }, [commit, previous]);

  /** Puts the recipe away, once it is saved or not wanted. */
  const clear = useCallback(() => {
    session.current += 1;
    commit(null);
    setPrevious([]);
    setReply('');
    setError(null);
  }, [commit]);

  const totals = useMemo(() => (recipe ? getRecipeTotals(recipe) : null), [recipe]);

  return {
    recipe,
    totals,
    reply,
    sending,
    error,
    lookingUp,
    canUndo: previous.length > 0,
    send,
    setGrams,
    setFood,
    undo,
    clear,
  };
}

export type RecipeDraftStore = ReturnType<typeof useRecipeDraft>;
