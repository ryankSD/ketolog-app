import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describePlace,
  IDLE_MS,
  movePlace,
  openPlace,
  readPlace,
  SETTLE_MS,
  toggleChecked,
  type CastRecipe,
  type Place,
  type ToDisplay,
} from '@/lib/cast-recipe';
import { startReceiver, type Receiver } from '@/lib/cast-receiver';
import { readStorage, removeStorage, writeStorage } from '@/lib/storage';

const PLACE_KEY = 'ketolog_cast_place_v1';

interface Showing {
  recipe: CastRecipe;
  place: Place;
}

/**
 * The recipe on the kitchen display, and where it is. The display decides, so
 * cooking goes on when the phone is locked or loses its connection.
 */
export function useCastDisplay() {
  const [showing, setShowing] = useState<Showing | null>(null);
  const showingRef = useRef<Showing | null>(null);
  const receiver = useRef<Receiver | null>(null);
  const changedAt = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);

  const report = useCallback(() => {
    const now = showingRef.current;
    receiver.current?.report({
      type: 'status',
      recipeId: now?.recipe.id ?? null,
      page: now?.place.page ?? 0,
      steps: now?.recipe.steps.length ?? 0,
    });
  }, []);

  const close = useCallback(() => {
    clearTimeout(idle.current);
    removeStorage(PLACE_KEY);
    showingRef.current = null;
    setShowing(null);
    report();
    receiver.current?.stop();
  }, [report]);

  const commit = useCallback(
    (next: Showing) => {
      const before = showingRef.current;
      showingRef.current = next;
      setShowing(next);
      writeStorage(PLACE_KEY, JSON.stringify(next.place));
      clearTimeout(idle.current);
      idle.current = setTimeout(close, IDLE_MS);
      const { recipe, place } = next;
      if (before?.recipe.id !== recipe.id || before.place.page !== place.page) {
        changedAt.current = Date.now();
        receiver.current?.setStatusText(
          `${recipe.title}: ${describePlace(place.page, recipe.steps.length)}`
        );
      }
      report();
    },
    [close, report]
  );

  /** Ignores the second half of a double tap, which lands on a new screen */
  const tap = useCallback(
    (change: (now: Showing) => Place | null) => {
      const now = showingRef.current;
      if (!now || Date.now() - changedAt.current < SETTLE_MS) return;
      const place = change(now);
      if (place) commit({ ...now, place });
      else close();
    },
    [close, commit]
  );

  const move = useCallback(
    (by: 1 | -1) => tap(({ place, recipe }) => movePlace(place, by, recipe, Date.now())),
    [tap]
  );

  const onMessage = useCallback(
    (message: ToDisplay) => {
      switch (message.type) {
        case 'show': {
          const { recipe, fresh } = message;
          const now = showingRef.current;
          const place = openPlace(
            now?.place ?? readPlace(readStorage(PLACE_KEY)),
            recipe,
            Date.now(),
            fresh
          );
          commit({ recipe, place });
          if (now?.recipe.id !== recipe.id) receiver.current?.keepTouch(recipe.title);
          break;
        }
        case 'next':
          move(1);
          break;
        case 'back':
          move(-1);
          break;
        case 'stop':
          close();
          break;
        case 'status':
          report();
          break;
      }
    },
    [close, commit, move, report]
  );

  // Google's code can only be started once, and React's development mode
  // runs effects twice
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void startReceiver(onMessage).then((r) => {
      receiver.current = r;
      report();
    });
  }, [onMessage, report]);

  return {
    recipe: showing?.recipe ?? null,
    page: showing?.place.page ?? 0,
    checked: showing?.place.checked ?? [],
    next: () => move(1),
    back: () => move(-1),
    toggle: (id: string) => tap(({ place }) => toggleChecked(place, id, Date.now())),
    stopCooking: () => tap(() => null),
  };
}
