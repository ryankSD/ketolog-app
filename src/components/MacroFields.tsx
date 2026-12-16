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
    { key: 'totalCarbsGrams', label: 'Total Carbs (g)' },
    { key: 'dietaryFiberGrams', label: 'Fiber (g)' },
    { key: 'sugarAlcoholsGrams', label: 'Sugar Alc (g)' },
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
      <div className="grid grid-cols-3 gap-2">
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

      <div className="rounded-lg border border-accent/20 bg-accent/5 px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-ink-muted">
            {formatNumber(values.totalCarbsGrams)}g carbs −{' '}
            {formatNumber(values.dietaryFiberGrams)}g fiber −{' '}
            {formatNumber(values.sugarAlcoholsGrams)}g sugar alc
          </span>
          <span className="shrink-0 text-sm font-bold text-accent-bright">
            = {formatNumber(netCarbs)}g net
          </span>
        </div>
        {children}
      </div>
    </>
  );
}
