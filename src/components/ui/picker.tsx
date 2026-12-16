import type { ReactNode } from 'react';
import { Check, Loader2 } from 'lucide-react';

interface PickerRowProps {
  icon: ReactNode;
  name: string;
  /** A second, quieter line */
  detail?: string;
  selected: boolean;
  /** What tapping does, and what it says once selected */
  actionLabel: string;
  selectedLabel: string;
  onSelect: () => void;
}

/** A file or folder to choose from a list in a sheet. */
export function PickerRow({
  icon,
  name,
  detail,
  selected,
  actionLabel,
  selectedLabel,
  onSelect,
}: PickerRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className="flex min-h-15 w-full items-center gap-3 rounded-tile bg-surface px-3.5 py-2.5 text-left transition duration-150 active:scale-[0.98]"
      >
        <span className="shrink-0 text-accent">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold leading-snug">
            {name}
          </span>
          {detail && (
            <span className="block truncate text-caption text-ink-muted">
              {detail}
            </span>
          )}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-note font-semibold ${selected ? 'text-ink' : 'text-accent'}`}
        >
          {selected && <Check className="h-4 w-4" />}
          {selected ? selectedLabel : actionLabel}
        </span>
      </button>
    </li>
  );
}

/** Stands in for a list that is loading or has nothing in it. */
export function PickerMessage({
  loading = false,
  children,
}: {
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 py-10 text-center text-meta text-ink-muted"
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" />}
      <span>{children}</span>
    </div>
  );
}
