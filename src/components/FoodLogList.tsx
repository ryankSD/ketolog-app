'use client';

import {
  Clock,
  Loader2,
  LogIn,
  Pencil,
  Sparkles,
  Star,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  formatEntryTime,
  formatNumber,
  makeFavoriteKey,
  type DayOption,
} from '@/lib/client-utils';
import { parseSugarAlcoholTag } from '@/lib/nutrition';
import type { MealType, NutritionLogEntry } from '@/lib/types';

export type MealFilter = 'ALL' | MealType;

interface FoodLogListProps {
  entries: NutritionLogEntry[];
  dayOptions: DayOption[];
  selectedDateKey: string;
  daysWithEntries: Set<string>;
  onSelectDateKey: (key: string) => void;
  mealFilter: MealFilter;
  onSelectMealFilter: (filter: MealFilter) => void;
  historyContextCount: number;
  authenticated: boolean;
  authConfigured: boolean;
  loading: boolean;
  deletingName: string | null;
  favoriteKeys: Set<string>;
  onToggleFavorite: (entry: NutritionLogEntry) => void;
  onEdit: (entry: NutritionLogEntry) => void;
  onDelete: (entry: NutritionLogEntry) => void;
  onExampleSelect: (text: string) => void;
}

const EXAMPLE_PROMPTS = [
  '3 scrambled eggs in butter with 1oz cheddar at 8:30am',
  'Quest peanut butter keto bar (21g carbs, 14g fiber, 4g erythritol)',
  "1/3 of yesterday's chili for lunch at noon",
];

const MEAL_FILTERS: Array<{ value: MealFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'DINNER', label: 'Dinner' },
  { value: 'SNACK', label: 'Snack' },
];

const MEAL_BADGE_STYLES: Record<string, string> = {
  BREAKFAST: 'bg-amber-500/10 text-amber-300 border-amber-500/20',
  LUNCH: 'bg-sky-500/10 text-sky-300 border-sky-500/20',
  DINNER: 'bg-violet-500/10 text-violet-300 border-violet-500/20',
  SNACK: 'bg-zinc-800 text-zinc-300 border-zinc-700',
};

export function FoodLogList({
  entries,
  dayOptions,
  selectedDateKey,
  daysWithEntries,
  onSelectDateKey,
  mealFilter,
  onSelectMealFilter,
  historyContextCount,
  authenticated,
  authConfigured,
  loading,
  deletingName,
  favoriteKeys,
  onToggleFavorite,
  onEdit,
  onDelete,
  onExampleSelect,
}: FoodLogListProps) {
  if (!authenticated && !loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <Utensils className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-zinc-100">
            Connect Google Health to Sync Logs
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            KetoLog stores your food logs directly in Google Health API v4 with
            zero external database. Sign in with Google to load your last 7 days
            of entries and log meals conversationally.
          </p>
          {!authConfigured ? (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Add <code className="font-mono">GOOGLE_CLIENT_ID</code>,{' '}
              <code className="font-mono">GOOGLE_CLIENT_SECRET</code>, and{' '}
              <code className="font-mono">SESSION_SECRET</code> to{' '}
              <code className="font-mono">.env.local</code> to enable Google
              OAuth.
            </p>
          ) : (
            <a
              href="/api/auth/login"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98]"
            >
              <LogIn className="h-4 w-4" />
              Connect Google
            </a>
          )}
        </div>
      </div>
    );
  }

  const selectedDay = dayOptions.find((d) => d.key === selectedDateKey);
  const headingLabel = selectedDay?.fullLabel ?? "Today's Food Log";

  const mealCounts: Record<MealFilter, number> = {
    ALL: entries.length,
    BREAKFAST: 0,
    LUNCH: 0,
    DINNER: 0,
    SNACK: 0,
  };
  for (const e of entries) {
    if (e.mealType in mealCounts) {
      mealCounts[e.mealType] += 1;
    }
  }

  const visibleEntries =
    mealFilter === 'ALL'
      ? entries
      : entries.filter((entry) => entry.mealType === mealFilter);

  return (
    <section
      aria-label="Food log history"
      className="mx-auto max-w-2xl px-3 py-3 sm:px-4"
    >
      {/* 7-Day History Switcher */}
      {dayOptions.length > 0 && (
        <div
          role="tablist"
          aria-label="Last 7 days"
          className="mb-3 grid grid-cols-7 gap-1"
        >
          {dayOptions.map((day) => {
            const isSelected = day.key === selectedDateKey;
            const hasEntries = daysWithEntries.has(day.key);

            return (
              <button
                key={day.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectDateKey(day.key)}
                className={`flex flex-col items-center rounded-xl border py-1.5 transition active:scale-[0.97] ${
                  isSelected
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                    : 'border-zinc-800/80 bg-zinc-900/50 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <span className="text-[10px] font-medium uppercase tracking-wide">
                  {day.isToday ? 'Today' : day.weekday}
                </span>
                <span
                  className={`mt-0.5 text-xs font-bold tabular-nums ${
                    isSelected ? 'text-sky-100' : 'text-zinc-300'
                  }`}
                >
                  {day.dayNum}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-1 w-1 rounded-full ${
                    hasEntries
                      ? isSelected
                        ? 'bg-sky-300'
                        : 'bg-sky-500/70'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Day Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight text-zinc-200">
            {headingLabel}
          </h2>
          <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-medium tabular-nums text-zinc-400">
            {visibleEntries.length}
          </span>
        </div>
        {historyContextCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[11px] text-zinc-400">
            <Sparkles className="h-3 w-3 text-sky-400" />
            {historyContextCount} in 7-day recall
          </span>
        )}
      </div>

      {/* Meal Type Filter Pills */}
      <div
        role="group"
        aria-label="Filter by meal type"
        className="mb-3 flex flex-wrap items-center gap-1.5"
      >
        {MEAL_FILTERS.map((opt) => {
          const active = mealFilter === opt.value;
          const count = mealCounts[opt.value];
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectMealFilter(opt.value)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition active:scale-[0.97] ${
                active
                  ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                  : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
              }`}
            >
              <span>{opt.label}</span>
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-sky-500/30 text-sky-100'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading && entries.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl border border-zinc-800/70 bg-zinc-900/50"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-5 text-center">
          <p className="text-sm font-medium text-zinc-300">
            {selectedDay?.isToday
              ? 'Nothing logged yet today'
              : `No meals logged on ${selectedDay?.fullLabel ?? 'this day'}`}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {selectedDay?.isToday
              ? "Type a meal, snap a label/plate, or reference leftovers below."
              : 'Use Manual Log in Favorites & Quick Add or chat below to add an entry.'}
          </p>
          {selectedDay?.isToday && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onExampleSelect(prompt)}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-left text-xs text-zinc-300 transition hover:border-sky-500/40 hover:text-sky-300 active:scale-[0.98]"
                >
                  &ldquo;{prompt}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-5 text-center">
          <p className="text-sm font-medium text-zinc-300">
            No {mealFilter.toLowerCase()} entries logged
          </p>
          <button
            type="button"
            onClick={() => onSelectMealFilter('ALL')}
            className="mt-2.5 inline-flex items-center rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25"
          >
            Show all meals ({entries.length})
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleEntries.map((entry) => {
            // Defensively strip [SA:Xg] from display
            const { displayName } = parseSugarAlcoholTag(entry.foodDisplayName);
            const isDeleting = deletingName === entry.name;
            const badgeClass =
              MEAL_BADGE_STYLES[entry.mealType] || MEAL_BADGE_STYLES.SNACK;

            return (
              <li
                key={entry.name || entry.id}
                className="group rounded-xl border border-zinc-800/80 bg-zinc-900/70 p-3 transition hover:border-zinc-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-zinc-400">
                        <Clock className="h-3 w-3 text-zinc-500" />
                        {formatEntryTime(entry.timestamp)}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${badgeClass}`}
                      >
                        {entry.mealType}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-sm font-medium text-zinc-100">
                      {displayName}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                      <span className="text-zinc-300">
                        <strong className="font-semibold text-zinc-100">
                          {formatNumber(entry.calories)}
                        </strong>{' '}
                        kcal
                      </span>
                      <span className="text-zinc-300">
                        <strong className="font-semibold text-zinc-100">
                          {formatNumber(entry.totalFatGrams)}g
                        </strong>{' '}
                        fat
                      </span>
                      <span className="text-zinc-300">
                        <strong className="font-semibold text-zinc-100">
                          {formatNumber(entry.proteinGrams)}g
                        </strong>{' '}
                        protein
                      </span>
                      <span className="text-sky-400">
                        <strong className="font-semibold">
                          {formatNumber(entry.netCarbsGrams)}g
                        </strong>{' '}
                        net carbs
                      </span>
                      {(entry.dietaryFiberGrams > 0 ||
                        entry.sugarAlcoholsGrams > 0) && (
                        <span className="text-[11px] text-zinc-500">
                          ({formatNumber(entry.totalCarbsGrams)}g total
                          {entry.dietaryFiberGrams > 0
                            ? ` − ${formatNumber(entry.dietaryFiberGrams)}g fiber`
                            : ''}
                          {entry.sugarAlcoholsGrams > 0
                            ? ` − ${formatNumber(entry.sugarAlcoholsGrams)}g SA`
                            : ''}
                          )
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {(() => {
                      const isFav = favoriteKeys.has(makeFavoriteKey(displayName));
                      return (
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(entry)}
                          disabled={isDeleting}
                          title={
                            isFav ? 'Remove from favorites' : 'Save to favorites'
                          }
                          aria-label={
                            isFav
                              ? `Remove ${displayName} from favorites`
                              : `Save ${displayName} to favorites`
                          }
                          className={`rounded-lg p-2 transition disabled:opacity-40 ${
                            isFav
                              ? 'text-sky-400 hover:bg-sky-500/15'
                              : 'text-zinc-400 hover:bg-zinc-800 hover:text-sky-300'
                          }`}
                        >
                          <Star
                            className={`h-4 w-4 ${isFav ? 'fill-sky-400' : ''}`}
                          />
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => onEdit(entry)}
                      disabled={isDeleting}
                      aria-label={`Edit ${displayName}`}
                      className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(entry)}
                      disabled={isDeleting}
                      aria-label={`Delete ${displayName}`}
                      className="rounded-lg p-2 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40"
                    >
                      {isDeleting ? (
                        <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
