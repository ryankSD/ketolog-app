'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatNumber } from '@/lib/client-utils';
import {
  getNetCarbs,
  type RecipeTotals as Totals,
} from '@/lib/recipe-math';
import type { Nutrition } from '@/lib/recipe-types';

/** Decimals are the same size as the whole number, as the owner asked. */
function Figures({ nutrition }: { nutrition: Nutrition }) {
  const figures = [
    ['Net carbs', `${formatNumber(getNetCarbs(nutrition))}g`],
    ['Calories', formatNumber(Math.round(nutrition.calories))],
    ['Fat', `${formatNumber(nutrition.fatGrams)}g`],
    ['Protein', `${formatNumber(nutrition.proteinGrams)}g`],
  ];
  return (
    <dl className="grid grid-cols-[1.15fr_1fr_1fr_auto] gap-2">
      {figures.map(([label, text]) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-caption text-ink-muted">{label}</dt>
          <dd className="text-title font-bold leading-tight tabular-nums">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * One box: a serving's numbers, which stay in view while the recipe scrolls,
 * with the whole recipe's folded away below.
 */
export function RecipeTotals({
  totals,
  isLookingUp,
}: {
  totals: Totals;
  isLookingUp: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Arrow = open ? ChevronUp : ChevronDown;
  return (
    <>
      <div className="sticky top-(--bar-h) z-4 -mx-2 bg-canvas px-2 pt-3">
        <section
          aria-label="Nutrition per serving"
          className="rounded-t-panel border border-b-0 border-edge bg-surface px-4 pb-3 pt-3"
        >
          <h3 className="mb-1.5 text-meta font-semibold">Per serving</h3>
          <Figures nutrition={totals.perPortion} />
          {totals.missing.length > 0 && (
            <p role="status" className="mt-1.5 text-meta text-ink-muted">
              {isLookingUp
                ? 'Looking up nutrition…'
                : `Not counted yet: ${totals.missing.join(', ')}`}
            </p>
          )}
        </section>
      </div>
      <section
        aria-label="Nutrition for the whole recipe"
        className="rounded-b-panel border border-t-0 border-edge bg-surface px-4"
      >
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-12 w-full items-center justify-between border-t border-line text-left text-meta font-semibold"
        >
          Whole recipe
          <Arrow className="text-ink-muted" />
        </button>
        {open && (
          <div className="pb-3.5">
            <Figures nutrition={totals.batch} />
          </div>
        )}
      </section>
    </>
  );
}
