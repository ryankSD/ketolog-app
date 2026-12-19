import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  favoriteToFoodItem,
  getLast7DayOptions,
  getUtcOffsetSeconds,
  makeFavoriteKey,
  toLocalDateKey,
  type DayOption,
} from '@/lib/client-utils';
import { sumMacros, type MacroTotals } from '@/lib/macros';
import {
  MEAL_LABELS,
  type FavoriteFoodItem,
  type NutritionLogEntry,
  type ParsedFoodItem,
} from '@/lib/types';
import type { Auth } from './use-auth';
import type { ShowToast } from './use-toast';

const round1 = (n: number) => Math.round(n * 10) / 10;

function sumDay(entries: NutritionLogEntry[]): api.DayNutritionTotals {
  return entries.reduce<api.DayNutritionTotals>(
    (acc, e) => ({
      caloriesIn: acc.caloriesIn + e.calories,
      fatGrams: round1(acc.fatGrams + e.totalFatGrams),
      proteinGrams: round1(acc.proteinGrams + e.proteinGrams),
      totalCarbsGrams: round1(acc.totalCarbsGrams + e.totalCarbsGrams),
      fiberGrams: round1(acc.fiberGrams + e.dietaryFiberGrams),
      sugarAlcoholsGrams: round1(acc.sugarAlcoholsGrams + e.sugarAlcoholsGrams),
      netCarbsGrams: round1(acc.netCarbsGrams + e.netCarbsGrams),
    }),
    {
      caloriesIn: 0,
      fatGrams: 0,
      proteinGrams: 0,
      totalCarbsGrams: 0,
      fiberGrams: 0,
      sugarAlcoholsGrams: 0,
      netCarbsGrams: 0,
    }
  );
}

/** A change that showed on screen and then could not be saved. */
export interface UnsavedChange {
  /** "Beef chili wasn't saved." */
  problem: string;
  /** Why, or empty when the reconnect notice already says it */
  reason: string;
}

/** Entries still being saved have no resource name yet. */
const entryKey = (e: NutritionLogEntry) => e.name || e.id;

const wait = (ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Whether a listed entry could be the one just created from `item`. */
function isSameFood(entry: NutritionLogEntry, item: ParsedFoodItem): boolean {
  return (
    makeFavoriteKey(entry.foodDisplayName) ===
      makeFavoriteKey(item.foodDisplayName) &&
    entry.mealType === item.mealType &&
    entry.calories === item.calories &&
    Math.abs(Date.parse(entry.timestamp) - Date.parse(item.timestamp)) < 1000
  );
}

/** The last 7 days of Google Health entries, and the day being viewed. */
export function useFoodLog(
  auth: Auth,
  setError: (message: string | null) => void,
  showToast: ShowToast,
  dismissToast: (id?: number) => void
) {
  const { markHealthExpired, clearHealthExpired } = auth;
  const { authenticated, driveConnected } = auth.status;

  const [entries, setEntries] = useState<NutritionLogEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  // Changes show at once and are saved behind: new entries wait in `pending`,
  // and entries being deleted are in `hidden` by key
  const [pending, setPending] = useState<NutritionLogEntry[]>([]);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  // Kept until dismissed, so one failure can't hide another
  const [unsaved, setUnsaved] = useState<UnsavedChange[]>([]);

  const [dayOptions, setDayOptions] = useState<DayOption[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState('');

  // Refs, because Undo runs long after the render that created it
  const entriesRef = useRef<NutritionLogEntry[]>([]);
  const hiddenRef = useRef<ReadonlySet<string>>(hidden);
  const nextPendingId = useRef(1);

  const commit = useCallback((next: NutritionLogEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
  }, []);

  const setEntryHidden = useCallback((key: string, isHidden: boolean) => {
    const next = new Set(hiddenRef.current);
    if (isHidden) next.add(key);
    else next.delete(key);
    hiddenRef.current = next;
    setHidden(next);
  }, []);

  // Set after mount so server and browser time zones can't disagree, and again
  // on coming back to an app left open past midnight
  const todayRef = useRef('');
  useEffect(() => {
    const refreshDays = () => {
      const today = toLocalDateKey(new Date());
      const previousToday = todayRef.current;
      if (today === previousToday) return;
      todayRef.current = today;

      const days = getLast7DayOptions();
      setDayOptions(days);
      setSelectedDateKey((selected) =>
        selected !== previousToday && days.some((d) => d.key === selected)
          ? selected
          : today
      );
    };

    refreshDays();
    document.addEventListener('visibilitychange', refreshDays);
    window.addEventListener('focus', refreshDays);
    return () => {
      document.removeEventListener('visibilitychange', refreshDays);
      window.removeEventListener('focus', refreshDays);
    };
  }, []);

  /**
   * Runs changes and reloads one at a time, so a slow reload can't bring back
   * a deleted entry and each new entry can be told apart from the others.
   */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task);
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  const reportFailure = useCallback(
    (failure: api.ApiFailure, fallback: string, networkMessage: string) => {
      if (failure.status === 401) {
        markHealthExpired(failure.error);
      } else {
        setError(api.describeFailure(failure, fallback, networkMessage));
      }
    },
    [markHealthExpired, setError]
  );

  const addUnsaved = useCallback((problem: string, reason: string) => {
    setUnsaved((prev) => [...prev, { problem, reason }]);
  }, []);

  const dismissUnsaved = useCallback(() => setUnsaved([]), []);

  /** Says which change to the log didn't happen, and why. */
  const reportUnsaved = useCallback(
    (failure: api.ApiFailure, problem: string) => {
      if (failure.status === 401) {
        markHealthExpired(failure.error);
        addUnsaved(problem, '');
      } else {
        addUnsaved(
          problem,
          api.describeFailure(
            failure,
            'Google Health returned an error',
            'Check your connection and try again.'
          )
        );
      }
    },
    [addUnsaved, markHealthExpired]
  );

  const fetchEntries = useCallback(async (): Promise<
    NutritionLogEntry[] | null
  > => {
    const result = await api.listNutritionLogs();
    if (!result.ok) {
      reportFailure(
        result,
        'Failed to load Google Health logs',
        'Network error while loading Google Health logs.'
      );
      return null;
    }
    clearHealthExpired();
    return result.data;
  }, [clearHealthExpired, reportFailure]);

  /**
   * Loads the log again. Resolves false if it could not. Leaves any message
   * showing, since the first load runs just after one about signing in.
   */
  const reload = useCallback(
    () =>
      enqueue(async () => {
        setLoading(true);
        const next = await fetchEntries();
        setLoading(false);
        if (!next) return false;
        commit(next);
        setLoaded(true);
        return true;
      }),
    [commit, enqueue, fetchEntries]
  );

  /**
   * Background copy of a day's totals to the history sheet. Never blocks
   * logging. Sent in order: each update rewrites the sheet, so an older one
   * finishing last would undo the newer. Skips days before the ones loaded,
   * whose totals aren't known here.
   */
  const historyQueue = useRef<Promise<unknown>>(Promise.resolve());
  const syncDay = useCallback(
    (dateKey: string) => {
      if (!driveConnected || !dateKey) return;
      if (dateKey < getLast7DayOptions()[0].key) return;
      const totals = sumDay(
        entriesRef.current.filter((e) => toLocalDateKey(e.timestamp) === dateKey)
      );
      historyQueue.current = historyQueue.current.then(() =>
        api.patchHistoryDay(dateKey, totals)
      );
    },
    [driveConnected]
  );

  /** Reloads after a save, then updates the history sheet for the days touched. */
  const refreshAfterSave = useCallback(
    async (timestamps: string[]) => {
      setError(null);
      if (!(await reload())) return;
      for (const key of new Set(timestamps.map((t) => toLocalDateKey(t)))) {
        syncDay(key);
      }
    },
    [reload, setError, syncDay]
  );

  /**
   * Finds the entry that was just created and returns it with the updated log.
   * Google Health may not name it in the reply, so this looks for the one that
   * wasn't in the log before.
   */
  const findCreated = useCallback(
    async (
      placeholder: NutritionLogEntry,
      createdName: string,
      knownNames: Set<string>
    ): Promise<{ log: NutritionLogEntry[]; entry: NutritionLogEntry }> => {
      let latest: NutritionLogEntry[] | null = null;
      for (const delay of [0, 700, 1500]) {
        if (delay) await wait(delay);
        latest = await fetchEntries();
        if (!latest) break;
        const matches = latest.filter((e) =>
          createdName
            ? e.name === createdName
            : !knownNames.has(e.name) && isSameFood(e, placeholder)
        );
        if (matches.length === 1) return { log: latest, entry: matches[0] };
        // Never guess between two: Undo must not delete the wrong entry
        if (matches.length > 1) return { log: latest, entry: placeholder };
      }
      // Saved, but the log couldn't be read or doesn't show it yet
      const entry = { ...placeholder, name: createdName };
      return { log: [...(latest ?? entriesRef.current), entry], entry };
    },
    [fetchEntries]
  );

  /**
   * Adds one entry, showing it before it is saved. Resolves to the saved
   * entry; its `name` is empty if it was saved but could not be identified.
   * Resolves to null if it was not saved.
   */
  const addEntry = useCallback(
    (item: ParsedFoodItem, problem: string) => {
      const id = `pending-${nextPendingId.current++}`;
      const placeholder: NutritionLogEntry = {
        ...item,
        id,
        name: '',
        rawFoodDisplayName: item.foodDisplayName,
      };
      const stopWaiting = () =>
        setPending((prev) => prev.filter((e) => e.id !== id));
      setPending((prev) => [...prev, placeholder]);
      setError(null);

      const saved = enqueue(async (): Promise<NutritionLogEntry | null> => {
        const knownNames = new Set(entriesRef.current.map((e) => e.name));
        const result = await api.createNutritionLogs([item]);
        if (!result.ok) {
          stopWaiting();
          reportUnsaved(result, problem);
          return null;
        }

        const { log, entry } = await findCreated(
          placeholder,
          result.data[0]?.name ?? '',
          knownNames
        );
        // Undo was tapped while this was saving: keep it out of sight
        if (hiddenRef.current.has(id)) setEntryHidden(entryKey(entry), true);
        commit(log);
        stopWaiting();
        syncDay(toLocalDateKey(item.timestamp));
        return entry;
      });

      return { id, saved };
    },
    [
      commit,
      enqueue,
      findCreated,
      reportUnsaved,
      setEntryHidden,
      setError,
      syncDay,
    ]
  );

  /** Deletes one entry. Resolves false, and shows it again, if that failed. */
  const deleteEntry = useCallback(
    (entry: NutritionLogEntry, problem: string) => {
      setEntryHidden(entry.name, true);
      setError(null);
      return enqueue(async () => {
        const result = await api.deleteNutritionLog(entry.name);
        if (result.ok) {
          commit(entriesRef.current.filter((e) => e.name !== entry.name));
          syncDay(toLocalDateKey(entry.timestamp));
        } else {
          reportUnsaved(result, problem);
        }
        setEntryHidden(entry.name, false);
        return result.ok;
      });
    },
    [commit, enqueue, reportUnsaved, setEntryHidden, setError, syncDay]
  );

  /**
   * Logs one item, showing it at once. `undo` deletes it again, once saved.
   * The saved entry is null if it wasn't saved, which is already reported.
   */
  const logItem = useCallback(
    (item: ParsedFoodItem) => {
      const { id, saved } = addEntry(
        item,
        `${item.foodDisplayName} wasn’t saved.`
      );
      const undo = async () => {
        setEntryHidden(id, true);
        const entry = await saved;
        if (entry?.name) {
          await deleteEntry(
            entry,
            `Couldn’t undo. ${item.foodDisplayName} is still in your log.`
          );
        } else if (entry) {
          addUnsaved(
            `Couldn’t undo. ${item.foodDisplayName} is in your log.`,
            'Tap Sync, then delete it there.'
          );
        }
        setEntryHidden(id, false);
      };
      return { saved, undo };
    },
    [addEntry, addUnsaved, deleteEntry, setEntryHidden]
  );

  // A second tap on the same favorite before the first is saved is a slip
  const savingFavorites = useRef(new Set<string>());

  const quickLog = useCallback(
    (fav: FavoriteFoodItem) => {
      if (!authenticated) {
        setError(
          'Connect your Google account first to log favorites to Google Health.'
        );
        return;
      }
      if (savingFavorites.current.has(fav.id)) return;
      savingFavorites.current.add(fav.id);

      const item = favoriteToFoodItem(fav, selectedDateKey);
      const { saved, undo } = logItem(item);
      void saved.finally(() => savingFavorites.current.delete(fav.id));

      const toastId = showToast(
        `Added to ${MEAL_LABELS[item.mealType].toLowerCase()}`,
        () => void undo()
      );
      void saved.then((entry) => {
        if (!entry) dismissToast(toastId);
      });
    },
    [
      authenticated,
      dismissToast,
      logItem,
      selectedDateKey,
      setError,
      showToast,
    ]
  );

  const remove = useCallback(
    (entry: NutritionLogEntry) => {
      if (!entry.name) return;
      const removed = deleteEntry(
        entry,
        `${entry.foodDisplayName} wasn’t deleted.`
      );

      const undo = async () => {
        if (!(await removed)) return;
        const { name: _name, id: _id, rawFoodDisplayName: _raw, ...item } = entry;
        addEntry(
          {
            ...item,
            utcOffsetSeconds:
              entry.utcOffsetSeconds ??
              getUtcOffsetSeconds(new Date(entry.timestamp)),
          },
          `Couldn’t undo. ${entry.foodDisplayName} is still deleted.`
        );
      };

      const toastId = showToast('Deleted', () => void undo());
      void removed.then((ok) => {
        if (!ok) dismissToast(toastId);
      });
    },
    [addEntry, deleteEntry, dismissToast, showToast]
  );

  const clear = useCallback(() => {
    commit([]);
    setLoaded(false);
    dismissUnsaved();
  }, [commit, dismissUnsaved]);

  const { dayEntries, dayTotals } = useMemo(() => {
    const activeKey = selectedDateKey || toLocalDateKey(new Date());
    const byDay = new Map<string, NutritionLogEntry[]>();
    for (const entry of [...entries, ...pending]) {
      if (hidden.has(entryKey(entry))) continue;
      const key = toLocalDateKey(entry.timestamp);
      byDay.set(key, [...(byDay.get(key) ?? []), entry]);
    }
    const totals = new Map<string, MacroTotals>();
    for (const [key, list] of byDay) totals.set(key, sumMacros(list));
    return { dayEntries: byDay.get(activeKey) ?? [], dayTotals: totals };
  }, [entries, pending, hidden, selectedDateKey]);

  const consumed = useMemo(() => sumMacros(dayEntries), [dayEntries]);

  const selectedDay = useMemo(
    () => dayOptions.find((d) => d.key === selectedDateKey),
    [dayOptions, selectedDateKey]
  );

  return {
    entries,
    /** False until the log has loaded once; totals mean nothing before that */
    loaded,
    loading,
    dayOptions,
    selectedDateKey,
    selectedDay,
    dayEntries,
    /** Totals for each day that has entries */
    dayTotals,
    consumed,
    /** Changes that could not be saved, oldest first, until dismissed */
    unsaved,
    dismissUnsaved,
    selectDay: setSelectedDateKey,
    reload,
    refreshAfterSave,
    logItem,
    quickLog,
    remove,
    clear,
  };
}

export type FoodLog = ReturnType<typeof useFoodLog>;
