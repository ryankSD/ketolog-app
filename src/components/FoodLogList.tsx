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
import type { MealFilter } from '@/hooks/use-food-log';
import { LOGIN_URLS } from '@/lib/api-client';
import {
  formatEntryTime,
  formatNumber,
  makeFavoriteKey,
  type DayOption,
} from '@/lib/client-utils';
import { parseSugarAlcoholTag } from '@/lib/nutrition';
import type { NutritionLogEntry } from '@/lib/types';
import { Button, ButtonLink, IconButton } from './ui/button';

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
  BREAKFAST: 'bg-warning/10 text-warning-ink border-warning/20',
  LUNCH: 'bg-accent/10 text-accent-ink border-accent/20',
  DINNER: 'bg-meal-dinner/10 text-meal-dinner border-meal-dinner/20',
  SNACK: 'bg-raised text-ink-soft border-line-strong',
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
        <div className="rounded-2xl border border-line bg-surface/60 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent-bright">
            <Utensils className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-ink">
            Connect Google Health to Sync Logs
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            KetoLog stores your food logs directly in Google Health API v4 with
            zero external database. Sign in with Google to load your last 7 days
            of entries and log meals conversationally.
          </p>
          {!authConfigured ? (
            <p className="mt-4 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning-ink">
              Add <code className="font-mono">GOOGLE_CLIENT_ID</code>,{' '}
              <code className="font-mono">GOOGLE_CLIENT_SECRET</code>, and{' '}
              <code className="font-mono">SESSION_SECRET</code> to{' '}
              <code className="font-mono">.env.local</code> to enable Google
              OAuth.
            </p>
          ) : (
            <ButtonLink href={LOGIN_URLS.health} className="mt-5">
              <LogIn className="h-4 w-4" />
              Connect Google
            </ButtonLink>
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
                    ? 'border-accent/60 bg-accent/15 text-accent-ink'
                    : 'border-line/80 bg-surface/50 text-ink-muted hover:border-line-strong hover:text-ink'
                }`}
              >
                <span className="text-caption font-medium uppercase tracking-wide">
                  {day.isToday ? 'Today' : day.weekday}
                </span>
                <span
                  className={`mt-0.5 text-xs font-bold tabular-nums ${
                    isSelected ? 'text-accent-ink' : 'text-ink-soft'
                  }`}
                >
                  {day.dayNum}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-1 w-1 rounded-full ${
                    hasEntries
                      ? isSelected
                        ? 'bg-accent-bright'
                        : 'bg-accent/70'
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
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            {headingLabel}
          </h2>
          <span className="rounded-full bg-raised px-2 py-0.5 text-caption font-medium tabular-nums text-ink-muted">
            {visibleEntries.length}
          </span>
        </div>
        {historyContextCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 text-caption text-ink-muted">
            <Sparkles className="h-3 w-3 text-accent-bright" />
            {historyContextCount} in 7-day recall
          </span>
        )}
      </div>

      {/* Meal Type Filter Pills */}
      <div
        role="group"
        aria-label="Filter by meal type"
        className="-mx-3 mb-3 flex items-center gap-1 overflow-x-auto px-3 [scrollbar-width:none]"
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
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition active:scale-[0.97] ${
                active
                  ? 'border-accent/50 bg-accent/20 text-accent-ink'
                  : 'border-line bg-surface/70 text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              <span>{opt.label}</span>
              {count > 0 && (
                <span
                  className={`rounded-full px-1.5 text-caption font-semibold tabular-nums ${
                    active
                      ? 'bg-accent/30 text-accent-ink'
                      : 'bg-raised text-ink-muted'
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
              className="h-20 animate-pulse rounded-xl border border-line/70 bg-surface/50"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/30 p-5 text-center">
          <p className="text-sm font-medium text-ink-soft">
            {selectedDay?.isToday
              ? 'Nothing logged yet today'
              : `No meals logged on ${selectedDay?.fullLabel ?? 'this day'}`}
          </p>
          <p className="mt-1 text-xs text-ink-subtle">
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
                  className="min-h-11 rounded-xl border border-line bg-surface/90 px-3 py-1.5 text-left text-xs text-ink-soft transition hover:border-accent/40 hover:text-accent-ink active:scale-[0.98]"
                >
                  &ldquo;{prompt}&rdquo;
                </button>
              ))}
            </div>
          )}
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface/30 p-5 text-center">
          <p className="text-sm font-medium text-ink-soft">
            No {mealFilter.toLowerCase()} entries logged
          </p>
          <Button
            variant="soft"
            size="sm"
            className="mt-2.5"
            onClick={() => onSelectMealFilter('ALL')}
          >
            Show all meals ({entries.length})
          </Button>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleEntries.map((entry) => {
            // Defensively strip [SA:Xg] from display
            const { displayName } = parseSugarAlcoholTag(entry.foodDisplayName);
            const isDeleting = deletingName === entry.name;
            const isFavorite = favoriteKeys.has(makeFavoriteKey(displayName));
            const badgeClass =
              MEAL_BADGE_STYLES[entry.mealType] || MEAL_BADGE_STYLES.SNACK;

            return (
              <li
                key={entry.name || entry.id}
                className="group rounded-xl border border-line/80 bg-surface/70 p-3 transition hover:border-line-strong"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-caption font-medium tabular-nums text-ink-muted">
                        <Clock className="h-3 w-3 text-ink-subtle" />
                        {formatEntryTime(entry.timestamp)}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-caption font-semibold uppercase tracking-wide ${badgeClass}`}
                      >
                        {entry.mealType}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-sm font-medium text-ink">
                      {displayName}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                      <span className="text-ink-soft">
                        <strong className="font-semibold text-ink">
                          {formatNumber(entry.calories)}
                        </strong>{' '}
                        kcal
                      </span>
                      <span className="text-ink-soft">
                        <strong className="font-semibold text-ink">
                          {formatNumber(entry.totalFatGrams)}g
                        </strong>{' '}
                        fat
                      </span>
                      <span className="text-ink-soft">
                        <strong className="font-semibold text-ink">
                          {formatNumber(entry.proteinGrams)}g
                        </strong>{' '}
                        protein
                      </span>
                      <span className="text-accent-bright">
                        <strong className="font-semibold">
                          {formatNumber(entry.netCarbsGrams)}g
                        </strong>{' '}
                        net carbs
                      </span>
                      {(entry.dietaryFiberGrams > 0 ||
                        entry.sugarAlcoholsGrams > 0) && (
                        <span className="text-caption text-ink-subtle">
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

                  <div className="-mr-2 -mt-2 flex shrink-0 items-center">
                    <IconButton
                      size="compact"
                      tone={isFavorite ? 'active' : 'default'}
                      onClick={() => onToggleFavorite(entry)}
                      disabled={isDeleting}
                      aria-label={
                        isFavorite
                          ? `Remove ${displayName} from favorites`
                          : `Save ${displayName} to favorites`
                      }
                    >
                      <Star
                        className={`h-4 w-4 ${isFavorite ? 'fill-accent-bright' : ''}`}
                      />
                    </IconButton>
                    <IconButton
                      size="compact"
                      onClick={() => onEdit(entry)}
                      disabled={isDeleting}
                      aria-label={`Edit ${displayName}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      size="compact"
                      tone="danger"
                      onClick={() => onDelete(entry)}
                      disabled={isDeleting}
                      aria-label={`Delete ${displayName}`}
                    >
                      {isDeleting ? (
                        <Loader2 className="h-4 w-4 animate-spin text-danger-bright" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </IconButton>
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
