'use client';

import {
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { Search } from 'lucide-react';

const CONTROL =
  'min-h-13 w-full rounded-control border-[1.5px] border-line bg-field text-control text-ink focus:border-accent focus:outline-none';

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-note font-medium text-ink-muted">
        {label}
      </span>
      {children}
    </label>
  );
}

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

export function TextField({ label, className = '', ...props }: TextFieldProps) {
  return (
    <Labelled label={label}>
      <input className={`${CONTROL} px-3 ${className}`} {...props} />
    </Labelled>
  );
}

type SelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
};

export function SelectField({ label, children, ...props }: SelectFieldProps) {
  return (
    <Labelled label={label}>
      <select className={`${CONTROL} px-2.5`} {...props}>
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
}: NumberFieldProps) {
  const [text, setText] = useState(String(value));
  if (parseAmount(text) !== value) setText(String(value));

  return (
    <Labelled label={label}>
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
        className={`${CONTROL} px-3 tabular-nums`}
      />
    </Labelled>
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
        className={`${CONTROL} pl-11 pr-3`}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </div>
  );
}
