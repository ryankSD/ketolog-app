'use client';

import { useState } from 'react';
import { Check, FileText, Loader2, Star, Trash2, X } from 'lucide-react';
import {
  formatNumber,
  getUtcOffsetSeconds,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
  makeFavoriteKey,
} from '@/lib/client-utils';
import { calculateNetCarbs } from '@/lib/nutrition';
import type { MatchedDriveFile, MealType, ParsedFoodItem } from '@/lib/types';

interface ConfirmationModalProps {
  mode: 'create' | 'edit' | 'manual';
  initialItems: ParsedFoodItem[];
  matchedDriveFiles?: MatchedDriveFile[];
  favoriteKeys?: Set<string>;
  saving: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (items: ParsedFoodItem[], itemsToFavorite: ParsedFoodItem[]) => void;
}

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

interface EditableDraft extends ParsedFoodItem {
  localDateTime: string;
  saveToFavorites: boolean;
}

function toDraft(item: ParsedFoodItem): EditableDraft {
  return {
    ...item,
    netCarbsGrams: calculateNetCarbs(
      item.totalCarbsGrams,
      item.dietaryFiberGrams,
      item.sugarAlcoholsGrams
    ),
    localDateTime: isoToLocalDateTimeInput(item.timestamp),
    saveToFavorites: false,
  };
}

export function ConfirmationModal({
  mode,
  initialItems,
  matchedDriveFiles,
  favoriteKeys,
  saving,
  error,
  onCancel,
  onConfirm,
}: ConfirmationModalProps) {
  const [drafts, setDrafts] = useState<EditableDraft[]>(() =>
    initialItems.map(toDraft)
  );

  const updateDraft = (index: number, patch: Partial<EditableDraft>) => {
    setDrafts((prev) =>
      prev.map((draft, i) => {
        if (i !== index) return draft;
        const next = { ...draft, ...patch };
        next.netCarbsGrams = calculateNetCarbs(
          next.totalCarbsGrams,
          next.dietaryFiberGrams,
          next.sugarAlcoholsGrams
        );
        return next;
      })
    );
  };

  const removeDraft = (index: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleNumberChange = (
    index: number,
    field:
      | 'calories'
      | 'totalFatGrams'
      | 'proteinGrams'
      | 'totalCarbsGrams'
      | 'dietaryFiberGrams'
      | 'sugarAlcoholsGrams',
    rawValue: string
  ) => {
    const parsed = rawValue === '' ? 0 : parseFloat(rawValue);
    updateDraft(index, {
      [field]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (drafts.length === 0) return;
    const finalized: ParsedFoodItem[] = drafts.map((d) => ({
      foodDisplayName: d.foodDisplayName.trim() || 'Unnamed Food',
      timestamp: localDateTimeInputToIso(d.localDateTime),
      utcOffsetSeconds: getUtcOffsetSeconds(d.localDateTime),
      mealType: d.mealType,
      calories: Math.round(Math.max(0, d.calories)),
      totalFatGrams: Math.max(0, d.totalFatGrams),
      proteinGrams: Math.max(0, d.proteinGrams),
      totalCarbsGrams: Math.max(0, d.totalCarbsGrams),
      dietaryFiberGrams: Math.max(0, d.dietaryFiberGrams),
      sugarAlcoholsGrams: Math.max(0, d.sugarAlcoholsGrams),
      netCarbsGrams: calculateNetCarbs(
        d.totalCarbsGrams,
        d.dietaryFiberGrams,
        d.sugarAlcoholsGrams
      ),
    }));
    const itemsToFavorite = finalized.filter((_, i) => drafts[i].saveToFavorites);
    onConfirm(finalized, itemsToFavorite);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === 'edit'
          ? 'Edit food entry'
          : mode === 'manual'
            ? 'Manual food entry'
            : 'Confirm parsed food items'
      }
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">
              {mode === 'edit'
                ? 'Edit Food Entry'
                : mode === 'manual'
                  ? 'Manual Food Entry'
                  : drafts.length > 1
                    ? `Confirm ${drafts.length} Parsed Items`
                    : 'Confirm Parsed Entry'}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'manual'
                ? 'Enter nutrition details manually to save to Google Health.'
                : 'Review or adjust macros before saving to Google Health.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close confirmation modal"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {matchedDriveFiles && matchedDriveFiles.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <span>
                  Matched from Google Drive:{' '}
                  <strong className="font-semibold text-sky-100">
                    {matchedDriveFiles.map((f) => f.name).join(', ')}
                  </strong>
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </div>
            )}

            {drafts.map((item, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="block flex-1">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Food Name
                    </span>
                    <input
                      type="text"
                      required
                      value={item.foodDisplayName}
                      onChange={(e) =>
                        updateDraft(idx, { foodDisplayName: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                  {mode === 'create' && drafts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeDraft(idx)}
                      aria-label="Remove item"
                      className="mt-5 rounded-lg p-2 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Meal Type
                    </span>
                    <select
                      value={item.mealType}
                      onChange={(e) =>
                        updateDraft(idx, {
                          mealType: e.target.value as MealType,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
                    >
                      {MEAL_TYPES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      Date &amp; Time
                    </span>
                    <input
                      type="datetime-local"
                      required
                      value={item.localDateTime}
                      onChange={(e) =>
                        updateDraft(idx, { localDateTime: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-2 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Macro numeric grid */}
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Calories
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={item.calories}
                      onChange={(e) =>
                        handleNumberChange(idx, 'calories', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Protein (g)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.proteinGrams}
                      onChange={(e) =>
                        handleNumberChange(idx, 'proteinGrams', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Fat (g)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.totalFatGrams}
                      onChange={(e) =>
                        handleNumberChange(idx, 'totalFatGrams', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Total Carbs (g)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.totalCarbsGrams}
                      onChange={(e) =>
                        handleNumberChange(idx, 'totalCarbsGrams', e.target.value)
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Fiber (g)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.dietaryFiberGrams}
                      onChange={(e) =>
                        handleNumberChange(
                          idx,
                          'dietaryFiberGrams',
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Sugar Alc (g)
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={item.sugarAlcoholsGrams}
                      onChange={(e) =>
                        handleNumberChange(
                          idx,
                          'sugarAlcoholsGrams',
                          e.target.value
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Live Net Carb Math Breakdown */}
                <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-400">
                      Net Carbs Math:{' '}
                      <span className="tabular-nums text-zinc-300">
                        {formatNumber(item.totalCarbsGrams)}g total −{' '}
                        {formatNumber(item.dietaryFiberGrams)}g fiber −{' '}
                        {formatNumber(item.sugarAlcoholsGrams)}g SA
                      </span>
                    </span>
                    <span className="font-bold tabular-nums text-sky-400">
                      = {formatNumber(item.netCarbsGrams)}g net
                    </span>
                  </div>
                  {item.sugarAlcoholsGrams > 0 && (
                    <p className="mt-1 text-[10px] text-zinc-500">
                      Saved with{' '}
                      <code className="font-mono text-zinc-400">
                        [SA:{formatNumber(item.sugarAlcoholsGrams)}g]
                      </code>{' '}
                      tag in Google Health (hidden in your log list).
                    </p>
                  )}
                </div>

                {/* Save to Favorites toggle */}
                {(() => {
                  const alreadyFavorited = favoriteKeys?.has(
                    makeFavoriteKey(item.foodDisplayName)
                  );
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(idx, {
                          saveToFavorites: !item.saveToFavorites,
                        })
                      }
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition ${
                        item.saveToFavorites
                          ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                          : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Star
                          className={`h-3.5 w-3.5 ${
                            item.saveToFavorites
                              ? 'fill-sky-400 text-sky-400'
                              : alreadyFavorited
                                ? 'fill-zinc-500 text-zinc-500'
                                : 'text-zinc-500'
                          }`}
                        />
                        {alreadyFavorited
                          ? item.saveToFavorites
                            ? 'Will update saved favorite'
                            : 'Already in Favorites (tap to update macros)'
                          : item.saveToFavorites
                            ? 'Saving to Favorites'
                            : 'Save to Favorites for quick re-logging'}
                      </span>
                      <span className="text-[11px] font-semibold">
                        {item.saveToFavorites ? 'On' : 'Off'}
                      </span>
                    </button>
                  );
                })()}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-950 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || drafts.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  {mode === 'edit' ? 'Save Changes' : 'Save to Google Health'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
