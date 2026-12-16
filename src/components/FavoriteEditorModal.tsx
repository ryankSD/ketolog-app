'use client';

import { useState, type FormEvent } from 'react';
import { Save, Trash2 } from 'lucide-react';
import { calculateNetCarbs } from '@/lib/nutrition';
import {
  MEAL_LABELS,
  MEAL_TYPES,
  type FavoriteFoodItem,
  type MealType,
} from '@/lib/types';
import { MacroFields, type MacroValues } from './MacroFields';
import { RemoveFavoriteSheet } from './RemoveFavoriteSheet';
import { Button } from './ui/button';
import { SelectField, TextField } from './ui/field';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface FavoriteEditorModalProps {
  /** The favorite to change, or nothing to make a new one */
  favorite?: FavoriteFoodItem;
  onCancel: () => void;
  onSave: (
    data: Omit<FavoriteFoodItem, 'id' | 'createdAt'>,
    existingId?: string
  ) => void;
  onRemove: (id: string) => void;
}

export function FavoriteEditorModal({
  favorite,
  onCancel,
  onSave,
  onRemove,
}: FavoriteEditorModalProps) {
  const [foodDisplayName, setFoodDisplayName] = useState(
    favorite?.foodDisplayName ?? ''
  );
  const [removing, setRemoving] = useState(false);
  const [mealType, setMealType] = useState<MealType>(
    favorite?.mealType ?? 'SNACK'
  );
  const [macros, setMacros] = useState<MacroValues>({
    calories: favorite?.calories ?? 0,
    totalFatGrams: favorite?.totalFatGrams ?? 0,
    proteinGrams: favorite?.proteinGrams ?? 0,
    totalCarbsGrams: favorite?.totalCarbsGrams ?? 0,
    dietaryFiberGrams: favorite?.dietaryFiberGrams ?? 0,
    sugarAlcoholsGrams: favorite?.sugarAlcoholsGrams ?? 0,
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const name = foodDisplayName.trim();
    if (!name) return;
    onSave(
      {
        ...macros,
        foodDisplayName: name,
        mealType,
        calories: Math.round(macros.calories),
        netCarbsGrams: calculateNetCarbs(
          macros.totalCarbsGrams,
          macros.dietaryFiberGrams,
          macros.sugarAlcoholsGrams
        ),
      },
      favorite?.id
    );
  };

  return (
    <Sheet
      title={favorite ? 'Edit favorite' : 'New favorite'}
      description={
        favorite
          ? 'Foods you already logged stay as they are.'
          : 'A meal or snack you log often.'
      }
      onClose={onCancel}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <SheetBody className="space-y-4">
          <TextField
            label="Food name"
            type="text"
            required
            placeholder="e.g. Spicy Mayo (1 tbsp)"
            value={foodDisplayName}
            onChange={(e) => setFoodDisplayName(e.target.value)}
          />
          <SelectField
            label="Usual meal"
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
          >
            {MEAL_TYPES.map((m) => (
              <option key={m} value={m}>
                {MEAL_LABELS[m]}
              </option>
            ))}
          </SelectField>
          <MacroFields
            values={macros}
            onChange={(patch) => setMacros((prev) => ({ ...prev, ...patch }))}
          />
          {favorite && (
            <Button
              variant="danger-soft"
              className="w-full"
              onClick={() => setRemoving(true)}
            >
              <Trash2 />
              Remove from favorites
            </Button>
          )}
        </SheetBody>

        <SheetFooter>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={!foodDisplayName.trim()}>
            <Save />
            Save favorite
          </Button>
        </SheetFooter>
      </form>

      {favorite && removing && (
        <RemoveFavoriteSheet
          favorite={favorite}
          onConfirm={() => onRemove(favorite.id)}
          onClose={() => setRemoving(false)}
        />
      )}
    </Sheet>
  );
}
