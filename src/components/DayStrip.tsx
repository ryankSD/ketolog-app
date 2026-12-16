import type { DayOption } from '@/lib/client-utils';
import { isOverAnyLimit, type MacroTotals } from '@/lib/macros';
import type { DailyTargets } from '@/lib/types';

interface DayStripProps {
  days: DayOption[];
  selectedKey: string;
  /** Totals for each day that has entries */
  dayTotals: Map<string, MacroTotals>;
  targets: DailyTargets;
  /** False before the log loads, when no day can be judged yet */
  known: boolean;
  onSelect: (key: string) => void;
}

type DayState = 'unknown' | 'empty' | 'within' | 'over';

const DAY_STATE_TEXT: Record<DayState, string> = {
  unknown: '',
  empty: ', nothing logged',
  within: ', within limits',
  over: ', over a limit',
};

/** Dot: within limits. Red triangle: over one. Blank: nothing logged. */
function DayMark({ state }: { state: DayState }) {
  return (
    <svg viewBox="0 0 10 8" className="mt-0.5 h-2 w-2.5" aria-hidden="true">
      {state === 'within' && <circle cx="5" cy="4" r="3" fill="currentColor" />}
      {state === 'over' && <path d="M5 0l5 8H0z" fill="currentColor" />}
    </svg>
  );
}

/** The last 7 days. Stays below the waterline while the log scrolls. */
export function DayStrip({
  days,
  selectedKey,
  dayTotals,
  targets,
  known,
  onSelect,
}: DayStripProps) {
  const getState = (key: string): DayState => {
    if (!known) return 'unknown';
    const totals = dayTotals.get(key);
    if (!totals) return 'empty';
    return isOverAnyLimit(totals, targets) ? 'over' : 'within';
  };

  return (
    <nav
      aria-label="Last 7 days"
      className="sticky top-(--pinned-h) z-3 grid min-h-19 grid-cols-7 gap-0.5 bg-canvas px-1.5 pb-1.5 pt-2.5 group-data-scrolled:shadow-pinned phone:gap-1 phone:px-3 wide:static wide:col-start-2 wide:row-start-1 wide:px-6 wide:pb-2.5 wide:pt-4 wide:shadow-none!"
    >
      {days.map((day) => {
        const isSelected = day.key === selectedKey;
        const state = getState(day.key);
        const markColor = state === 'over' ? 'text-danger' : 'text-accent';
        return (
          <button
            key={day.key}
            type="button"
            onClick={() => onSelect(day.key)}
            aria-current={isSelected ? 'date' : undefined}
            aria-label={`${day.fullDate}${DAY_STATE_TEXT[state]}`}
            className={`grid min-h-15 content-center justify-items-center gap-px rounded-control text-caption font-semibold transition-colors duration-150 ${
              isSelected
                ? 'bg-accent text-on-accent'
                : 'text-ink-muted hover:bg-surface active:bg-surface'
            }`}
          >
            {day.isToday ? 'Today' : day.weekday}
            <b
              className={`text-date font-bold leading-[1.15] ${isSelected ? '' : 'text-ink'}`}
            >
              {day.dayNum}
            </b>
            <span className={isSelected ? '' : markColor}>
              <DayMark state={state} />
            </span>
          </button>
        );
      })}
    </nav>
  );
}
