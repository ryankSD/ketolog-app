import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { returnToRecipes } from '@/lib/auth-redirect';
import { describeDue, formatServings, getDuePlans, getServingsLeft } from '@/lib/leftovers';
import { findFromFile, toOriginal } from '@/lib/recipe-files';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import { readStorage, writeStorage } from '@/lib/storage';
import { isUnsaved } from '@/lib/recipe-drafts';
import type { Plan, Recipe } from '@/lib/recipe-types';
import type { DriveFileItem } from '@/lib/types';
import type { KetoLog } from './use-ketolog';
import { useRecipeList } from './use-recipe-list';
import type { SaveHow } from './use-recipes';
import type { View } from './use-view';

const PLANNED_OPEN_KEY = 'ketolog_planned_open_v1';

interface Navigation {
  view: View;
  openScreen: (screen: 'recipes' | 'recipe') => void;
}

/**
 * What the Recipes page and the open recipe show, and where their buttons
 * lead. Keeps the moves between screens out of the components.
 */
export function useRecipePages(app: KetoLog, { view, openScreen }: Navigation) {
  const { recipeChat: chat, recipes, recipeBook, preferences, auth, showToast } = app;
  const { book } = recipes;

  const list = useRecipeList(book.recipes, {
    state: !auth.checked
      ? 'checking'
      : auth.status.driveConnected
        ? 'on'
        : auth.status.driveExpired
          ? 'expired'
          : 'off',
    folder: preferences.recipesFolder,
    isShowing: view === 'recipes',
    onExpired: auth.markDriveExpired,
  });

  const find = useCallback(
    (id: string | null | undefined) => book.recipes.find((r) => r.id === id) ?? null,
    [book.recipes]
  );

  // Leaving the open recipe keeps it on the phone if it has unsaved changes
  const lastView = useRef(view);
  useEffect(() => {
    const left = lastView.current === 'recipe' && view !== 'recipe';
    lastView.current = view;
    if (!left || !chat.current) return;
    const { readingFile } = chat;
    const keep = chat.sending || isUnsaved(chat.current, book.recipes);
    chat.close();
    fromPlan.current = null;
    if (readingFile) showToast('Still reading it. It’ll be in your recipes soon.');
    else if (keep) showToast('Kept on this phone. Not saved yet.');
  }, [book.recipes, chat, showToast, view]);

  const unsaved = useMemo(
    () =>
      chat.drafts
        .filter((d) => d.id !== chat.openId && d.recipe && isUnsaved(d, book.recipes))
        .map((d) => ({
          id: d.id,
          title: d.recipe?.title ?? 'New recipe',
          note: d.baseId ? 'Has changes you haven’t saved' : 'New recipe, only on this phone',
        })),
    [book.recipes, chat.drafts, chat.openId]
  );

  /** A planned recipe opened to cook: logging it from there answers the plan */
  const fromPlan = useRef<string | null>(null);

  const openRecipe = (recipe: Recipe, planId?: string) => {
    chat.openSaved(recipe);
    fromPlan.current = planId ?? null;
    if (view !== 'recipe') openScreen('recipe');
  };

  /** Log or schedule on the open recipe */
  const logRecipe = (recipe: Recipe) => {
    const plan = book.plans.find((p) => p.id === fromPlan.current && p.recipeId === recipe.id);
    recipes.startLog(
      plan ? { recipeId: recipe.id, batchId: null, planId: plan.id } : { recipeId: recipe.id }
    );
  };

  /** From one recipe to the one it's a variation of, or back */
  const openLinked = (recipe: Recipe) => {
    if (chat.current && isUnsaved(chat.current, book.recipes)) {
      showToast('Kept on this phone. Not saved yet.');
    }
    chat.close();
    chat.openSaved(recipe);
  };

  const resume = (draftId: string) => {
    chat.open(draftId);
    openScreen('recipe');
  };

  const discard = (draftId: string) => {
    const draft = chat.drafts.find((d) => d.id === draftId);
    if (!draft) return;
    chat.discard(draftId);
    showToast(draft.baseId ? 'Changes discarded' : 'Recipe discarded', () =>
      chat.restore(draft)
    );
  };

  /**
   * Opens a file from the recipes folder. The first time, it is read into a
   * recipe, written as the file says, and saved; after that it's a recipe.
   */
  const openFile = (file: DriveFileItem) => {
    const saved = findFromFile(book.recipes, file.id);
    if (saved) return openRecipe(saved);
    const started = chat.drafts.filter((d) => d.original?.id === file.id && !d.baseId);
    const waiting = started.find((d) => d.recipe || chat.isSending(d.id));
    if (waiting) return resume(waiting.id);
    // Left over from KetoLog being closed while it read the file
    started.forEach((d) => chat.discard(d.id));
    const original = toOriginal(file);
    chat.startNew(original);
    openScreen('recipe');
    void chat.send(`Read ${file.name}`, original);
  };

  /** After a file couldn't be read */
  const readAgain = () => {
    const original = chat.current?.original;
    if (original) void chat.send(`Read ${original.name}`, original);
  };

  const base = find(chat.current?.baseId);
  const changedFile = base && list.findChangedFile(base);
  /** The open recipe's file was edited in Drive since it was read */
  const fileChange =
    base && changedFile
      ? {
          name: changedFile.name,
          update: () =>
            void chat.send(`Update from ${changedFile.name}`, toOriginal(changedFile)),
          keep: () => recipes.keepAsIs(base.id, changedFile),
        }
      : null;
  const isOpenUnsaved = chat.current ? isUnsaved(chat.current, book.recipes) : false;
  const linked = base
    ? [
        ...book.recipes
          .filter((r) => r.id === base.variationOf)
          .map((recipe) => ({ label: 'Variation of', recipe })),
        ...book.recipes
          .filter((r) => r.variationOf === base.id)
          .map((recipe) => ({ label: 'Variation:', recipe })),
      ]
    : [];

  const save = (how: SaveHow, thenLog: boolean) => {
    const draft = chat.current;
    if (!draft) return;
    const saved = recipes.saveRecipe(draft, how);
    if (!saved) return;
    chat.markSaved(draft.id, saved);
    // Just cooked, so a new batch rather than the leftovers
    if (thenLog) recipes.startLog({ recipeId: saved.id, batchId: null });
  };

  const planActions = {
    onChange: (plan: Plan) =>
      recipes.startLog({ recipeId: plan.recipeId, batchId: plan.batchId, planId: plan.id }),
    onLog: (plan: Plan) => recipes.ateIt(plan.id),
    onRemove: (plan: Plan) => recipes.removePlan(plan.id),
    onOpenRecipe: (plan: Plan) => {
      const recipe = find(plan.recipeId);
      if (recipe) openRecipe(recipe, plan.id);
    },
  };

  const rememberPreference = (preference: string) => {
    const current = preferences.foodPreferences;
    if (current.some((p) => p.toLowerCase() === preference.toLowerCase())) return;
    preferences.updateFoodPreferences([...current, preference]);
    showToast('Added to your food preferences', () =>
      preferences.updateFoodPreferences(current)
    );
  };

  /** Today's and missed planned meals, shown above the food log */
  const now = new Date();
  const planned = getDuePlans(book.plans, now).flatMap((plan) => {
    const recipe = find(plan.recipeId);
    if (!recipe) return [];
    const net = getNetCarbs(getRecipeTotals(recipe).perPortion) * plan.servings;
    return [{ plan, recipe, when: describeDue(plan, now), net }];
  });
  const [plannedOpen, setPlannedOpenState] = useState(
    () => readStorage(PLANNED_OPEN_KEY) !== 'false'
  );
  const setPlannedOpen = (open: boolean) => {
    setPlannedOpenState(open);
    writeStorage(PLANNED_OPEN_KEY, String(open));
  };

  /** What the Log or schedule form is open for, ready to show */
  const logging = (() => {
    const target = recipes.logging;
    const recipe = find(target?.recipeId);
    if (!target || !recipe) return null;
    const plan = target.planId
      ? book.plans.find((p) => p.id === target.planId)
      : undefined;
    const left = target.batchId
      ? (book.batches.find((b) => b.id === target.batchId)?.servingsLeft ?? 0)
      : getServingsLeft(book.batches, recipe.id);
    const note =
      left > 0 && target.batchId !== null
        ? `${formatServings(left)} left`
        : `Makes ${formatServings(recipe.portionsMade)}`;
    return { target, recipe, plan, note };
  })();

  return {
    list,
    unsaved,
    openRecipe,
    openLinked,
    resume,
    discard,
    openFile,
    readAgain,
    fileChange,
    rememberToReturn: returnToRecipes,
    base,
    isOpenUnsaved,
    linked,
    save,
    logRecipe,
    planActions,
    rememberPreference,
    planned,
    plannedOpen,
    setPlannedOpen,
    logging,
    syncing: recipeBook.syncState === 'saving',
    docState: base ? (recipes.docStates[base.id] ?? null) : null,
  };
}
