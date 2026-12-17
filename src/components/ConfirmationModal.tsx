'use client';

import { useState, type FormEvent } from 'react';
import { Check, FileText, Loader2, Star, Trash2 } from 'lucide-react';
import {
  formatNumber,
  getUtcOffsetSeconds,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
  makeFavoriteKey,
} from '@/lib/client-utils';
import { calculateNetCarbs } from '@/lib/nutrition';
import {
  MEAL_LABELS,
  MEAL_TYPES,
  type MatchedDriveFile,
  type MealType,
  type ParsedFoodItem,
} from '@/lib/types';
import { MacroFields, scaleMacros, type MacroValues } from './MacroFields';
import { Button, IconButton } from './ui/button';
import { DateTimeFields } from './ui/date-time-fields';
import { SelectField, TextField } from './ui/field';
import { Notice } from './ui/notice';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface ConfirmationModalProps {
  mode: 'create' | 'edit' | 'manual' | 'favorite';
  initialItems: ParsedFoodItem[];
  matchedDriveFiles?: MatchedDriveFile[];
  favoriteKeys: Set<string>;
  saving: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (items: ParsedFoodItem[], itemsToFavorite: ParsedFoodItem[]) => void;
}

interface EditableDraft extends ParsedFoodItem {
  draftId: number;
  localDateTime: string;
  saveToFavorites: boolean;
  servings: number;
  /** Amounts in one serving, unrounded, which `servings` multiplies */
  perServing: MacroValues;
}

function toDraft(item: ParsedFoodItem, index: number): EditableDraft {
  return {
    ...item,
    draftId: index,
    localDateTime: isoToLocalDateTimeInput(item.timestamp),
    saveToFavorites: false,
    servings: 1,
    perServing: item,
  };
}

function toFinalItem(d: EditableDraft): ParsedFoodItem {
  return {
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
    otherNutrients: d.otherNutrients,
    // A saved recipe stays linked, so its servings come out of the leftovers
    ...(d.recipeId
      ? { recipeId: d.recipeId, recipeServings: (d.recipeServings ?? 1) * d.servings }
      : {}),
  };
}

function getTitle(mode: ConfirmationModalProps['mode'], count: number): string {
  if (mode === 'edit') return 'Edit food';
  if (mode === 'manual') return 'Enter food by hand';
  if (mode === 'favorite') return 'Log favorite';
  return count > 1 ? `Review ${count} foods` : 'Review before saving';
}

function getFavoriteLabel(saveToFavorites: boolean, exists: boolean): string {
  if (exists) {
    return saveToFavorites
      ? 'Updates your saved favorite'
      : 'Already a favorite. Tap to update it.';
  }
  return saveToFavorites
    ? 'Saves to favorites too'
    : 'Save to favorites too';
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

  const updateDraft = (id: number, patch: Partial<EditableDraft>) =>
    setDrafts((prev) =>
      prev.map((d) => (d.draftId === id ? { ...d, ...patch } : d))
    );

  const changeServings = (draft: EditableDraft, servings: number) =>
    updateDraft(draft.draftId, {
      servings,
      ...scaleMacros(draft.perServing, servings),
    });

  /** An amount changed by hand also changes what one serving holds. */
  const changeMacros = (draft: EditableDraft, patch: Partial<MacroValues>) => {
    const perServing = { ...draft.perServing };
    if (draft.servings > 0) {
      for (const key of Object.keys(patch) as Array<keyof MacroValues>) {
        perServing[key] = (patch[key] ?? 0) / draft.servings;
      }
    }
    updateDraft(draft.draftId, { ...patch, perServing });
  };

  const removeDraft = (id: number) =>
    setDrafts((prev) => prev.filter((d) => d.draftId !== id));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (drafts.length === 0) return;
    const items = drafts.map(toFinalItem);
    onConfirm(
      items,
      items.filter((_, i) => drafts[i].saveToFavorites)
    );
  };

  return (
    <Sheet
      title={getTitle(mode, drafts.length)}
      description={
        mode === 'manual'
          ? 'Saves to Google Health.'
          : mode === 'favorite'
            ? undefined
            : 'Check the numbers, then save to Google Health.'
      }
      onClose={onCancel}
      locked={saving}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <SheetBody className="space-y-3">
          {matchedDriveFiles && matchedDriveFiles.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-control bg-surface px-3.5 py-3 text-meta">
              <FileText className="h-5 w-5 shrink-0 text-accent" />
              <span className="min-w-0 break-words">
                Matched from Google Drive:{' '}
                <strong className="font-semibold">
                  {matchedDriveFiles.map((f) => f.name).join(', ')}
                </strong>
              </span>
            </div>
          )}

          {error && <Notice>{error}</Notice>}

          {drafts.map((item) => {
            const isFavorite = favoriteKeys.has(
              makeFavoriteKey(item.foodDisplayName)
            );
            return (
              <div
                key={item.draftId}
                className={`space-y-2 ${
                  // One food needs no box of its own
                  initialItems.length > 1 ? 'rounded-panel bg-surface p-3' : ''
                }`}
              >
                <div className="flex items-end gap-1">
                  <div className="min-w-0 flex-1">
                    <TextField
                      label="Food name"
                      type="text"
                      required
                      value={item.foodDisplayName}
                      onChange={(e) =>
                        updateDraft(item.draftId, {
                          foodDisplayName: e.target.value,
                        })
                      }
                    />
                  </div>
                  {mode === 'create' && drafts.length > 1 && (
                    <IconButton
                      tone="danger"
                      aria-label={`Remove ${item.foodDisplayName || 'item'}`}
                      onClick={() => removeDraft(item.draftId)}
                    >
                      <Trash2 />
                    </IconButton>
                  )}
                </div>

                <DateTimeFields
                  value={item.localDateTime}
                  onChange={(localDateTime) =>
                    updateDraft(item.draftId, { localDateTime })
                  }
                >
                  <SelectField
                    label="Meal"
                    value={item.mealType}
                    onChange={(e) =>
                      updateDraft(item.draftId, {
                        mealType: e.target.value as MealType,
                      })
                    }
                  >
                    {MEAL_TYPES.map((m) => (
                      <option key={m} value={m}>
                        {MEAL_LABELS[m]}
                      </option>
                    ))}
                  </SelectField>
                </DateTimeFields>

                <MacroFields
                  values={item}
                  onChange={(patch) => changeMacros(item, patch)}
                  servings={
                    mode === 'favorite'
                      ? {
                          value: item.servings,
                          onChange: (servings) => changeServings(item, servings),
                        }
                      : undefined
                  }
                >
                  {item.sugarAlcoholsGrams > 0 && (
                    <p className="mt-1 text-caption text-ink-muted">
                      Saved with{' '}
                      <code>
                        [SA:{formatNumber(item.sugarAlcoholsGrams)}g]
                      </code>{' '}
                      tag in Google Health (hidden in your log list).
                    </p>
                  )}
                </MacroFields>

                {mode !== 'favorite' && (
                  <button
                    type="button"
                    aria-pressed={item.saveToFavorites}
                    onClick={() =>
                      updateDraft(item.draftId, {
                        saveToFavorites: !item.saveToFavorites,
                      })
                    }
                    className="flex min-h-12 w-full items-center justify-between gap-3 rounded-control bg-field px-3 text-left text-meta font-semibold transition duration-150 active:scale-[0.98]"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Star
                        className={`h-5 w-5 shrink-0 ${
                          item.saveToFavorites
                            ? 'fill-current text-accent'
                            : 'text-ink-muted'
                        }`}
                      />
                      {getFavoriteLabel(item.saveToFavorites, isFavorite)}
                    </span>
                    <span className="text-ink-muted">
                      {item.saveToFavorites ? 'On' : 'Off'}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </SheetBody>

        <SheetFooter>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              saving ||
              drafts.length === 0 ||
              drafts.some((d) => d.servings <= 0)
            }
          >
            {saving ? (
              <>
                <Loader2 className="animate-spin" />
                Saving…
              </>
            ) : (
              <>
                <Check />
                {mode === 'edit' ? 'Save changes' : 'Save'}
              </>
            )}
          </Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}
