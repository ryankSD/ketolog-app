'use client';

import { useState } from 'react';
import { Save, Star, X } from 'lucide-react';
import { formatNumber } from '@/lib/client-utils';
import { calculateNetCarbs } from '@/lib/nutrition';
import type { FavoriteFoodItem, MealType } from '@/lib/types';

interface FavoriteEditorModalProps {
  mode: 'create' | 'edit';
  initialFavorite?: FavoriteFoodItem;
  onCancel: () => void;
  onSave: (
    data: Omit<FavoriteFoodItem, 'id' | 'createdAt'>,
    existingId?: string
  ) => void;
}

const MEAL_TYPES: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];

export function FavoriteEditorModal({
  mode,
  initialFavorite,
  onCancel,
  onSave,
}: FavoriteEditorModalProps) {
  const [foodDisplayName, setFoodDisplayName] = useState(
    initialFavorite?.foodDisplayName ?? ''
  );
  const [mealType, setMealType] = useState<MealType>(
    initialFavorite?.mealType ?? 'SNACK'
  );
  const [calories, setCalories] = useState(initialFavorite?.calories ?? 0);
  const [proteinGrams, setProteinGrams] = useState(
    initialFavorite?.proteinGrams ?? 0
  );
  const [totalFatGrams, setTotalFatGrams] = useState(
    initialFavorite?.totalFatGrams ?? 0
  );
  const [totalCarbsGrams, setTotalCarbsGrams] = useState(
    initialFavorite?.totalCarbsGrams ?? 0
  );
  const [dietaryFiberGrams, setDietaryFiberGrams] = useState(
    initialFavorite?.dietaryFiberGrams ?? 0
  );
  const [sugarAlcoholsGrams, setSugarAlcoholsGrams] = useState(
    initialFavorite?.sugarAlcoholsGrams ?? 0
  );

  const netCarbsGrams = calculateNetCarbs(
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams
  );

  const parseNonNeg = (raw: string) => {
    const val = raw === '' ? 0 : parseFloat(raw);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = foodDisplayName.trim();
    if (!trimmed) return;
    onSave(
      {
        foodDisplayName: trimmed,
        mealType,
        calories: Math.round(calories),
        totalFatGrams,
        proteinGrams,
        totalCarbsGrams,
        dietaryFiberGrams,
        sugarAlcoholsGrams,
        netCarbsGrams,
      },
      initialFavorite?.id
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'edit' ? 'Edit saved favorite' : 'New favorite'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Star className="h-4 w-4 fill-sky-400" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {mode === 'edit' ? 'Edit Favorite' : 'New Favorite'}
              </h2>
              <p className="text-xs text-zinc-400">
                {mode === 'edit'
                  ? 'Changes apply to future entries only — past logs stay unchanged.'
                  : 'Save a reusable meal or snack for one-tap logging.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close favorite editor"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <label className="block">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Food Name
              </span>
              <input
                type="text"
                required
                placeholder="e.g. Spicy Mayo (1 tbsp)"
                value={foodDisplayName}
                onChange={(e) => setFoodDisplayName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Default Meal Type
              </span>
              <select
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
                className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-sm text-zinc-100 focus:border-sky-500 focus:outline-none"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-[11px] font-medium text-zinc-400">
                  Calories
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={calories}
                  onChange={(e) => setCalories(parseNonNeg(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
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
                  value={proteinGrams}
                  onChange={(e) => setProteinGrams(parseNonNeg(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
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
                  value={totalFatGrams}
                  onChange={(e) => setTotalFatGrams(parseNonNeg(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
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
                  value={totalCarbsGrams}
                  onChange={(e) =>
                    setTotalCarbsGrams(parseNonNeg(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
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
                  value={dietaryFiberGrams}
                  onChange={(e) =>
                    setDietaryFiberGrams(parseNonNeg(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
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
                  value={sugarAlcoholsGrams}
                  onChange={(e) =>
                    setSugarAlcoholsGrams(parseNonNeg(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400">
                  Net Carbs Math:{' '}
                  <span className="tabular-nums text-zinc-300">
                    {formatNumber(totalCarbsGrams)}g total −{' '}
                    {formatNumber(dietaryFiberGrams)}g fiber −{' '}
                    {formatNumber(sugarAlcoholsGrams)}g SA
                  </span>
                </span>
                <span className="font-bold tabular-nums text-sky-400">
                  = {formatNumber(netCarbsGrams)}g net
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-zinc-800 bg-zinc-950 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!foodDisplayName.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Save Favorite
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
