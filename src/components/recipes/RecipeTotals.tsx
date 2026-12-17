'use client';

import { useState } from 'react';
import { formatNumber } from '@/lib/client-utils';
import { getNetCarbs, type RecipeTotals as Totals } from '@/lib/recipe-math';
import { Amount } from '../ui/amount';
import { Segmented } from '../ui/segmented';

const SCOPES = [
  { value: 'serving', label: 'Per serving' },
  { value: 'recipe', label: 'Whole recipe' },
] as const;

type Scope = (typeof SCOPES)[number]['value'];

/** Net carbs and macros, which stay in view while the recipe scrolls. */
export function RecipeTotals({
  totals,
  isLookingUp,
}: {
  totals: Totals;
  isLookingUp: boolean;
}) {
  const [scope, setScope] = useState<Scope>('serving');
  const nutrition = scope === 'serving' ? totals.perPortion : totals.batch;
  const figures = [
    { label: 'Net carbs', text: formatNumber(getNetCarbs(nutrition)), unit: 'g' },
    { label: 'Calories', text: formatNumber(Math.round(nutrition.calories)) },
    { label: 'Fat', text: formatNumber(nutrition.fatGrams), unit: 'g' },
    { label: 'Protein', text: formatNumber(nutrition.proteinGrams), unit: 'g' },
  ];

  return (
    <>
      <Segmented
        label="Nutrition"
        hideLabel
        choices={SCOPES}
        value={scope}
        onChange={setScope}
      />
      <div className="sticky top-(--bar-h) z-4 -mx-5 bg-canvas px-5 pb-3 pt-3">
        <dl className="grid grid-cols-4 gap-2">
          {figures.map(({ label, text, unit }) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-caption text-ink-muted">{label}</dt>
              <dd className="text-heading font-bold leading-tight">
                <Amount text={text} unit={unit} />
              </dd>
            </div>
          ))}
        </dl>
        {totals.missing.length > 0 && (
          <p role="status" className="mt-1.5 text-meta text-ink-muted">
            {isLookingUp
              ? 'Looking up nutrition…'
              : `Not counted yet: ${totals.missing.join(', ')}`}
          </p>
        )}
      </div>
    </>
  );
}
