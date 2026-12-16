'use client';

import {
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';

/** The box every field shares. Its label sits inside, above the value. */
export const FIELD_BOX =
  'block min-h-14 min-w-0 rounded-control border-[1.5px] border-line bg-field px-2.5 pb-1 pt-1.5 text-left text-control text-ink focus-within:border-accent phone:px-3';

export const FIELD_LABEL =
  'block truncate text-caption font-medium leading-[1.3] text-ink-muted';

/** Keeps typed and plain text values on one line across a row of fields */
export const FIELD_VALUE = 'block h-6.5 leading-6.5';

const INPUT = `${FIELD_VALUE} w-full min-w-0 bg-transparent text-control text-ink outline-none`;

function Labelled({
  label,
  unit,
  children,
}: {
  label: string;
  unit?: string;
  children: ReactNode;
}) {
  return (
    <label className={FIELD_BOX}>
      <span className={FIELD_LABEL}>{label}</span>
      {unit ? (
        <span className="flex items-baseline gap-1">
          {children}
          <span className="text-caption text-ink-muted">{unit}</span>
        </span>
      ) : (
        children
      )}
    </label>
  );
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

export function TextField({ label, className = '', ...props }: TextFieldProps) {
  return (
    <Labelled label={label}>
      <input className={`${INPUT} ${className}`} {...props} />
    </Labelled>
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
};

export function SelectField({ label, children, ...props }: SelectFieldProps) {
  return (
    <Labelled label={label}>
      <select className={`${INPUT} appearance-none bg-field`} {...props}>
        {children}
      </select>
    </Labelled>
  );
}

function parseAmount(text: string): number {
  const value = parseFloat(text);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  /** Whole numbers only, e.g. calories */
  whole?: boolean;
  /** Shown after the amount, e.g. "g" */
  unit?: string;
}

/**
 * A zero-or-more amount. Keeps what was typed while editing, so the field can
 * be emptied, and selects the old value on focus so typing replaces it.
 */
export function NumberField({
  label,
  value,
  onChange,
  whole = false,
  unit,
}: NumberFieldProps) {
  const [text, setText] = useState(String(value));
  if (parseAmount(text) !== value) setText(String(value));

  return (
    <Labelled label={label} unit={unit}>
      <input
        type="number"
        inputMode={whole ? 'numeric' : 'decimal'}
        min="0"
        step={whole ? '1' : '0.1'}
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseAmount(e.target.value));
        }}
        onBlur={() => setText(String(value))}
        className={INPUT}
      />
    </Labelled>
  );
}

interface StepperFieldProps {
  label: string;
  /** Always above zero, except while the field is being retyped */
  value: number;
  onChange: (value: number) => void;
  className?: string;
}

const STEP_BUTTON =
  'grid w-12 shrink-0 place-items-center text-ink transition-colors duration-100 active:bg-line disabled:opacity-40 focus-visible:-outline-offset-3';

/** An amount that goes up or down by 1, or takes any decimal typed in. */
export function StepperField({
  label,
  value,
  onChange,
  className = '',
}: StepperFieldProps) {
  const [text, setText] = useState(String(value));
  if (parseAmount(text) !== value) setText(String(value));

  // Rounded so 3.2 - 1 is 2.2 and not 2.2000000000000002
  const step = (by: number) =>
    onChange(Math.round((value + by) * 1000) / 1000);

  return (
    <div
      className={`flex min-h-14 min-w-0 overflow-hidden rounded-control border-[1.5px] border-line bg-field focus-within:border-accent ${className}`}
    >
      <label className="min-w-0 flex-1 pb-1 pl-2.5 pt-1.5 phone:pl-3">
        <span className={FIELD_LABEL}>{label}</span>
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setText(e.target.value);
            onChange(parseAmount(e.target.value));
          }}
          // Left empty or at zero, it goes back to one
          onBlur={() => (value > 0 ? setText(String(value)) : onChange(1))}
          className={INPUT}
        />
      </label>
      <button
        type="button"
        aria-label={`${label} down`}
        disabled={value <= 1}
        onClick={() => step(-1)}
        className={`${STEP_BUTTON} border-l border-line`}
      >
        <ChevronDown />
      </button>
      <button
        type="button"
        aria-label={`${label} up`}
        onClick={() => step(1)}
        className={`${STEP_BUTTON} border-l border-line`}
      >
        <ChevronUp />
      </button>
    </div>
  );
}

type SearchFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'onChange'
> & {
  'aria-label': string;
  onChange: (value: string) => void;
};

export function SearchField({ onChange, ...props }: SearchFieldProps) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" />
      <input
        type="search"
        enterKeyHint="search"
        className="min-h-13 w-full rounded-control border-[1.5px] border-line bg-field pl-11 pr-3 text-control text-ink focus:border-accent focus:outline-none"
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </div>
  );
}
