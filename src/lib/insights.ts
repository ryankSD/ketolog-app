import { formatNumber, toLocalDateKey } from './client-utils';
import type { DailySummaryRow, InsightMetricKey } from './types';

export interface MetricMeta {
  key: InsightMetricKey;
  label: string;
  unit: string;
  color: string;
}

export const METRIC_CATALOG: MetricMeta[] = [
  { key: 'weightLb', label: 'Weight', unit: 'lb', color: 'var(--color-metric-weight)' },
  { key: 'bodyFatPct', label: 'Body Fat', unit: '%', color: 'var(--color-metric-body-fat)' },
  { key: 'netCarbsGrams', label: 'Net Carbs', unit: 'g', color: 'var(--color-metric-net-carbs)' },
  { key: 'caloriesIn', label: 'Calories In', unit: 'kcal', color: 'var(--color-metric-calories-in)' },
  { key: 'caloriesBurned', label: 'Burned', unit: 'kcal', color: 'var(--color-metric-burned)' },
  { key: 'calorieDeficit', label: 'Deficit', unit: 'kcal', color: 'var(--color-metric-deficit)' },
  { key: 'fatGrams', label: 'Fat', unit: 'g', color: 'var(--color-metric-fat)' },
  { key: 'proteinGrams', label: 'Protein', unit: 'g', color: 'var(--color-metric-protein)' },
  { key: 'hydrationOz', label: 'Hydration', unit: 'oz', color: 'var(--color-metric-hydration)' },
  { key: 'steps', label: 'Steps', unit: '', color: 'var(--color-metric-steps)' },
  { key: 'sleepHours', label: 'Sleep', unit: 'hrs', color: 'var(--color-metric-sleep)' },
  { key: 'restingHeartRate', label: 'Resting HR', unit: 'bpm', color: 'var(--color-metric-resting-hr)' },
];

export const METRIC_BY_KEY = new Map<InsightMetricKey, MetricMeta>(
  METRIC_CATALOG.map((m) => [m.key, m])
);

export const isKnownMetric = (key: InsightMetricKey) => METRIC_BY_KEY.has(key);

/** Number of days shown; 0 means all history. */
export type RangeOption = 7 | 14 | 30 | 90 | 0;

export const RANGE_OPTIONS: RangeOption[] = [7, 14, 30, 90, 0];

/** The smallest range that covers the given number of days. */
export function toRangeOption(days: number): RangeOption {
  return RANGE_OPTIONS.find((opt) => opt !== 0 && days <= opt) ?? 0;
}

export interface ChartPoint {
  date: string;
  shortDate: string;
  notes: string;
  /** Real values, for the tooltip when the plotted ones are normalized */
  raw: Record<string, number | null>;
  [plotKey: string]: string | number | null | Record<string, number | null>;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

const WHOLE_NUMBER_METRICS = new Set<InsightMetricKey>([
  'steps',
  'caloriesIn',
  'caloriesBurned',
  'calorieDeficit',
  'restingHeartRate',
]);

export function formatMetricValue(
  key: InsightMetricKey,
  val: number | null
): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const formatted = WHOLE_NUMBER_METRICS.has(key)
    ? Math.round(val).toLocaleString()
    : formatNumber(val);
  const unit = METRIC_BY_KEY.get(key)?.unit;
  return unit ? `${formatted} ${unit}` : formatted;
}

export function filterRowsByRange(
  rows: DailySummaryRow[],
  rangeDays: RangeOption
): DailySummaryRow[] {
  if (rangeDays === 0) return rows;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (rangeDays - 1));
  const cutoffKey = toLocalDateKey(cutoff);
  return rows.filter((r) => r.date >= cutoffKey);
}

/** Metrics with at least one value in the given rows. */
export function findAvailableMetrics(
  rows: DailySummaryRow[]
): Set<InsightMetricKey> {
  return new Set(
    METRIC_CATALOG.map((m) => m.key).filter((key) =>
      rows.some((r) => r[key] !== null && r[key] !== undefined)
    )
  );
}

/** Average of up to 7 days ending at each row; the day's own value if too sparse. */
function rollingAverage(
  rows: DailySummaryRow[],
  key: InsightMetricKey
): Array<number | null> {
  return rows.map((row, i) => {
    const values = rows
      .slice(Math.max(0, i - 6), i + 1)
      .map((r) => r[key])
      .filter((v): v is number => v !== null);
    if (values.length < 2) return row[key];
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    return Math.round(mean * 10) / 10;
  });
}

/**
 * Chart rows with 7-day averages for weight and body fat. When normalized,
 * each selected metric is scaled to 0–100 across its own range.
 */
export function buildChartData(
  rows: DailySummaryRow[],
  selectedMetrics: InsightMetricKey[],
  isNormalized: boolean
): ChartPoint[] {
  const weightAvg = rollingAverage(rows, 'weightLb');
  const bodyFatAvg = rollingAverage(rows, 'bodyFatPct');

  const bounds = new Map<InsightMetricKey, { min: number; max: number }>();
  for (const key of selectedMetrics) {
    const values = rows.map((r) => r[key]).filter((v): v is number => v !== null);
    if (values.length > 0) {
      bounds.set(key, { min: Math.min(...values), max: Math.max(...values) });
    }
  }

  const toPlotValue = (
    key: InsightMetricKey,
    val: number | null
  ): number | null => {
    if (!isNormalized || val === null) return val;
    const range = bounds.get(key);
    if (!range) return null;
    if (range.max === range.min) return 50;
    return (
      Math.round(((val - range.min) / (range.max - range.min)) * 1000) / 10
    );
  };

  return rows.map((row, idx) => {
    const raw: Record<string, number | null> = {
      weightLbAvg: weightAvg[idx],
      bodyFatPctAvg: bodyFatAvg[idx],
    };
    const point: ChartPoint = {
      date: row.date,
      shortDate: formatShortDate(row.date),
      notes: row.notes || '',
      raw,
      weightLbAvg: toPlotValue('weightLb', weightAvg[idx]),
      bodyFatPctAvg: toPlotValue('bodyFatPct', bodyFatAvg[idx]),
    };
    for (const { key } of METRIC_CATALOG) {
      raw[key] = row[key];
      point[key] = toPlotValue(key, row[key]);
    }
    return point;
  });
}
