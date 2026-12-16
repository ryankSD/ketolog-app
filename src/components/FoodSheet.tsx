import { Pencil, Star, Trash2 } from 'lucide-react';
import { formatEntryTime, formatNumber } from '@/lib/client-utils';
import { MEAL_LABELS, type NutritionLogEntry } from '@/lib/types';
import { Button } from './ui/button';
import { Sheet, SheetBody } from './ui/sheet';

interface FoodSheetProps {
  entry: NutritionLogEntry;
  isFavorite: boolean;
  onClose: () => void;
  onEdit: () => void;
  onToggleFavorite: () => void;
  onDelete: () => void;
}

function Fact({ amount, label }: { amount: string; label: string }) {
  return (
    <span>
      <b className="block text-heading text-ink">{amount}</b>
      {label}
    </span>
  );
}

/** One logged food, and what can be done with it. */
export function FoodSheet({
  entry,
  isFavorite,
  onClose,
  onEdit,
  onToggleFavorite,
  onDelete,
}: FoodSheetProps) {
  return (
    <Sheet
      title={entry.foodDisplayName}
      description={`${MEAL_LABELS[entry.mealType]}, ${formatEntryTime(entry.timestamp)}`}
      onClose={onClose}
    >
      <SheetBody>
        <div className="mb-5 mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-2 text-note text-ink-muted">
          <Fact amount={`${formatNumber(entry.netCarbsGrams)}g`} label="net carbs" />
          <Fact amount={formatNumber(entry.calories)} label="calories" />
          <Fact amount={`${formatNumber(entry.totalFatGrams)}g`} label="fat" />
          <Fact amount={`${formatNumber(entry.proteinGrams)}g`} label="protein" />
        </div>
        <div className="grid gap-2">
          <Button variant="secondary" onClick={onEdit}>
            <Pencil />
            Edit
          </Button>
          <Button variant="secondary" onClick={onToggleFavorite}>
            <Star className={isFavorite ? 'fill-current' : ''} />
            {isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          </Button>
          <Button
            variant="danger-soft"
           
            onClick={onDelete}
          >
            <Trash2 />
            Delete
          </Button>
        </div>
      </SheetBody>
    </Sheet>
  );
}
