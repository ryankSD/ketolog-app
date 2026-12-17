import { useCallback, useEffect, useMemo, useRef } from 'react';
import { formatServings, getLogLine, getServingsLeft } from '@/lib/leftovers';
import { isUnsaved } from '@/lib/recipe-drafts';
import type { Plan, Recipe } from '@/lib/recipe-types';
import type { DriveFileItem } from '@/lib/types';
import type { KetoLog } from './use-ketolog';
import { useRecipeList } from './use-recipe-list';
import type { SaveHow } from './use-recipes';
import type { View } from './use-view';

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
    connected: auth.status.driveConnected,
    folderId: preferences.recipesFolder?.id ?? null,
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
    const keep = chat.sending || isUnsaved(chat.current, book.recipes);
    chat.close();
    if (keep) showToast('Kept on this phone. Not saved yet.');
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

  const openRecipe = (recipe: Recipe) => {
    chat.openSaved(recipe);
    if (view !== 'recipe') openScreen('recipe');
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

  /** A Drive file becomes a new recipe, written as the file says. */
  const bringIn = (file: DriveFileItem) => {
    const original = { id: file.id, name: file.name, mimeType: file.mimeType };
    chat.startNew(original);
    openScreen('recipe');
    void chat.send(`Bring in ${file.name}`, original);
  };

  const base = find(chat.current?.baseId);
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
  const plans = base ? book.plans.filter((p) => p.recipeId === base.id) : [];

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
    onAte: (plan: Plan) => recipes.ateIt(plan.id),
    onDidntEat: (plan: Plan) => recipes.unschedule(plan.id),
  };

  const rememberPreference = (preference: string) => {
    const current = preferences.foodPreferences;
    if (current.some((p) => p.toLowerCase() === preference.toLowerCase())) return;
    preferences.updateFoodPreferences([...current, preference]);
    showToast('Added to your food preferences', () =>
      preferences.updateFoodPreferences(current)
    );
  };

  /** The one line on the Log screen about today's or missed scheduled food */
  const logLine = getLogLine(book.plans, book.recipes, new Date());
  const openLeftovers = () => {
    list.setLeftoversOpen(true);
    list.setQuery('');
    openScreen('recipes');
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
    bringIn,
    base,
    isOpenUnsaved,
    linked,
    plans,
    save,
    planActions,
    rememberPreference,
    logLine,
    openLeftovers,
    logging,
    syncing: recipeBook.syncState === 'saving',
    docState: base ? (recipes.docStates[base.id] ?? null) : null,
  };
}
