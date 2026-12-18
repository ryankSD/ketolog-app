'use client';

import { useState } from 'react';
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
 * One box pinned under the top bar while the recipe scrolls: a serving's
 * numbers, or the whole recipe's, switched with a plain link.
 */
export function RecipeTotals({
  totals,
  isLookingUp,
}: {
  totals: Totals;
  isLookingUp: boolean;
}) {
  const [whole, setWhole] = useState(false);
  return (
    <div className="sticky top-(--bar-h) z-4 -mx-5 bg-canvas px-5 pb-2 pt-3">
      <section
        aria-label={whole ? 'Nutrition for the whole recipe' : 'Nutrition per serving'}
        className="rounded-panel border border-edge bg-surface px-4 pb-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-meta font-semibold">{whole ? 'Whole recipe' : 'Per serving'}</h3>
          <button
            type="button"
            onClick={() => setWhole(!whole)}
            className="-mr-2 min-h-11 rounded-control px-2 text-meta font-semibold text-accent"
          >
            {whole ? 'Per serving' : 'Whole recipe'}
          </button>
        </div>
        <Figures nutrition={whole ? totals.batch : totals.perPortion} />
        {totals.missing.length > 0 && (
          <p role="status" className="mt-1.5 text-meta text-ink-muted">
            {isLookingUp
              ? 'Looking up nutrition…'
              : `Not counted yet: ${totals.missing.join(', ')}`}
          </p>
        )}
      </section>
    </div>
  );
}
