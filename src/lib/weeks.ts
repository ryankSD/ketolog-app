import { toLocalDateKey } from './client-utils';
import type { DailySummaryRow } from './types';

/** One Sunday to Saturday week. A null value means nothing was recorded. */
export interface WeekSummary {
  /** The week's Sunday, YYYY-MM-DD */
  key: string;
  label: string;
  /** Full days with food logged, out of the full days so far */
  daysLogged: number;
  fullDays: number;
  /** Daily averages over the days logged */
  netCarbsGrams: number | null;
  calories: number | null;
  fatGrams: number | null;
  /** Average of the week's weigh-ins */
  weightLb: number | null;
  /** The week's total from workouts */
  exerciseCalories: number | null;
}

const MAX_WEEKS = 12;

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return toLocalDateKey(new Date(year, month - 1, day + days));
}

function getWeekStart(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return addDays(dateKey, -new Date(year, month - 1, day).getDay());
}

function formatDay(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

type NumericKey = Exclude<keyof DailySummaryRow, 'date' | 'notes'>;

function readValues(rows: DailySummaryRow[], key: NumericKey): number[] {
  return rows.map((row) => row[key]).filter((v): v is number => v !== null);
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

const average = (values: number[]) =>
  values.length > 0 ? sum(values) / values.length : null;

/**
 * Weeks from the newest back to the first one recorded, including weeks with
 * nothing in them. Food averages leave out days with no food logged, which
 * would pull them down, and today, which isn't finished.
 */
export function buildWeeks(
  rows: DailySummaryRow[],
  today = toLocalDateKey(new Date())
): WeekSummary[] {
  if (rows.length === 0) return [];

  const thisWeek = getWeekStart(today);
  const firstWeek = getWeekStart(
    rows.reduce((first, row) => (row.date < first ? row.date : first), today)
  );

  const weeks: WeekSummary[] = [];
  for (
    let key = thisWeek;
    key >= firstWeek && weeks.length < MAX_WEEKS;
    key = addDays(key, -7)
  ) {
    const lastDay = addDays(key, 6);
    const days = rows.filter((r) => r.date >= key && r.date <= lastDay);
    const logged = days.filter(
      (r) => r.date < today && r.caloriesIn !== null && r.caloriesIn > 0
    );
    const workouts = readValues(days, 'exerciseCalories');

    let label = `${formatDay(key)} – ${formatDay(lastDay)}`;
    let fullDays = 7;
    if (key === thisWeek) {
      label = 'This week';
      const [year, month, day] = today.split('-').map(Number);
      fullDays = new Date(year, month - 1, day).getDay();
    } else if (key === addDays(thisWeek, -7)) {
      label = 'Last week';
    }

    weeks.push({
      key,
      label,
      daysLogged: logged.length,
      fullDays,
      netCarbsGrams: average(readValues(logged, 'netCarbsGrams')),
      calories: average(readValues(logged, 'caloriesIn')),
      fatGrams: average(readValues(logged, 'fatGrams')),
      weightLb: average(readValues(days, 'weightLb')),
      exerciseCalories: workouts.length > 0 ? sum(workouts) : null,
    });
  }
  return weeks;
}
