import { useCallback, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  describeWhen,
  formatServings,
  getServingsLeft,
  hasMealStarted,
  takeServings,
  toDayKey,
  toFoodItem,
} from '@/lib/leftovers';
import { inferMealTypeForDate } from '@/lib/client-utils';
import { liveBook, revertChanges } from '@/lib/recipe-book';
import { toOriginal, toSavedFromFile } from '@/lib/recipe-files';
import { getRecipeTotals } from '@/lib/recipe-math';
import { printFiles, recipeToText, type PrintFile } from '@/lib/recipe-share';
import { describeRecipe } from '@/lib/recipe-text';
import type { Draft } from '@/lib/recipe-drafts';
import type { Batch, OriginalFile, Plan, Recipe, RecipeBook } from '@/lib/recipe-types';
import type { DriveFileItem, FavoriteFoodItem, MealType, ParsedFoodItem } from '@/lib/types';
import type { useAuth } from './use-auth';
import type { FoodLog } from './use-food-log';
import type { usePreferences } from './use-preferences';
import type { RecipeBookStore } from './use-recipe-book';
import type { ShowToast } from './use-toast';

/** Takes servings from the recipe's leftovers, oldest batch first */
const ANY_BATCH = '*';

/** "today at dinner", "Saturday at dinner" */
const whenText = (day: string, meal: MealType) => {
  const text = describeWhen(day, meal, new Date());
  return /^(Today|Tomorrow)/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;
};

const makeId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export interface LogRequest {
  recipeId: string;
  servings: number;
  day: string;
  meal: MealType;
  /** The leftovers it comes from. Undefined: ask, if there are any */
  batchId?: string | null;
  /** The scheduled serving being changed or eaten */
  planId?: string;
  /** Logs even a meal that hasn't started: "Ate it" */
  eaten?: boolean;
  /** Takes it from the leftovers without asking, and asks nothing after */
  quiet?: boolean;
  /** Decided by the form the owner saw: true schedules, false logs */
  later?: boolean;
}

/** A yes-or-no question, sometimes with a number of servings to change. */
export interface RecipeQuestion {
  title: string;
  note: string;
  yes: string;
  no: string;
  servings?: number;
  answer: (yes: boolean, servings: number) => void;
  /** Closing it does nothing, rather than counting as No */
  cancelable?: boolean;
}

export interface SaveHow {
  as: 'new' | 'update' | 'variation';
  title: string;
  servings: number;
}

/** What the Log or schedule form is open for */
export interface LogTarget {
  recipeId: string;
  batchId?: string | null;
  planId?: string;
}

/** Starred recipes are favorites with this id, so they always log the current version. */
export const RECIPE_FAVORITE_PREFIX = 'recipe:';

/** Where a saved recipe's Google Doc stands, while it isn't simply saved */
export type DocState = 'saving' | 'failed' | 'no-drive';

type Auth = ReturnType<typeof useAuth>;
type Preferences = ReturnType<typeof usePreferences>;

/** Leftovers, scheduled food and saved recipes, and what can be done to them. */
export function useRecipes(
  { book: storedBook, update }: RecipeBookStore,
  foodLog: Pick<FoodLog, 'logItem'>,
  auth: Auth,
  { recipesFolder }: Pick<Preferences, 'recipesFolder'>,
  showToast: ShowToast
) {
  const book = useMemo(() => liveBook(storedBook), [storedBook]);
  const bookRef = useRef(book);
  bookRef.current = book;
  /** With deleted items, so a new recipe can't take a deleted one's id */
  const storedRef = useRef(storedBook);
  storedRef.current = storedBook;
  const [question, setQuestion] = useState<RecipeQuestion | null>(null);
  const questionRef = useRef<RecipeQuestion | null>(null);
  const [docStates, setDocStates] = useState<Record<string, DocState>>({});
  const [logging, setLogging] = useState<LogTarget | null>(null);
  const [printChoice, setPrintChoice] = useState<PrintFile[] | null>(null);
  const { authenticated, driveConnected } = auth.status;
  const { markDriveExpired } = auth;
  const folderId = recipesFolder?.id ?? null;

  const find = (id: string) => bookRef.current.recipes.find((r) => r.id === id);

  /** Makes a change Undo can take back, leaving later changes alone. */
  const change = useCallback(
    (edit: (b: RecipeBook) => RecipeBook) => {
      let before: RecipeBook | null = null;
      let after: RecipeBook | null = null;
      update((b) => {
        before = b;
        after = edit(b);
        return after;
      });
      return () => {
        if (before && after) {
          const [b, a] = [before, after];
          update((now) => revertChanges(now, b, a));
        }
      };
    },
    [update]
  );

  const ask = (
    q: Omit<RecipeQuestion, 'yes' | 'no'> & Partial<RecipeQuestion>
  ) => {
    questionRef.current = { yes: 'Yes', no: 'No', ...q };
    setQuestion(questionRef.current);
  };

  const answerQuestion = useCallback((yes: boolean, servings?: number) => {
    const q = questionRef.current;
    questionRef.current = null;
    setQuestion(null);
    q?.answer(yes, servings ?? q.servings ?? 0);
  }, []);

  /** Closing without an answer: No, unless the question can be left unanswered. */
  const dismissQuestion = useCallback(() => {
    if (questionRef.current?.cancelable) {
      questionRef.current = null;
      setQuestion(null);
    } else {
      answerQuestion(false);
    }
  }, [answerQuestion]);

  const schedule = useCallback(
    (req: LogRequest, from: string | null) => {
      // "From your leftovers" is held by the oldest batch, the first eaten
      const batchId =
        from === ANY_BATCH
          ? ([...bookRef.current.batches]
              .filter((x) => x.recipeId === req.recipeId)
              .sort((a, b) => a.madeOn.localeCompare(b.madeOn))[0]?.id ?? null)
          : from;
      const plan: Plan = {
        id: req.planId ?? makeId('plan'),
        recipeId: req.recipeId,
        batchId,
        servings: req.servings,
        day: req.day,
        meal: req.meal,
      };
      const undo = change((b) => ({
        ...b,
        plans: [...b.plans.filter((p) => p.id !== plan.id), plan],
      }));
      showToast(`Scheduled for ${whenText(req.day, req.meal)}`, undo);
    },
    [change, showToast]
  );

  // A second tap on the same food before the first is saved is a slip
  const saving = useRef(new Set<string>());

  /** Logs the food once Google Health has it, then changes the leftovers. */
  const log = useCallback(
    async (req: LogRequest, batchId: string | null) => {
      const recipe = find(req.recipeId);
      if (!recipe) return;
      if (!authenticated) {
        showToast('Connect Google Health to log food.');
        return;
      }
      const key = req.planId ?? batchId ?? req.recipeId;
      if (saving.current.has(key)) return;
      saving.current.add(key);

      const now = new Date();
      const day = req.day > toDayKey(now) ? toDayKey(now) : req.day;
      const item = toFoodItem(recipe, req.servings, day, req.meal, now);
      const entry = foodLog.logItem(item);
      const saved = await entry.saved;
      saving.current.delete(key);
      // Not saved: nothing else changes, and the food log says why
      if (!saved) return;

      const fromLeftovers = batchId !== null;
      const fromBatch = batchId === ANY_BATCH ? null : batchId;
      let taken = 0;
      const undoLog = change((b) => {
        const plans = req.planId
          ? b.plans.map((p) => (p.id === req.planId ? { ...p, deleted: true } : p))
          : b.plans;
        if (fromLeftovers) {
          const result = takeServings(b.batches, recipe.id, req.servings, fromBatch);
          taken = result.taken;
          // Scheduled servings of a batch that is used up go with it
          const ended = new Set(
            result.batches.filter((x) => x.deleted).map((x) => x.id)
          );
          return {
            ...b,
            batches: result.batches,
            plans: plans.map((p) =>
              p.batchId && ended.has(p.batchId) ? { ...p, deleted: true } : p
            ),
          };
        }
        return {
          ...b,
          plans,
          recipes: b.recipes.map((r) =>
            r.id === recipe.id
              ? { ...r, made: (r.made ?? 0) + 1, cookedOn: day > r.cookedOn ? day : r.cookedOn }
              : r
          ),
        };
      });
      const undos = [undoLog, () => void entry.undo()];
      const undo = () => undos.forEach((u) => u());
      const logged = `Logged ${formatServings(req.servings)}`;

      const rest = recipe.portionsMade - req.servings;
      if (fromLeftovers || req.quiet || rest < 0.01) {
        const note = fromLeftovers && req.quiet ? ' from your leftovers' : '';
        showToast(
          taken > 0 && taken < req.servings - 0.01
            ? `${logged}. Only ${formatServings(taken)} was left.`
            : `${logged}${note}`,
          undo
        );
        return;
      }
      ask({
        title: `Save the other ${formatServings(rest)} as leftovers?`,
        note: `${logged}. ${recipe.title} makes ${formatServings(recipe.portionsMade)}.`,
        servings: rest,
        answer: (yes, servings) => {
          if (!yes || !(servings > 0)) return void showToast(logged, undo);
          const batch: Batch = {
            id: makeId('batch'),
            recipeId: recipe.id,
            servingsLeft: servings,
            madeOn: day,
          };
          undos.push(change((b) => ({ ...b, batches: [...b.batches, batch] })));
          showToast(`${logged}. Saved ${formatServings(servings)}.`, undo);
        },
      });
    },
    [authenticated, change, foodLog, showToast]
  );

  /** Logs it if that meal has started, and schedules it if not. */
  const logOrSchedule = useCallback(
    (req: LogRequest) => {
      const recipe = find(req.recipeId);
      if (!recipe || !(req.servings > 0)) return;
      const now =
        req.later !== undefined
          ? !req.later
          : req.eaten || hasMealStarted(req.day, req.meal, new Date());
      const go = (batchId: string | null) =>
        now ? void log(req, batchId) : schedule(req, batchId);
      if (req.batchId !== undefined) return go(req.batchId);

      const left = getServingsLeft(bookRef.current.batches, recipe.id);
      if (left <= 0) return go(null);
      if (req.quiet) return go(ANY_BATCH);
      ask({
        title: 'Is this from your leftovers?',
        note: `You have ${formatServings(left)} of ${recipe.title.toLowerCase()} left.`,
        no: 'No, a new batch',
        answer: (yes) => go(yes ? ANY_BATCH : null),
        cancelable: true,
      });
    },
    [log, schedule]
  );

  const findPlan = (id: string) => bookRef.current.plans.find((p) => p.id === id);

  const ateIt = useCallback(
    (planId: string) => {
      const plan = findPlan(planId);
      if (!plan) return;
      logOrSchedule({
        recipeId: plan.recipeId,
        servings: plan.servings,
        day: plan.day,
        meal: plan.meal,
        batchId: plan.batchId,
        planId: plan.id,
        eaten: true,
      });
    },
    [logOrSchedule]
  );

  /** Takes a serving off the schedule. Leftovers stay as they are. */
  const unschedule = useCallback(
    (planId: string) => {
      const plan = findPlan(planId);
      if (!plan) return;
      const undo = change((b) => ({
        ...b,
        plans: b.plans.map((p) => (p.id === planId ? { ...p, deleted: true } : p)),
      }));
      showToast(plan.batchId ? 'Still in your leftovers' : 'Taken off your schedule', undo);
    },
    [change, showToast]
  );

  /**
   * The trash on a planned meal. Leftovers ask whether the serving is gone
   * too; a recipe not cooked yet just comes off the schedule.
   */
  const removePlan = useCallback(
    (planId: string) => {
      const plan = findPlan(planId);
      if (!plan) return;
      if (!plan.batchId) {
        unschedule(planId);
        return;
      }
      const recipe = find(plan.recipeId);
      const amount = formatServings(plan.servings);
      ask({
        title: `Take ${recipe?.title ?? 'it'} off your schedule?`,
        note: `Toss ${amount} if it’s gone, or keep it in your leftovers.`,
        yes: `Toss ${amount}`,
        no: 'Keep in leftovers',
        cancelable: true,
        answer: (yes) => {
          if (!yes) {
            unschedule(planId);
            return;
          }
          const undo = change((b) => {
            const result = takeServings(b.batches, plan.recipeId, plan.servings, plan.batchId);
            const ended = new Set(result.batches.filter((x) => x.deleted).map((x) => x.id));
            return {
              ...b,
              batches: result.batches,
              plans: b.plans.map((p) =>
                p.id === planId || (p.batchId && ended.has(p.batchId)) ? { ...p, deleted: true } : p
              ),
            };
          });
          showToast(`Tossed ${amount}`, undo);
        },
      });
    },
    [change, showToast, unschedule]
  );

  const toss = useCallback(
    (batchId: string) => {
      const undo = change((b) => ({
        ...b,
        batches: b.batches.map((x) => (x.id === batchId ? { ...x, deleted: true } : x)),
        plans: b.plans.map((p) => (p.batchId === batchId ? { ...p, deleted: true } : p)),
      }));
      showToast('Taken off your leftovers', undo);
    },
    [change, showToast]
  );

  /** "Still have this?" Yes */
  const keepBatch = useCallback(
    (batchId: string) => {
      change((b) => ({
        ...b,
        batches: b.batches.map((x) => (x.id === batchId ? { ...x, stillHaveAsked: true } : x)),
      }));
    },
    [change]
  );

  const star = useCallback(
    (recipeId: string) => {
      const recipe = find(recipeId);
      if (!recipe) return;
      const undo = change((b) => ({
        ...b,
        recipes: b.recipes.map((r) => (r.id === recipeId ? { ...r, starred: !recipe.starred } : r)),
      }));
      showToast(
        recipe.starred ? 'Removed from your favorites' : 'Added 1 serving to your favorites',
        undo
      );
    },
    [change, showToast]
  );

  /** Deletes the recipe and its leftovers. Logged food and its Doc stay. */
  const remove = useCallback(
    (recipeId: string) => {
      const undo = change((b) => ({
        ...b,
        recipes: b.recipes.map((r) => (r.id === recipeId ? { ...r, deleted: true } : r)),
        batches: b.batches.map((x) => (x.recipeId === recipeId ? { ...x, deleted: true } : x)),
        plans: b.plans.map((p) => (p.recipeId === recipeId ? { ...p, deleted: true } : p)),
      }));
      showToast('Recipe deleted', undo);
    },
    [change, showToast]
  );

  /** Recipes whose Doc is being written, and those saved again meanwhile */
  const writingDocs = useRef(new Set<string>());
  const docAgain = useRef(new Set<string>());

  /**
   * Writes the recipe's Google Doc, keeping any Doc edited by hand. One write
   * at a time per recipe: a save made meanwhile follows with the newest
   * version, so it knows the Doc the first one made.
   */
  const saveDoc = useCallback(
    async (recipe: Recipe): Promise<void> => {
      if (writingDocs.current.has(recipe.id)) {
        docAgain.current.add(recipe.id);
        return;
      }
      if (!driveConnected) {
        setDocStates((s) => ({ ...s, [recipe.id]: 'no-drive' }));
        return;
      }
      setDocStates((s) => ({ ...s, [recipe.id]: 'saving' }));
      writingDocs.current.add(recipe.id);
      const result = await api.saveRecipeDoc(
        recipe,
        folderId,
        recipe.docModifiedTime ?? null
      );
      writingDocs.current.delete(recipe.id);
      if (!result.ok || !result.data.driveFileId) {
        if (!result.ok && api.isDriveAuthExpired(result)) markDriveExpired();
        setDocStates((s) => ({ ...s, [recipe.id]: 'failed' }));
        // Save to Drive tries again with the newest version
        docAgain.current.delete(recipe.id);
        return;
      }
      const { driveFileId, modifiedTime, madeNew } = result.data;
      setDocStates(({ [recipe.id]: _done, ...rest }) => rest);
      update((b) => ({
        ...b,
        recipes: b.recipes.map((r) =>
          r.id === recipe.id
            ? { ...r, driveFileId, ...(modifiedTime ? { docModifiedTime: modifiedTime } : {}) }
            : r
        ),
      }));
      if (madeNew) {
        showToast('The Google Doc was edited by hand, so this was saved as a new Doc beside it.');
      }
      if (docAgain.current.delete(recipe.id)) {
        const latest = bookRef.current.recipes.find((r) => r.id === recipe.id);
        if (latest) {
          void saveDoc({
            ...latest,
            driveFileId,
            ...(modifiedTime ? { docModifiedTime: modifiedTime } : {}),
          });
        }
      }
    },
    [driveConnected, folderId, markDriveExpired, showToast, update]
  );

  const retryDoc = useCallback(
    (recipeId: string) => {
      const recipe = find(recipeId);
      if (recipe) void saveDoc(recipe);
    },
    [saveDoc]
  );

  /**
   * Saves what the open draft holds. A recipe brought in from a file and not
   * changed needs no Doc: its file is the original.
   */
  const saveRecipe = useCallback(
    (draft: Draft, how: SaveHow): Recipe | null => {
      const draftRecipe = draft.recipe;
      if (!draftRecipe) return null;
      const today = toDayKey(new Date());
      const base = draft.baseId ? find(draft.baseId) : undefined;
      const content = {
        title: draftRecipe.title,
        portionsMade: draftRecipe.portionsMade,
        ...(draftRecipe.totalMinutes ? { totalMinutes: draftRecipe.totalMinutes } : {}),
        ingredients: draftRecipe.ingredients,
        steps: draftRecipe.steps,
      };
      let recipe: Recipe;
      if (how.as === 'update' && base) {
        const changedOriginal = base.original !== undefined;
        recipe = { ...base, ...content, ...(changedOriginal ? { edited: true } : {}) };
      } else if (how.as === 'variation' && base) {
        recipe = {
          ...content,
          id: makeId('recipe'),
          title: how.title.trim() || content.title,
          cookedOn: today,
          made: 0,
          variationOf: base.id,
        };
      } else {
        // A recipe deleted while its changes waited is saved as a new one
        const taken = storedRef.current.recipes.some((r) => r.id === draftRecipe.id);
        recipe = {
          ...content,
          id: taken ? makeId('recipe') : draftRecipe.id,
          title: how.title.trim() || content.title,
          portionsMade: how.servings > 0 ? how.servings : content.portionsMade,
          cookedOn: today,
          made: 0,
          ...(draft.original ? { original: draft.original } : {}),
        };
      }
      update((b) => ({
        ...b,
        recipes: [...b.recipes.filter((r) => r.id !== recipe.id), recipe],
      }));
      const needsDoc = !recipe.original || recipe.edited;
      if (needsDoc) void saveDoc(recipe);
      showToast(
        how.as === 'variation'
          ? 'Variation saved'
          : how.as === 'update'
            ? 'Changes saved'
            : 'Recipe saved'
      );
      return recipe;
    },
    [saveDoc, showToast, update]
  );

  /**
   * Saves a recipe just read from a Drive file, without asking: the file is
   * the original, so there is nothing to review or to write to Drive. Null if
   * the recipe it was updating is gone.
   */
  const saveFromFile = useCallback(
    (draft: Draft, original: OriginalFile): Recipe | null => {
      if (!draft.recipe) return null;
      const base = draft.baseId ? (find(draft.baseId) ?? null) : null;
      if (draft.baseId && !base) return null;
      const recipe = toSavedFromFile(draft.recipe, original, base);
      update((b) => ({
        ...b,
        recipes: [...b.recipes.filter((r) => r.id !== recipe.id), recipe],
      }));
      return recipe;
    },
    [update]
  );

  /** The file changed in Drive, but the owner wants the recipe as it is. */
  const keepAsIs = useCallback(
    (recipeId: string, file: DriveFileItem) =>
      update((b) => ({
        ...b,
        recipes: b.recipes.map((r) =>
          r.id === recipeId ? { ...r, original: toOriginal(file) } : r
        ),
      })),
    [update]
  );

  /** Opens the phone's share menu with the recipe as text. */
  const share = useCallback(
    async (recipe: Recipe) => {
      const text = recipeToText(describeRecipe(recipe));
      if (navigator.share) {
        try {
          await navigator.share({ title: recipe.title, text });
        } catch {
          // Closed without sharing
        }
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast('Recipe copied. Paste it into a text or email.');
      } catch {
        showToast('Couldn’t share it from this browser.');
      }
    },
    [showToast]
  );

  /** Opens the file to print, or asks which when it was changed since. */
  const print = useCallback((recipe: Recipe) => {
    const files = printFiles(recipe);
    if (files.length === 0) window.print();
    else if (files.length === 1) window.open(files[0].url, '_blank', 'noopener');
    else setPrintChoice(files);
  }, []);

  /** Starred recipes as favorites, with a serving's current numbers. */
  const favorites = useMemo((): FavoriteFoodItem[] => {
    const now = new Date();
    const meal = inferMealTypeForDate(now);
    return book.recipes
      .filter((r) => r.starred)
      .map((r) => {
        const item = toFoodItem(r, 1, toDayKey(now), meal, now);
        return {
          id: `${RECIPE_FAVORITE_PREFIX}${r.id}`,
          foodDisplayName: r.title,
          mealType: meal,
          calories: item.calories,
          totalFatGrams: item.totalFatGrams,
          proteinGrams: item.proteinGrams,
          totalCarbsGrams: item.totalCarbsGrams,
          dietaryFiberGrams: item.dietaryFiberGrams,
          sugarAlcoholsGrams: item.sugarAlcoholsGrams,
          netCarbsGrams: item.netCarbsGrams,
          createdAt: 0,
        };
      });
  }, [book.recipes]);

  /**
   * A starred recipe tapped as a favorite: 1 serving, now. One with foods
   * that have no nutrition opens the form instead, which says so.
   */
  const quickLog = useCallback(
    (recipeId: string) => {
      const recipe = find(recipeId);
      if (recipe && getRecipeTotals(recipe).missing.length > 0) {
        setLogging({ recipeId });
        return;
      }
      const now = new Date();
      logOrSchedule({
        recipeId,
        servings: 1,
        day: toDayKey(now),
        meal: inferMealTypeForDate(now),
        eaten: true,
        quiet: true,
      });
    },
    [logOrSchedule]
  );

  /**
   * Saved recipes logged from the Log chat: the servings come out of their
   * leftovers, oldest batch first, and the message says so, with Undo.
   */
  const takeLogged = useCallback(
    (items: ParsedFoodItem[]) => {
      const took: string[] = [];
      const undo = change((b) => {
        let { batches, plans } = b;
        for (const { recipeId, recipeServings } of items) {
          const recipe = b.recipes.find((r) => r.id === recipeId);
          if (!recipe || !recipeServings) continue;
          const result = takeServings(batches, recipe.id, recipeServings, null);
          if (result.taken <= 0) continue;
          batches = result.batches;
          const ended = new Set(
            batches.filter((x) => x.deleted).map((x) => x.id)
          );
          plans = plans.map((p) =>
            p.batchId && ended.has(p.batchId) && !p.deleted
              ? { ...p, deleted: true }
              : p
          );
          took.push(`${formatServings(result.taken)} of ${recipe.title.toLowerCase()}`);
        }
        return took.length > 0 ? { ...b, batches, plans } : b;
      });
      if (took.length > 0) {
        showToast(`Took ${took.join(' and ')} from your leftovers`, undo);
      }
    },
    [change, showToast]
  );

  return {
    book,
    takeLogged,
    logging,
    startLog: setLogging,
    closeLog: () => setLogging(null),
    printChoice,
    closePrintChoice: () => setPrintChoice(null),
    share,
    print,
    favorites,
    quickLog,
    question,
    answerQuestion,
    dismissQuestion,
    logOrSchedule,
    ateIt,
    unschedule,
    removePlan,
    toss,
    keepBatch,
    star,
    remove,
    saveRecipe,
    saveFromFile,
    keepAsIs,
    docStates,
    retryDoc,
  };
}

export type Recipes = ReturnType<typeof useRecipes>;
