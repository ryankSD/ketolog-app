interface SegmentedProps<T extends string> {
  label: string;
  /** Keeps the label for screen readers, where the choices explain themselves */
  hideLabel?: boolean;
  choices: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}

const COLUMNS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3' };

/** Two or three choices side by side, with one switched on. */
export function Segmented<T extends string>({
  label,
  hideLabel = false,
  choices,
  value,
  onChange,
}: SegmentedProps<T>) {
  return (
    <fieldset className="mt-3">
      <legend className={hideLabel ? 'sr-only' : 'text-meta font-semibold'}>{label}</legend>
      <div
        className={`mt-1.5 grid gap-1 rounded-control bg-surface p-1 ${COLUMNS[choices.length]}`}
      >
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={value === choice.value}
            onClick={() => onChange(choice.value)}
            className={`min-h-12 rounded-control px-2 text-meta font-semibold transition-colors duration-150 ${
              value === choice.value
                ? 'bg-accent text-on-accent'
                : 'text-ink-muted hover:bg-line/60'
            }`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
