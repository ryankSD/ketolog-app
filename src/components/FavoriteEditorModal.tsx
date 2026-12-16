'use client';

import { useState, type FormEvent } from 'react';
import { Save, Star } from 'lucide-react';
import { calculateNetCarbs } from '@/lib/nutrition';
import { MEAL_TYPES, type FavoriteFoodItem, type MealType } from '@/lib/types';
import { MacroFields, type MacroValues } from './MacroFields';
import { Button } from './ui/button';
import { SelectField, TextField } from './ui/field';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface FavoriteEditorModalProps {
  mode: 'create' | 'edit';
  initialFavorite?: FavoriteFoodItem;
  onCancel: () => void;
  onSave: (
    data: Omit<FavoriteFoodItem, 'id' | 'createdAt'>,
    existingId?: string
  ) => void;
}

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
  const [macros, setMacros] = useState<MacroValues>({
    calories: initialFavorite?.calories ?? 0,
    totalFatGrams: initialFavorite?.totalFatGrams ?? 0,
    proteinGrams: initialFavorite?.proteinGrams ?? 0,
    totalCarbsGrams: initialFavorite?.totalCarbsGrams ?? 0,
    dietaryFiberGrams: initialFavorite?.dietaryFiberGrams ?? 0,
    sugarAlcoholsGrams: initialFavorite?.sugarAlcoholsGrams ?? 0,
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
      initialFavorite?.id
    );
  };

  return (
    <Sheet
      title={mode === 'edit' ? 'Edit Favorite' : 'New Favorite'}
      description={
        mode === 'edit'
          ? 'Changes apply to future entries only — past logs stay unchanged.'
          : 'Save a reusable meal or snack for one-tap logging.'
      }
      icon={<Star className="h-4 w-4 fill-accent-bright" />}
      onClose={onCancel}
    >
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <SheetBody className="space-y-3">
          <TextField
            label="Food Name"
            type="text"
            required
            placeholder="e.g. Spicy Mayo (1 tbsp)"
            value={foodDisplayName}
            onChange={(e) => setFoodDisplayName(e.target.value)}
          />
          <SelectField
            label="Default Meal Type"
            value={mealType}
            onChange={(e) => setMealType(e.target.value as MealType)}
          >
            {MEAL_TYPES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </SelectField>
          <MacroFields
            values={macros}
            onChange={(patch) => setMacros((prev) => ({ ...prev, ...patch }))}
          />
        </SheetBody>

        <SheetFooter>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={!foodDisplayName.trim()}>
            <Save className="h-4 w-4" />
            Save Favorite
          </Button>
        </SheetFooter>
      </form>
    </Sheet>
  );
}
