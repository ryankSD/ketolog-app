'use client';

import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { FinishedRecipe } from '@/hooks/use-recipe-finish';
import { formatNumber, toLocalDateKey } from '@/lib/client-utils';
import { getNetCarbs, getRecipeTotals } from '@/lib/recipe-math';
import type { Recipe } from '@/lib/recipe-types';
import { Button } from '../ui/button';
import { SelectField, StepperField, TextField } from '../ui/field';
import { Sheet, SheetBody, SheetFooter } from '../ui/sheet';

const MAX_SERVINGS = 12;

/** Today and the six days after it. */
function getNextDays(): Array<{ key: string; label: string }> {
  const now = new Date();
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label =
      i === 0
        ? 'Today'
        : i === 1
          ? 'Tomorrow'
          : date.toLocaleDateString([], { weekday: 'long' });
    return { key: toLocalDateKey(date), label };
  });
}

/** Names the recipe and says when its servings will be eaten, if known. */
export function FinishSheet({
  recipe,
  onSave,
  onClose,
}: {
  recipe: Recipe;
  onSave: (finished: FinishedRecipe) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(recipe.title);
  const [servings, setServings] = useState(recipe.portionsMade);
  const [days, setDays] = useState<Array<string | null>>([]);
  const nextDays = getNextDays();

  // The field may be empty or a fraction while it is being typed in
  const count = Math.min(MAX_SERVINGS, Math.max(1, Math.round(servings)));
  const { perPortion, missing } = getRecipeTotals({
    ...recipe,
    portionsMade: count,
  });

  return (
    <Sheet title="Save recipe" onClose={onClose}>
      <SheetBody>
        <div className="grid gap-2">
          <TextField
            label="Name"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <StepperField
            label="Servings"
            value={servings}
            onChange={(value) => setServings(Math.min(MAX_SERVINGS, value))}
          />
        </div>
        <p className="mt-2 text-meta text-ink-muted">
          {formatNumber(getNetCarbs(perPortion))}g net carbs per serving
          {missing.length > 0 && `, not counting ${missing.join(', ')}`}
        </p>

        <h3 className="mt-5 text-meta font-semibold">
          When will you have {count === 1 ? 'it' : 'them'}?
        </h3>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {Array.from({ length: count }, (_, i) => (
            <SelectField
              key={i}
              label={`Serving ${i + 1}`}
              value={days[i] ?? ''}
              onChange={(e) => {
                const next = Array.from({ length: count }, (_, j) =>
                  j === i ? e.target.value || null : (days[j] ?? null)
                );
                setDays(next);
              }}
            >
              <option value="">No plan</option>
              {nextDays.map((day) => (
                <option key={day.key} value={day.key}>
                  {day.label}
                </option>
              ))}
            </SelectField>
          ))}
        </div>
        <p className="mt-2 text-meta text-ink-muted">
          Nothing is logged until you say you ate it.
        </p>
      </SheetBody>
      <SheetFooter>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer className="h-5 w-5" />
          Print
        </Button>
        <Button
          className="flex-1"
          disabled={!title.trim()}
          onClick={() =>
            onSave({
              title: title.trim(),
              days: Array.from({ length: count }, (_, i) => days[i] ?? null),
            })
          }
        >
          Save recipe
        </Button>
      </SheetFooter>
    </Sheet>
  );
}
