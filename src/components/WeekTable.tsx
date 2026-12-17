import { Fragment } from 'react';
import type { DailyTargets } from '@/lib/types';
import type { WeekSummary } from '@/lib/weeks';

interface WeekTableProps {
  weeks: WeekSummary[];
  targets: DailyTargets;
}

interface Column {
  label: string;
  /** Shown under the label: the limit, or what the number is */
  hint: string;
  unit: string;
  decimals: number;
  limit?: number;
  read: (week: WeekSummary) => number | null;
}

function getColumns(targets: DailyTargets): Column[] {
  return [
    {
      label: 'Net carbs',
      hint: `max ${targets.netCarbsGrams}g`,
      unit: 'g',
      decimals: 0,
      limit: targets.netCarbsGrams,
      read: (week) => week.netCarbsGrams,
    },
    {
      label: 'Calories',
      hint: `max ${targets.calories.toLocaleString()}`,
      unit: '',
      decimals: 0,
      limit: targets.calories,
      read: (week) => week.calories,
    },
    {
      label: 'Fat',
      hint: `max ${targets.fatGrams}g`,
      unit: 'g',
      decimals: 0,
      limit: targets.fatGrams,
      read: (week) => week.fatGrams,
    },
    {
      label: 'Weight',
      hint: 'avg lb',
      unit: '',
      decimals: 1,
      read: (week) => week.weightLb,
    },
    {
      label: 'Exercise',
      hint: 'total cal',
      unit: '',
      decimals: 0,
      read: (week) => week.exerciseCalories,
    },
  ];
}

function describeLogging({ daysLogged, fullDays }: WeekSummary): string {
  if (fullDays === 0) return 'starts today';
  if (daysLogged === 0) return 'no food logged';
  return `${daysLogged} of ${fullDays} days logged`;
}

function Value({ column, week }: { column: Column; week: WeekSummary }) {
  const value = column.read(week);
  if (value === null) {
    return (
      <span className="text-ink-muted">
        <span aria-hidden>–</span>
        <span className="sr-only">none</span>
      </span>
    );
  }

  const factor = 10 ** column.decimals;
  const rounded = Math.round(value * factor) / factor;
  const text = rounded.toLocaleString([], {
    minimumFractionDigits: column.decimals,
  });
  const isOver = column.limit !== undefined && rounded > column.limit;

  return (
    <span className={isOver ? 'text-danger' : ''}>
      {isOver && (
        <svg
          viewBox="0 0 10 8"
          className="mr-0.5 inline h-2 w-2.5 align-middle"
          aria-hidden
        >
          <path d="M5 0l5 8H0z" fill="currentColor" />
        </svg>
      )}
      {text}
      {column.unit}
      {isOver && <span className="sr-only">, over the limit</span>}
    </span>
  );
}

/** Each week's daily averages, weight and exercise, newest first. */
export function WeekTable({ weeks, targets }: WeekTableProps) {
  const columns = getColumns(targets);

  return (
    <table className="w-full table-fixed border-collapse tabular-nums">
      <thead>
        <tr>
          {columns.map((column) => (
            <th
              key={column.label}
              scope="col"
              className="pb-2.5 pr-1 text-left align-top text-caption font-semibold leading-snug"
            >
              {column.label}
              <span className="block font-normal text-ink-muted">
                {column.hint}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeks.map((week) => (
          <Fragment key={week.key}>
            <tr className="border-t border-line">
              <th
                scope="colgroup"
                colSpan={columns.length}
                className="pt-2.5 text-left text-note font-semibold"
              >
                {week.label}
                <span className="font-normal text-ink-muted">
                  , {describeLogging(week)}
                </span>
              </th>
            </tr>
            <tr>
              {columns.map((column) => (
                <td
                  key={column.label}
                  className="whitespace-nowrap pb-3 pt-0.5 text-body font-semibold"
                >
                  <Value column={column} week={week} />
                </td>
              ))}
            </tr>
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
