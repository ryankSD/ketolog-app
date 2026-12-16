import { ChevronDown } from 'lucide-react';
import { formatEntryTime, formatNumber } from '@/lib/client-utils';
import { formatGlance, type MacroTotals } from '@/lib/macros';
import { formatMealTimes, type Meal } from '@/lib/meals';
import { MEAL_LABELS, type MealType, type NutritionLogEntry } from '@/lib/types';

interface MealListProps {
  meals: Meal[];
  openMeals: ReadonlySet<MealType>;
  onToggleMeal: (type: MealType) => void;
  onSelectFood: (entry: NutritionLogEntry) => void;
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
      className={`col-span-2 mt-1.5 flex flex-wrap justify-between gap-x-1 text-caption font-medium ${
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

function FoodRow({
  entry,
  onSelect,
}: {
  entry: NutritionLogEntry;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      // Still saving: there is nothing to edit or delete yet
      disabled={!entry.name}
      className="mx-4 flex w-[calc(100%-32px)] justify-between gap-4.5 border-t border-line py-3.5 text-left focus-visible:-outline-offset-3"
    >
      <span className="min-w-0 flex-1 text-pretty break-words">
        {entry.foodDisplayName}
        <span className="mt-0.75 block text-note text-ink-muted">
          {formatEntryTime(entry.timestamp)}
        </span>
      </span>
      <span className="whitespace-nowrap text-right text-meta leading-[1.45] text-ink-muted">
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
      </span>
    </button>
  );
}

/** The day's meals. Each opens to show its foods. */
export function MealList({
  meals,
  openMeals,
  onToggleMeal,
  onSelectFood,
}: MealListProps) {
  // One size for the whole day, so the meals line up with each other
  const roomy = meals.every((meal) => isRoomy(meal.totals));

  return meals.map(({ type, foods, totals }) => {
    const isOpen = openMeals.has(type);
    const label = MEAL_LABELS[type];
    return (
      <section
        key={type}
        aria-label={label}
        className="@container overflow-hidden rounded-panel bg-surface"
      >
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={() => onToggleMeal(type)}
          className="grid w-full grid-cols-[minmax(0,1fr)_24px] gap-x-3 gap-y-0.75 rounded-panel px-4 py-3.5 text-left focus-visible:-outline-offset-3"
        >
          <span className="text-title font-bold leading-[1.2]">{label}</span>
          <ChevronDown
            aria-hidden="true"
            className={`text-ink-muted transition-transform duration-300 ease-settle ${isOpen ? 'rotate-180' : ''}`}
          />
          {!isOpen && (
            <span className="col-span-2 flex gap-1.5 whitespace-nowrap">
              <span className="truncate">{foods[0].foodDisplayName}</span>
              {foods.length > 1 && (
                <span className="shrink-0 font-semibold text-ink-muted">
                  [+{foods.length - 1} more]
                </span>
              )}
            </span>
          )}
          <span className="col-span-2 text-meta text-ink-muted">
            {formatMealTimes(foods)}
          </span>
          <Subtotals totals={totals} roomy={roomy} />
        </button>
        {isOpen && (
          <div className="animate-unfold">
            {foods.map((entry) => (
              <FoodRow
                key={entry.name || entry.id}
                entry={entry}
                onSelect={() => onSelectFood(entry)}
              />
            ))}
          </div>
        )}
      </section>
    );
  });
}
