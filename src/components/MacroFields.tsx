'use client';

import type { ReactNode } from 'react';
import { formatNumber } from '@/lib/client-utils';
import { calculateNetCarbs } from '@/lib/nutrition';
import { NumberField } from './ui/field';

export interface MacroValues {
  calories: number;
  totalFatGrams: number;
  proteinGrams: number;
  totalCarbsGrams: number;
  dietaryFiberGrams: number;
  sugarAlcoholsGrams: number;
}

const FIELDS: Array<{ key: keyof MacroValues; label: string; whole?: boolean }> =
  [
    { key: 'calories', label: 'Calories', whole: true },
    { key: 'proteinGrams', label: 'Protein (g)' },
    { key: 'totalFatGrams', label: 'Fat (g)' },
    { key: 'totalCarbsGrams', label: 'Total carbs (g)' },
    { key: 'dietaryFiberGrams', label: 'Fiber (g)' },
    { key: 'sugarAlcoholsGrams', label: 'Sugar alc (g)' },
  ];

interface MacroFieldsProps {
  values: MacroValues;
  onChange: (patch: Partial<MacroValues>) => void;
  /** Extra detail under the net carb math */
  children?: ReactNode;
}

/** The six macro amounts and the net carbs they work out to. */
export function MacroFields({ values, onChange, children }: MacroFieldsProps) {
  const netCarbs = calculateNetCarbs(
    values.totalCarbsGrams,
    values.dietaryFiberGrams,
    values.sugarAlcoholsGrams
  );

  return (
    <>
      <div className="grid grid-cols-3 items-end gap-2">
        {FIELDS.map(({ key, label, whole }) => (
          <NumberField
            key={key}
            label={label}
            whole={whole}
            value={values[key]}
            onChange={(value) => onChange({ [key]: value })}
          />
        ))}
      </div>

      <div className="rounded-control bg-ink/5 px-3.5 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-note">
          <span className="text-ink-muted">
            {formatNumber(values.totalCarbsGrams)}g carbs −{' '}
            {formatNumber(values.dietaryFiberGrams)}g fiber −{' '}
            {formatNumber(values.sugarAlcoholsGrams)}g sugar alc
          </span>
          <span className="ml-auto shrink-0 text-total font-bold">
            = {formatNumber(netCarbs)}g net
          </span>
        </div>
        {children}
      </div>
    </>
  );
}
