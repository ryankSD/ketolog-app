import { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  createDateForLocalKey,
  getLast7DayOptions,
  getUtcOffsetSeconds,
  inferMealTypeForDate,
  toLocalDateKey,
  type DayOption,
} from '@/lib/client-utils';
import type {
  FavoriteFoodItem,
  MealType,
  NutritionLogEntry,
  ParsedFoodItem,
} from '@/lib/types';
import type { Auth } from './use-auth';

export type MealFilter = 'ALL' | MealType;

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

/** The last 7 days of Google Health entries, and the day being viewed. */
export function useFoodLog(
  auth: Auth,
  setError: (message: string | null) => void
) {
  const { markHealthExpired, clearHealthExpired } = auth;
  const { authenticated, driveConnected } = auth.status;

  const [entries, setEntries] = useState<NutritionLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [quickLoggingId, setQuickLoggingId] = useState<string | null>(null);

  const [dayOptions, setDayOptions] = useState<DayOption[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [mealFilter, setMealFilter] = useState<MealFilter>('ALL');

  // Set after mount so server and browser time zones can't disagree
  useEffect(() => {
    const days = getLast7DayOptions();
    setDayOptions(days);
    setSelectedDateKey(days[days.length - 1]?.key || toLocalDateKey(new Date()));
  }, []);

  const reload = useCallback(async (): Promise<NutritionLogEntry[] | null> => {
    setLoading(true);
    setError(null);
    const result = await api.listNutritionLogs();
    setLoading(false);

    if (!result.ok) {
      if (result.status === 401) {
        markHealthExpired(result.error);
      } else {
        setError(
          api.describeFailure(
            result,
            'Failed to load Google Health logs',
            'Network error while loading Google Health logs.'
          )
        );
      }
      return null;
    }

    clearHealthExpired();
    setEntries(result.data);
    return result.data;
  }, [clearHealthExpired, markHealthExpired, setError]);

  /** Background copy of a day's totals to the history sheet. Never blocks logging. */
  const syncDay = useCallback(
    (dateKey: string, allEntries: NutritionLogEntry[]) => {
      if (!driveConnected || !dateKey) return;
      const dayEntries = allEntries.filter(
        (e) => toLocalDateKey(e.timestamp) === dateKey
      );
      void api.patchHistoryDay(dateKey, sumDay(dayEntries));
    },
    [driveConnected]
  );

  /** Reloads after a save, then updates the history sheet for the days touched. */
  const refreshAfterSave = useCallback(
    async (timestamps: string[]) => {
      const loaded = await reload();
      if (!loaded) return;
      for (const key of new Set(timestamps.map((t) => toLocalDateKey(t)))) {
        syncDay(key, loaded);
      }
    },
    [reload, syncDay]
  );

  const quickLog = useCallback(
    async (fav: FavoriteFoodItem) => {
      if (!authenticated) {
        setError(
          'Connect your Google account first to log favorites to Google Health.'
        );
        return;
      }

      setQuickLoggingId(fav.id);
      setError(null);

      const when = createDateForLocalKey(selectedDateKey);
      const item: ParsedFoodItem = {
        foodDisplayName: fav.foodDisplayName,
        timestamp: when.toISOString(),
        utcOffsetSeconds: getUtcOffsetSeconds(when),
        mealType: fav.mealType || inferMealTypeForDate(when),
        calories: fav.calories,
        totalFatGrams: fav.totalFatGrams,
        proteinGrams: fav.proteinGrams,
        totalCarbsGrams: fav.totalCarbsGrams,
        dietaryFiberGrams: fav.dietaryFiberGrams,
        sugarAlcoholsGrams: fav.sugarAlcoholsGrams,
        netCarbsGrams: fav.netCarbsGrams,
      };

      const result = await api.createNutritionLogs([item]);
      if (result.ok) {
        await refreshAfterSave([item.timestamp]);
      } else if (result.status === 401) {
        markHealthExpired(result.error);
      } else {
        setError(
          api.describeFailure(
            result,
            'Failed to quick-log favorite',
            'Network error while quick-logging favorite.'
          )
        );
      }
      setQuickLoggingId(null);
    },
    [authenticated, markHealthExpired, refreshAfterSave, selectedDateKey, setError]
  );

  const remove = async (entry: NutritionLogEntry) => {
    if (!entry.name) return;
    setDeletingName(entry.name);
    setError(null);

    const result = await api.deleteNutritionLog(entry.name);
    if (result.ok) {
      const next = entries.filter((item) => item.name !== entry.name);
      setEntries(next);
      syncDay(toLocalDateKey(entry.timestamp), next);
    } else if (result.status === 401) {
      markHealthExpired(result.error);
    } else {
      setError(
        api.describeFailure(
          result,
          'Failed to delete entry',
          'Network error while deleting entry.'
        )
      );
    }
    setDeletingName(null);
  };

  const clear = useCallback(() => setEntries([]), []);

  const selectDay = useCallback((key: string) => {
    setSelectedDateKey(key);
    setMealFilter('ALL');
  }, []);

  const selectToday = useCallback(() => {
    const today = dayOptions[dayOptions.length - 1];
    if (today) setSelectedDateKey(today.key);
  }, [dayOptions]);

  const { dayEntries, daysWithEntries, otherDaysCount } = useMemo(() => {
    const activeKey = selectedDateKey || toLocalDateKey(new Date());
    const forDay: NutritionLogEntry[] = [];
    const days = new Set<string>();
    let others = 0;
    for (const entry of entries) {
      const key = toLocalDateKey(entry.timestamp);
      days.add(key);
      if (key === activeKey) forDay.push(entry);
      else others += 1;
    }
    return { dayEntries: forDay, daysWithEntries: days, otherDaysCount: others };
  }, [entries, selectedDateKey]);

  const consumed = useMemo(() => {
    const totals = sumDay(dayEntries);
    return {
      calories: totals.caloriesIn,
      fatGrams: totals.fatGrams,
      proteinGrams: totals.proteinGrams,
      netCarbsGrams: totals.netCarbsGrams,
    };
  }, [dayEntries]);

  const selectedDay = useMemo(
    () => dayOptions.find((d) => d.key === selectedDateKey),
    [dayOptions, selectedDateKey]
  );

  return {
    entries,
    loading,
    deletingName,
    quickLoggingId,
    dayOptions,
    selectedDateKey,
    selectedDay,
    mealFilter,
    dayEntries,
    daysWithEntries,
    otherDaysCount,
    consumed,
    setMealFilter,
    selectDay,
    selectToday,
    reload,
    refreshAfterSave,
    quickLog,
    remove,
    clear,
  };
}

export type FoodLog = ReturnType<typeof useFoodLog>;
