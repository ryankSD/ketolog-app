import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import { createCheck, type CheckState } from '@/lib/cast-check';
import { describePlace, readStatus, toCastRecipe } from '@/lib/cast-recipe';
import { loadCastSender, type CastSender } from '@/lib/cast-sender';
import type { Recipe } from '@/lib/recipe-types';
import { getLinkKey, needsLinks } from '@/lib/step-links';
import type { RecipeBookStore } from './use-recipe-book';
import type { ShowToast } from './use-toast';

/** Nobody closes the list this fast, so it never really opened */
const TOO_QUICK_MS = 700;
/** How often a recipe is sent again when the display shows something else */
const MAX_RESENDS = 3;

interface Casting {
  device: string;
  /** Null until the display says, after KetoLog is reopened */
  recipeId: string | null;
  page: number;
  steps: number;
  link: CheckState;
}

/** What the open recipe shows while it is on the display */
export interface CastControls {
  device: string;
  /** "Step 2 of 4" */
  place: string;
  link: CheckState;
  canBack: boolean;
  canNext: boolean;
  /** Matching ingredients to steps, the first time a recipe is cast */
  matching: 'working' | 'failed' | null;
  back: () => void;
  next: () => void;
  stop: () => void;
  reconnect: () => void;
  retryMatching: () => void;
}

/**
 * Puts a saved recipe on a kitchen display and follows where it is. The
 * display runs the recipe by itself; this phone only sends it and can move it.
 */
export function useCast(
  { update }: Pick<RecipeBookStore, 'update'>,
  recipes: Recipe[],
  /** A recipe is open, so casting may be wanted */
  isRecipeOpen: boolean,
  showToast: ShowToast
) {
  const sender = useRef<CastSender | null>(null);
  const [available, setAvailable] = useState(false);
  const [casting, setCasting] = useState<Casting | null>(null);
  const recipesRef = useRef(recipes);
  recipesRef.current = recipes;

  /** Sent, but the display hasn't said it shows it yet */
  const wanted = useRef<string | null>(null);
  const resends = useRef(0);
  /** Stopped here, so casting it again starts from the ingredients */
  const startOver = useRef<string | null>(null);
  /** What the display has, to send it again only when the recipe changes */
  const lastSent = useRef<string | null>(null);
  const reconnecting = useRef(false);
  /** The list of displays is open, or about to be */
  const busy = useRef(false);
  const ending = useRef<Promise<void>>(Promise.resolve());

  /** The recipe last sent to be matched, so a failure isn't repeated unasked */
  const triedKey = useRef<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const [check] = useState(() =>
    createCheck({
      ask: () => sender.current?.send({ type: 'status' }),
      onChange: (link) => {
        // What was sent may not have arrived, so it is sent again once the
        // display answers
        if (link !== 'live') lastSent.current = null;
        setCasting((c) => (c && c.link !== link ? { ...c, link } : c));
      },
    })
  );

  const sendRecipe = useCallback(
    (recipe: Recipe) => {
      const castRecipe = toCastRecipe(recipe);
      lastSent.current = JSON.stringify(castRecipe);
      wanted.current = recipe.id;
      const fresh = startOver.current === recipe.id;
      sender.current?.send({ type: 'show', recipe: castRecipe, fresh });
      setCasting((c) =>
        c && c.recipeId !== recipe.id
          ? { ...c, recipeId: recipe.id, page: 0, steps: recipe.steps.length }
          : c
      );
      check.start();
    },
    [check]
  );

  const sendWanted = useCallback(() => {
    const recipe = recipesRef.current.find((r) => r.id === wanted.current);
    if (recipe) sendRecipe(recipe);
    return recipe !== undefined;
  }, [sendRecipe]);

  const clear = useCallback(() => {
    check.stop();
    wanted.current = null;
    resends.current = 0;
    lastSent.current = null;
    setCasting(null);
  }, [check]);

  // Google's code loads the first time a recipe is opened
  const loading = useRef(false);
  useEffect(() => {
    if (!isRecipeOpen || loading.current) return;
    loading.current = true;
    void loadCastSender({
      onConnect: () => {
        setCasting({
          device: sender.current?.getDevice() ?? 'your display',
          recipeId: null,
          page: 0,
          steps: 0,
          link: 'live',
        });
        if (!sendWanted()) check.start();
      },
      onEnd: () => {
        // Reconnecting ends the old session first
        if (!reconnecting.current) clear();
      },
      onMessage: (raw) => {
        const status = readStatus(raw);
        if (!status) return;
        check.answered();
        const { recipeId, page, steps } = status;
        // It answered before the recipe arrived, or the recipe got lost. A
        // recipe that starts over has arrived only once its first page shows.
        const arrived =
          recipeId === wanted.current && (recipeId !== startOver.current || page === 0);
        if (wanted.current && !arrived && resends.current < MAX_RESENDS) {
          resends.current++;
          if (sendWanted()) return;
        }
        wanted.current = null;
        resends.current = 0;
        if (recipeId === startOver.current) startOver.current = null;
        setCasting((c) => c && { ...c, recipeId, page, steps });
      },
    }).then(
      (loaded) => {
        sender.current = loaded;
        setAvailable(loaded !== null);
      },
      () => {
        // Offline, so the next recipe opened tries again
        loading.current = false;
      }
    );
  }, [check, clear, isRecipeOpen, sendWanted]);

  // The connection can be lost while the phone is locked
  const isCasting = casting !== null;
  useEffect(() => {
    if (!isCasting) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check.start();
      else check.stop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [check, isCasting]);

  /** Opens the list of displays, once more if it closes before anyone could. */
  const connect = useCallback(
    async (recipe: Recipe) => {
      wanted.current = recipe.id;
      for (let tries = 1; ; tries++) {
        const openedAt = Date.now();
        const result = await sender.current?.request();
        if (result === 'connected') return;
        const tooQuick = Date.now() - openedAt < TOO_QUICK_MS;
        if (tooQuick && tries === 1) continue;
        clear();
        if (tooQuick) {
          showToast('The list of displays didn’t open. Tap Cast again.');
        } else if (result === 'failed') {
          showToast('Couldn’t connect to the display. Tap Cast again.');
        }
        return;
      }
    },
    [clear, showToast]
  );

  const reconnect = useCallback(
    async (recipe: Recipe) => {
      reconnecting.current = true;
      check.stop();
      setCasting((c) => c && { ...c, link: 'checking' });
      try {
        await sender.current?.end();
        await connect(recipe);
      } finally {
        reconnecting.current = false;
      }
    },
    [check, connect]
  );

  /** A second tap would fail, and that failure would undo the first one */
  const oneAtATime = useCallback(async (task: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await task();
    } finally {
      busy.current = false;
    }
  }, []);

  const castNow = useCallback(
    async (recipe: Recipe) => {
      setFailedKey(null);
      triedKey.current = null;
      await ending.current;
      if (!sender.current?.getDevice()) await connect(recipe);
      else if (casting?.link === 'lost') await reconnect(recipe);
      else sendRecipe(recipe);
    },
    [casting?.link, connect, reconnect, sendRecipe]
  );

  const move = (type: 'next' | 'back') => {
    sender.current?.send({ type });
    check.start();
  };

  const stop = () => {
    const wasLost = casting?.link === 'lost';
    startOver.current = casting?.recipeId ?? null;
    // Tells the display to forget its place, then closes it
    sender.current?.send({ type: 'stop' });
    ending.current = sender.current?.end() ?? Promise.resolve();
    clear();
    if (wasLost) {
      showToast('Disconnected. If the recipe is still up, close it on the display.');
    }
  };

  const recipe = useMemo(
    () => recipes.find((r) => r.id === casting?.recipeId) ?? null,
    [casting?.recipeId, recipes]
  );

  // Matched ingredients and saved changes reach the display while cooking
  const link = casting?.link;
  useEffect(() => {
    if (!recipe || link !== 'live') return;
    if (JSON.stringify(toCastRecipe(recipe)) !== lastSent.current) sendRecipe(recipe);
  }, [link, recipe, sendRecipe]);

  const match = useCallback(
    async (target: Recipe) => {
      const key = getLinkKey(target);
      triedKey.current = key;
      setFailedKey(null);
      const result = await api.linkSteps(target);
      if (!result.ok || result.data.length !== target.steps.length) {
        if (triedKey.current === key) setFailedKey(key);
        return;
      }
      const stepLinks = { key, uses: result.data };
      update((b) => {
        // Changed while this was on its way, so it no longer fits
        const fits = (r: Recipe) => r.id === target.id && getLinkKey(r) === key;
        return b.recipes.some(fits)
          ? { ...b, recipes: b.recipes.map((r) => (fits(r) ? { ...r, stepLinks } : r)) }
          : b;
      });
    },
    [update]
  );

  const unmatched = recipe && needsLinks(recipe) ? recipe : null;
  useEffect(() => {
    if (unmatched && triedKey.current !== getLinkKey(unmatched)) void match(unmatched);
  }, [match, unmatched]);

  const controls: CastControls | null =
    casting && recipe
      ? {
          device: casting.device,
          place: describePlace(casting.page, casting.steps),
          link: casting.link,
          canBack: casting.page > 0,
          canNext: casting.page < casting.steps,
          matching: !unmatched
            ? null
            : failedKey === getLinkKey(unmatched)
              ? 'failed'
              : 'working',
          back: () => move('back'),
          next: () => move('next'),
          stop,
          reconnect: () => void oneAtATime(() => reconnect(recipe)),
          retryMatching: () => void match(recipe),
        }
      : null;

  return {
    available,
    cast: (target: Recipe) => void oneAtATime(() => castNow(target)),
    castingId: recipe?.id ?? null,
    controls,
  };
}
