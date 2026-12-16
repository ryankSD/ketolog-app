import { Pencil, Star, Trash2 } from 'lucide-react';
import { formatEntryTime, formatNumber, makeFavoriteKey } from '@/lib/client-utils';
import { formatGlance, type MacroTotals } from '@/lib/macros';
import { groupByMeal } from '@/lib/meals';
import { MEAL_LABELS, type NutritionLogEntry } from '@/lib/types';
import { IconButton } from './ui/button';
import { SwipeRow } from './ui/swipe-row';

interface EntryActions {
  onEdit: (entry: NutritionLogEntry) => void;
  onDelete: (entry: NutritionLogEntry) => void;
  onToggleFavorite: (entry: NutritionLogEntry) => void;
}

interface EntryListProps extends EntryActions {
  /** Already in the order to show */
  entries: NutritionLogEntry[];
  grouped: boolean;
  favoriteKeys: Set<string>;
}

/** More characters than this need smaller type to fit across a phone */
const ROOMY_CHARS = 16;

function getSubtotals(totals: MacroTotals) {
  return [
    { unit: 'net carbs', amount: `${formatNumber(totals.netCarbsGrams)}g` },
    { unit: 'cal', amount: formatNumber(totals.calories) },
    { unit: 'fat', amount: `${formatGlance(totals.fatGrams)}g` },
    { unit: 'protein', amount: `${formatGlance(totals.proteinGrams)}g` },
  ];
}

function isRoomy(totals: MacroTotals): boolean {
  const chars = getSubtotals(totals).reduce((n, p) => n + p.amount.length, 0);
  return chars <= ROOMY_CHARS;
}

/** A meal's four totals on one line, all the same size. */
function Subtotals({
  totals,
  roomy,
}: {
  totals: MacroTotals;
  roomy: boolean;
}) {
  return (
    <span
      className={`mt-0.5 flex flex-wrap justify-between gap-x-1 text-caption font-medium ${
        roomy
          ? '@min-[374px]:grid @min-[374px]:gap-x-2.5 @min-[374px]:grid-cols-[minmax(max-content,1.28fr)_minmax(max-content,1.02fr)_minmax(max-content,0.9fr)_auto] @min-[374px]:text-note'
          : '@min-[374px]:text-note'
      }`}
    >
      {getSubtotals(totals).map(({ unit, amount }) => (
        <span key={unit} className="whitespace-nowrap">
          <b
            className={`text-meta font-bold ${roomy ? '@min-[374px]:text-total' : '@min-[374px]:text-control @min-[440px]:text-total'}`}
          >
            {amount}
          </b>{' '}
          {unit}
        </span>
      ))}
    </span>
  );
}

/** One logged food with its time, amounts and actions. */
function EntryCard({
  entry,
  showMeal,
  isFavorite,
  onEdit,
  onDelete,
  onToggleFavorite,
}: EntryActions & {
  entry: NutritionLogEntry;
  showMeal: boolean;
  isFavorite: boolean;
}) {
  const name = entry.foodDisplayName;
  // Still saving: there is nothing to edit or delete yet
  const isSaving = !entry.name;
  return (
    <li className="rounded-panel">
      <SwipeRow
        onEdit={() => onEdit(entry)}
        onDelete={() => onDelete(entry)}
        disabled={isSaving}
        className="flex justify-between gap-3 rounded-panel border border-edge bg-surface py-3 pl-4 pr-4"
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-pretty break-words font-semibold leading-[1.25]">
            {name}
          </p>
          <p className="mt-0.75 text-note text-ink-muted">
            {formatEntryTime(entry.timestamp)}
            {showMeal && `, ${MEAL_LABELS[entry.mealType].toLowerCase()}`}
          </p>
          <div className="-mb-2 -ml-3 mt-auto flex">
            <IconButton
              aria-label={`Favorite: ${name}`}
              aria-pressed={isFavorite}
              onClick={() => onToggleFavorite(entry)}
              className="focus-visible:-outline-offset-3"
            >
              <Star
                className={isFavorite ? 'fill-current text-accent' : 'text-ink-muted'}
              />
            </IconButton>
            <IconButton
              aria-label={`Edit ${name}`}
              disabled={isSaving}
              onClick={() => onEdit(entry)}
              className="focus-visible:-outline-offset-3"
            >
              <Pencil className="text-ink-muted" />
            </IconButton>
            <IconButton
              aria-label={`Delete ${name}`}
              disabled={isSaving}
              onClick={() => onDelete(entry)}
              className="focus-visible:-outline-offset-3"
            >
              <Trash2 className="text-ink-muted" />
            </IconButton>
          </div>
        </div>
        <p className="shrink-0 whitespace-nowrap text-right text-meta leading-[1.45] text-ink-muted">
          <span className="mb-0.75 block font-semibold leading-[1.15] text-ink">
            <b className="text-figure font-bold tracking-[-0.01em]">
              {formatNumber(entry.netCarbsGrams)}g
            </b>{' '}
            net carbs
          </span>
          {formatNumber(entry.calories)} cal
          <br />
          {formatNumber(entry.totalFatGrams)}g fat
          <br />
          {formatNumber(entry.proteinGrams)}g protein
        </p>
      </SwipeRow>
    </li>
  );
}

/** The day's foods, each on its own, or under their meals with totals. */
export function EntryList({
  entries,
  grouped,
  favoriteKeys,
  ...actions
}: EntryListProps) {
  const renderEntries = (list: NutritionLogEntry[]) => (
    <ul className="grid gap-2.5">
      {list.map((entry) => (
        <EntryCard
          key={entry.name || entry.id}
          entry={entry}
          showMeal={!grouped}
          isFavorite={favoriteKeys.has(makeFavoriteKey(entry.foodDisplayName))}
          {...actions}
        />
      ))}
    </ul>
  );

  if (!grouped) return renderEntries(entries);

  const meals = groupByMeal(entries);
  // One size for the whole day, so the meals line up with each other
  const roomy = meals.every((meal) => isRoomy(meal.totals));

  return meals.map(({ type, foods, totals }) => (
    <section
      key={type}
      aria-label={MEAL_LABELS[type]}
      className="@container mb-3 grid gap-2.5"
    >
      <div className="px-1">
        <h2 className="text-title font-bold leading-[1.2]">
          {MEAL_LABELS[type]}
        </h2>
        <Subtotals totals={totals} roomy={roomy} />
      </div>
      {renderEntries(foods)}
    </section>
  ));
}
