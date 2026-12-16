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
  MEAL_TYPES,
  type MatchedDriveFile,
  type MealType,
  type ParsedFoodItem,
} from '@/lib/types';
import { MacroFields } from './MacroFields';
import { Button, IconButton } from './ui/button';
import { SelectField, TextField } from './ui/field';
import { ErrorNotice } from './ui/notice';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface ConfirmationModalProps {
  mode: 'create' | 'edit' | 'manual';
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
}

function toDraft(item: ParsedFoodItem, index: number): EditableDraft {
  return {
    ...item,
    draftId: index,
    localDateTime: isoToLocalDateTimeInput(item.timestamp),
    saveToFavorites: false,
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
  };
}

function getTitle(mode: ConfirmationModalProps['mode'], count: number): string {
  if (mode === 'edit') return 'Edit Food Entry';
  if (mode === 'manual') return 'Manual Food Entry';
  return count > 1 ? `Confirm ${count} Parsed Items` : 'Confirm Parsed Entry';
}

function getFavoriteLabel(saveToFavorites: boolean, exists: boolean): string {
  if (exists) {
    return saveToFavorites
      ? 'Will update saved favorite'
      : 'Already in Favorites (tap to update macros)';
  }
  return saveToFavorites
    ? 'Saving to Favorites'
    : 'Save to Favorites for quick re-logging';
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
          ? 'Enter nutrition details manually to save to Google Health.'
          : 'Review or adjust macros before saving to Google Health.'
      }
      onClose={onCancel}
      locked={saving}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <SheetBody className="space-y-4">
          {matchedDriveFiles && matchedDriveFiles.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent-ink">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-accent-bright" />
              <span>
                Matched from Google Drive:{' '}
                <strong className="font-semibold">
                  {matchedDriveFiles.map((f) => f.name).join(', ')}
                </strong>
              </span>
            </div>
          )}

          {error && <ErrorNotice>{error}</ErrorNotice>}

          {drafts.map((item) => {
            const isFavorite = favoriteKeys.has(
              makeFavoriteKey(item.foodDisplayName)
            );
            return (
              <div
                key={item.draftId}
                className="space-y-3 rounded-xl border border-line bg-surface/70 p-3.5"
              >
                <div className="flex items-end gap-1">
                  <div className="min-w-0 flex-1">
                    <TextField
                      label="Food Name"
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
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
                  <SelectField
                    label="Meal Type"
                    value={item.mealType}
                    onChange={(e) =>
                      updateDraft(item.draftId, {
                        mealType: e.target.value as MealType,
                      })
                    }
                  >
                    {MEAL_TYPES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    label="Date & Time"
                    type="datetime-local"
                    required
                    value={item.localDateTime}
                    onChange={(e) =>
                      updateDraft(item.draftId, {
                        localDateTime: e.target.value,
                      })
                    }
                  />
                </div>

                <MacroFields
                  values={item}
                  onChange={(patch) => updateDraft(item.draftId, patch)}
                >
                  {item.sugarAlcoholsGrams > 0 && (
                    <p className="mt-1 text-caption text-ink-subtle">
                      Saved with{' '}
                      <code className="font-mono text-ink-muted">
                        [SA:{formatNumber(item.sugarAlcoholsGrams)}g]
                      </code>{' '}
                      tag in Google Health (hidden in your log list).
                    </p>
                  )}
                </MacroFields>

                <button
                  type="button"
                  aria-pressed={item.saveToFavorites}
                  onClick={() =>
                    updateDraft(item.draftId, {
                      saveToFavorites: !item.saveToFavorites,
                    })
                  }
                  className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs font-medium transition ${
                    item.saveToFavorites
                      ? 'border-accent/40 bg-accent/15 text-accent-ink'
                      : 'border-line bg-canvas/70 text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Star
                      className={`h-4 w-4 shrink-0 ${
                        item.saveToFavorites
                          ? 'fill-accent-bright text-accent-bright'
                          : isFavorite
                            ? 'fill-ink-subtle text-ink-subtle'
                            : 'text-ink-subtle'
                      }`}
                    />
                    {getFavoriteLabel(item.saveToFavorites, isFavorite)}
                  </span>
                  <span className="font-semibold">
                    {item.saveToFavorites ? 'On' : 'Off'}
                  </span>
                </button>
              </div>
            );
          })}
        </SheetBody>

        <SheetFooter>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || drafts.length === 0}>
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
          </Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}
