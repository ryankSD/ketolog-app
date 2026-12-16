import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { LogViewOptions } from '@/hooks/use-log-view';
import type { SortDirection, SortField } from '@/lib/meals';

interface LogControlsProps {
  options: LogViewOptions;
  onSortBy: (field: SortField) => void;
  onToggleGroupByMeal: () => void;
}

const SORTS: Array<{
  field: SortField;
  label: string;
  order: Record<SortDirection, string>;
}> = [
  {
    field: 'time',
    label: 'Time',
    order: { down: 'newest first', up: 'oldest first' },
  },
  {
    field: 'netCarbs',
    label: 'Net carbs',
    order: { down: 'highest first', up: 'lowest first' },
  },
];

const BUTTON =
  'inline-flex min-h-12 items-center gap-1.5 whitespace-nowrap rounded-control px-3 text-meta font-semibold transition duration-150 active:scale-[0.97] phone:px-3.5';
const ON = 'bg-selected text-ink';
const OFF = 'text-ink-muted hover:bg-surface';

/** Sorts the log, and splits it by meal. Tapping a sort again reverses it. */
export function LogControls({
  options,
  onSortBy,
  onToggleGroupByMeal,
}: LogControlsProps) {
  const { sort, groupByMeal } = options;
  return (
    <div
      role="group"
      aria-label="Sort and group the log"
      className="flex justify-between gap-1"
    >
      {SORTS.map(({ field, label, order }) => {
        const isActive = sort.field === field;
        const Arrow = !isActive
          ? ArrowUpDown
          : sort.direction === 'down'
            ? ArrowDown
            : ArrowUp;
        return (
          <button
            key={field}
            type="button"
            aria-pressed={isActive}
            aria-label={`Sort by ${label.toLowerCase()}${isActive ? `, ${order[sort.direction]}` : ''}`}
            onClick={() => onSortBy(field)}
            className={`${BUTTON} ${isActive ? ON : OFF}`}
          >
            {label}
            <Arrow className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        );
      })}
      <button
        type="button"
        aria-pressed={groupByMeal}
        onClick={onToggleGroupByMeal}
        className={`${BUTTON} ml-auto ${groupByMeal ? ON : OFF}`}
      >
        Group by meal
      </button>
    </div>
  );
}
