'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  ExternalLink,
  Loader2,
  LogIn,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatNumber } from '@/lib/client-utils';
import type {
  DailySummaryRow,
  DailyTargets,
  InsightMetricKey,
  InsightsAskResponse,
} from '@/lib/types';

interface InsightsTabProps {
  authenticated: boolean;
  driveConnected: boolean;
  driveExpired: boolean;
  targets: DailyTargets;
  onHealthExpired: (msg?: string) => void;
  onDriveExpired: () => void;
}

interface MetricMeta {
  key: InsightMetricKey;
  label: string;
  unit: string;
  color: string;
}

const METRIC_CATALOG: MetricMeta[] = [
  { key: 'weightLb', label: 'Weight', unit: 'lb', color: '#38bdf8' },
  { key: 'bodyFatPct', label: 'Body Fat', unit: '%', color: '#a78bfa' },
  { key: 'netCarbsGrams', label: 'Net Carbs', unit: 'g', color: '#fb923c' },
  { key: 'caloriesIn', label: 'Calories In', unit: 'kcal', color: '#f472b6' },
  { key: 'caloriesBurned', label: 'Burned', unit: 'kcal', color: '#34d399' },
  { key: 'calorieDeficit', label: 'Deficit', unit: 'kcal', color: '#2dd4bf' },
  { key: 'fatGrams', label: 'Fat', unit: 'g', color: '#facc15' },
  { key: 'proteinGrams', label: 'Protein', unit: 'g', color: '#60a5fa' },
  { key: 'hydrationOz', label: 'Hydration', unit: 'oz', color: '#22d3ee' },
  { key: 'steps', label: 'Steps', unit: '', color: '#c084fc' },
  { key: 'sleepHours', label: 'Sleep', unit: 'hrs', color: '#818cf8' },
  { key: 'restingHeartRate', label: 'Resting HR', unit: 'bpm', color: '#fb7185' },
];

const METRIC_BY_KEY = new Map<InsightMetricKey, MetricMeta>(
  METRIC_CATALOG.map((m) => [m.key, m])
);

const PRESETS: Array<{ label: string; metrics: InsightMetricKey[] }> = [
  {
    label: 'Fat Loss',
    metrics: ['weightLb', 'calorieDeficit', 'netCarbsGrams'],
  },
  {
    label: 'Keto Macros',
    metrics: ['netCarbsGrams', 'proteinGrams', 'fatGrams'],
  },
  {
    label: 'Recovery',
    metrics: ['weightLb', 'sleepHours', 'steps', 'restingHeartRate'],
  },
];

const STARTER_QUESTIONS = [
  'Why did my weight stall or fluctuate recently?',
  'Compare days under 25g net carbs vs. higher carb days.',
  'How does sleep duration affect my weight or calories?',
  'Does my logged calorie deficit match my weight trend?',
];

type RangeOption = 7 | 14 | 30 | 90 | 0; // 0 = All

interface ChartPoint {
  date: string;
  shortDate: string;
  notes: string;
  raw: Record<string, number | null>;
  [plotKey: string]: string | number | null | Record<string, number | null>;
}

function formatShortDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatMetricValue(key: InsightMetricKey, val: number | null): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const meta = METRIC_BY_KEY.get(key);
  const formatted =
    key === 'steps' ||
    key === 'caloriesIn' ||
    key === 'caloriesBurned' ||
    key === 'calorieDeficit' ||
    key === 'restingHeartRate'
      ? Math.round(val).toLocaleString()
      : formatNumber(val);
  return meta?.unit ? `${formatted} ${meta.unit}` : formatted;
}

export function InsightsTab({
  authenticated,
  driveConnected,
  driveExpired,
  targets,
  onHealthExpired,
  onDriveExpired,
}: InsightsTabProps) {
  const [rows, setRows] = useState<DailySummaryRow[]>([]);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(null);
  const [sheetExists, setSheetExists] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncWarnings, setSyncWarnings] = useState<string[]>([]);
  const [hasScopeGap, setHasScopeGap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Chart controls
  const [rangeDays, setRangeDays] = useState<RangeOption>(30);
  const [selectedMetrics, setSelectedMetrics] = useState<InsightMetricKey[]>([
    'weightLb',
    'netCarbsGrams',
  ]);
  const [manualNormalize, setManualNormalize] = useState(false);
  const [showRollingAvg, setShowRollingAvg] = useState(true);

  // Ask Your Data state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<InsightsAskResponse | null>(null);

  const loadSheetData = useCallback(async () => {
    if (!driveConnected) return;
    setLoadingData(true);
    setError(null);

    try {
      const res = await fetch('/api/insights/data', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 && data.code === 'DRIVE_AUTH_EXPIRED') {
        onDriveExpired();
        return;
      }

      if (!res.ok) {
        setError(
          data.error || `Could not load KetoLog History (HTTP ${res.status}).`
        );
        return;
      }

      setSheetExists(Boolean(data.exists));
      setSpreadsheetUrl(data.spreadsheetUrl || null);
      setRows(Array.isArray(data.rows) ? data.rows : []);
    } catch {
      setError('Network error while reading KetoLog History spreadsheet.');
    } finally {
      setLoadingData(false);
    }
  }, [driveConnected, onDriveExpired]);

  useEffect(() => {
    if (driveConnected) {
      loadSheetData();
    }
  }, [driveConnected, loadSheetData]);

  const handleSync = async (days: number) => {
    if (!authenticated || !driveConnected) return;
    setSyncing(true);
    setError(null);
    setSyncMessage(null);
    setSyncWarnings([]);
    setHasScopeGap(false);

    try {
      const timeZone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const res = await fetch('/api/insights/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days, timeZone }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        if (data.code === 'DRIVE_AUTH_EXPIRED') {
          onDriveExpired();
        } else {
          onHealthExpired(data.error);
        }
        return;
      }

      if (!res.ok) {
        setError(data.error || `Sync failed (HTTP ${res.status}).`);
        return;
      }

      setSheetExists(true);
      setSpreadsheetUrl(data.spreadsheetUrl || null);
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setSyncWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setHasScopeGap(Boolean(data.hasScopeGap));
      setSyncMessage(
        `Synced ${data.updatedDatesCount ?? 0} day${data.updatedDatesCount === 1 ? '' : 's'} into KetoLog History.`
      );
    } catch {
      setError('Network error while syncing Health data to Google Sheets.');
    } finally {
      setSyncing(false);
    }
  };

  // Filter rows by selected range
  const filteredRows = useMemo(() => {
    if (rows.length === 0) return [];
    if (rangeDays === 0) return rows;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (rangeDays - 1));
    const pad = (n: number) => String(n).padStart(2, '0');
    const cutoffKey = `${cutoff.getFullYear()}-${pad(cutoff.getMonth() + 1)}-${pad(cutoff.getDate())}`;
    return rows.filter((r) => r.date >= cutoffKey);
  }, [rows, rangeDays]);

  // Track which metrics actually have non-null data in the filtered window
  const availableMetrics = useMemo(() => {
    const set = new Set<InsightMetricKey>();
    for (const r of filteredRows) {
      for (const m of METRIC_CATALOG) {
        if (r[m.key] !== null && r[m.key] !== undefined) {
          set.add(m.key);
        }
      }
    }
    return set;
  }, [filteredRows]);

  const isNormalized = manualNormalize || selectedMetrics.length >= 3;

  // Build Recharts data with optional 7-day rolling avg for weightLb / bodyFatPct
  // and normalized 0-100 values when comparing 3+ metrics
  const chartData = useMemo<ChartPoint[]>(() => {
    if (filteredRows.length === 0) return [];

    // Compute 7-day rolling averages for weight and bodyFat
    const rollingWeight: Array<number | null> = [];
    const rollingBodyFat: Array<number | null> = [];

    for (let i = 0; i < filteredRows.length; i++) {
      const windowSlice = filteredRows.slice(Math.max(0, i - 6), i + 1);
      const wVals = windowSlice
        .map((r) => r.weightLb)
        .filter((v): v is number => v !== null);
      rollingWeight.push(
        wVals.length >= 2
          ? Math.round((wVals.reduce((s, v) => s + v, 0) / wVals.length) * 10) /
              10
          : filteredRows[i].weightLb
      );

      const bfVals = windowSlice
        .map((r) => r.bodyFatPct)
        .filter((v): v is number => v !== null);
      rollingBodyFat.push(
        bfVals.length >= 2
          ? Math.round(
              (bfVals.reduce((s, v) => s + v, 0) / bfVals.length) * 10
            ) / 10
          : filteredRows[i].bodyFatPct
      );
    }

    // Min/max bounds per active metric for normalized overlay mode
    const bounds = new Map<string, { min: number; max: number }>();
    for (const key of selectedMetrics) {
      const vals = filteredRows
        .map((r) => r[key])
        .filter((v): v is number => v !== null);
      if (vals.length > 0) {
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        bounds.set(key, { min, max });
      }
    }

    const normalizeVal = (key: string, val: number | null): number | null => {
      if (val === null) return null;
      const b = bounds.get(key);
      if (!b) return null;
      if (b.max === b.min) return 50;
      return Math.round(((val - b.min) / (b.max - b.min)) * 1000) / 10;
    };

    return filteredRows.map((row, idx) => {
      const raw: Record<string, number | null> = {};
      const point: ChartPoint = {
        date: row.date,
        shortDate: formatShortDate(row.date),
        notes: row.notes || '',
        raw,
      };

      for (const m of METRIC_CATALOG) {
        const val = row[m.key];
        raw[m.key] = val;
        point[m.key] = isNormalized ? normalizeVal(m.key, val) : val;
      }

      raw.weightLbAvg = rollingWeight[idx];
      raw.bodyFatPctAvg = rollingBodyFat[idx];
      point.weightLbAvg = isNormalized
        ? normalizeVal('weightLb', rollingWeight[idx])
        : rollingWeight[idx];
      point.bodyFatPctAvg = isNormalized
        ? normalizeVal('bodyFatPct', rollingBodyFat[idx])
        : rollingBodyFat[idx];

      return point;
    });
  }, [filteredRows, selectedMetrics, isNormalized]);

  const toggleMetric = (key: InsightMetricKey) => {
    setSelectedMetrics((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return [...prev, key];
    });
  };

  const handleAsk = async (promptOverride?: string) => {
    const q = (promptOverride ?? question).trim();
    if (!q) return;
    if (promptOverride) setQuestion(promptOverride);

    setAsking(true);
    setAskError(null);

    try {
      const res = await fetch('/api/insights/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          rows: filteredRows.length > 0 ? filteredRows : rows,
          targets,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAskError(data.error || `Could not analyze trends (HTTP ${res.status}).`);
        return;
      }
      setAskResult(data as InsightsAskResponse);
    } catch {
      setAskError('Network error while asking Gemini for insights.');
    } finally {
      setAsking(false);
    }
  };

  const applySuggestedOverlay = () => {
    const suggestion = askResult?.suggestedOverlay;
    if (!suggestion || !Array.isArray(suggestion.metrics)) return;
    const valid = suggestion.metrics.filter((m) => METRIC_BY_KEY.has(m));
    if (valid.length > 0) {
      setSelectedMetrics(valid);
    }
    if (suggestion.days <= 7) setRangeDays(7);
    else if (suggestion.days <= 14) setRangeDays(14);
    else if (suggestion.days <= 30) setRangeDays(30);
    else if (suggestion.days <= 90) setRangeDays(90);
    else setRangeDays(0);
  };

  if (!authenticated || !driveConnected) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-6">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <TrendingUp className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-zinc-100">
            Trends &amp; AI Insights
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-zinc-400">
            KetoLog automatically creates and manages a private{' '}
            <strong className="text-zinc-200">KetoLog/KetoLog History</strong>{' '}
            Google Sheet in your Drive, syncing exact Net Carbs alongside Weight,
            Body Fat, Calories Burned, Steps, Sleep, Resting HR, and Hydration
            from Google Health.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {!authenticated && (
              <a
                href="/api/auth/login"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400"
              >
                <LogIn className="h-4 w-4" />
                Connect Google Health
              </a>
            )}
            {!driveConnected && (
              <a
                href="/api/auth/login?service=drive"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400"
              >
                <LogIn className="h-4 w-4" />
                {driveExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              </a>
            )}
          </div>
        </div>
      </section>
    );
  }

  const leftMetric = METRIC_BY_KEY.get(selectedMetrics[0]);
  const rightMetric =
    !isNormalized && selectedMetrics.length === 2
      ? METRIC_BY_KEY.get(selectedMetrics[1])
      : undefined;

  return (
    <section className="mx-auto max-w-2xl space-y-4 px-3 py-4 pb-12 sm:px-4">
      {/* Sync & Sheet Status Bar */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
              <BarChart3 className="h-4 w-4 text-sky-400" />
              KetoLog History Sync
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {sheetExists
                ? `${rows.length} day${rows.length === 1 ? '' : 's'} saved in KetoLog/KetoLog History`
                : 'Tap Sync to auto-create your KetoLog History Google Sheet.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSync(14)}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50"
            >
              {syncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {syncing ? 'Syncing...' : 'Sync 14d'}
            </button>

            <button
              type="button"
              onClick={() => handleSync(30)}
              disabled={syncing}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-zinc-100 disabled:opacity-50"
            >
              30d Backfill
            </button>

            {spreadsheetUrl && (
              <a
                href={spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-sky-400 transition hover:border-sky-500/40"
              >
                Sheet
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {syncMessage && (
          <p className="mt-2 text-[11px] text-sky-300">{syncMessage}</p>
        )}

        {error && (
          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {syncWarnings.length > 0 && (
          <div className="mt-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Partial metric notice</span>
              {hasScopeGap && (
                <a
                  href="/api/auth/login"
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-300"
                >
                  Reconnect Google Health
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              )}
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-200/80">
              {syncWarnings.slice(0, 4).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Interactive Multi-Line Trends Card */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Date Range Pills */}
          <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
            {([7, 14, 30, 90, 0] as RangeOption[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setRangeDays(opt)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  rangeDays === opt
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt === 0 ? 'All' : `${opt}D`}
              </button>
            ))}
          </div>

          {/* Preset Views */}
          <div className="flex flex-wrap items-center gap-1">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setSelectedMetrics(preset.metrics)}
                className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-sky-500/40 hover:text-sky-300"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scale & Smoothing Toggles */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={isNormalized}
                disabled={selectedMetrics.length >= 3}
                onChange={(e) => setManualNormalize(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-sky-500"
              />
              <span>
                Normalize (0–100%)
                {selectedMetrics.length >= 3 ? ' · Auto' : ''}
              </span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showRollingAvg}
                onChange={(e) => setShowRollingAvg(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-700 bg-zinc-900 accent-sky-500"
              />
              <span>7d Trend Avg</span>
            </label>
          </div>
          <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
            <SlidersHorizontal className="h-3 w-3" />
            {selectedMetrics.length} overlaid
          </span>
        </div>

        {/* Chart Area */}
        <div className="mt-3 h-64 w-full">
          {loadingData && rows.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-zinc-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
              Loading history from Google Sheets...
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 px-4 text-center">
              <p className="text-sm font-medium text-zinc-300">
                No trend data yet
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Click <strong className="text-zinc-300">Sync 14d</strong> or{' '}
                <strong className="text-zinc-300">30d Backfill</strong> above to
                pull your nutrition &amp; health stats into KetoLog History.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 8, right: rightMetric ? 8 : 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#27272a"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: '#71717a', fontSize: 10 }}
                  axisLine={{ stroke: '#27272a' }}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  yAxisId="left"
                  domain={isNormalized ? [0, 100] : ['auto', 'auto']}
                  tick={{
                    fill: isNormalized ? '#71717a' : leftMetric?.color || '#a1a1aa',
                    fontSize: 10,
                  }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (isNormalized ? `${v}%` : String(v))}
                />
                {rightMetric && (
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={['auto', 'auto']}
                    tick={{ fill: rightMetric.color, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                )}

                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const pt = payload[0]?.payload as ChartPoint | undefined;
                    if (!pt) return null;
                    return (
                      <div className="rounded-xl border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-xl">
                        <p className="mb-1 font-semibold text-zinc-200">
                          {pt.shortDate}{' '}
                          <span className="font-normal text-zinc-500">
                            ({pt.date})
                          </span>
                        </p>
                        <div className="space-y-0.5 tabular-nums">
                          {selectedMetrics.map((key) => {
                            const meta = METRIC_BY_KEY.get(key);
                            if (!meta) return null;
                            const realVal = pt.raw[key] ?? null;
                            return (
                              <div
                                key={key}
                                className="flex items-center justify-between gap-4"
                              >
                                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: meta.color }}
                                  />
                                  {meta.label}
                                </span>
                                <span className="font-semibold text-zinc-100">
                                  {formatMetricValue(key, realVal)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        {pt.notes && (
                          <p className="mt-1.5 border-t border-zinc-800 pt-1 text-[11px] italic text-zinc-400">
                            Note: {pt.notes}
                          </p>
                        )}
                      </div>
                    );
                  }}
                />

                {selectedMetrics.map((key, idx) => {
                  const meta = METRIC_BY_KEY.get(key);
                  if (!meta) return null;
                  const yAxisId =
                    !isNormalized && idx === 1 && selectedMetrics.length === 2
                      ? 'right'
                      : 'left';

                  return (
                    <Line
                      key={key}
                      type="monotone"
                      yAxisId={yAxisId}
                      dataKey={key}
                      name={meta.label}
                      stroke={meta.color}
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: meta.color, strokeWidth: 0 }}
                      activeDot={{ r: 4.5, strokeWidth: 0 }}
                      connectNulls={true}
                    />
                  );
                })}

                {showRollingAvg && selectedMetrics.includes('weightLb') && (
                  <Line
                    type="monotone"
                    yAxisId="left"
                    dataKey="weightLbAvg"
                    name="Weight (7d Avg)"
                    stroke="#38bdf8"
                    strokeOpacity={0.55}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls={true}
                  />
                )}

                {showRollingAvg && selectedMetrics.includes('bodyFatPct') && (
                  <Line
                    type="monotone"
                    yAxisId={
                      !isNormalized &&
                      selectedMetrics.length === 2 &&
                      selectedMetrics[1] === 'bodyFatPct'
                        ? 'right'
                        : 'left'
                    }
                    dataKey="bodyFatPctAvg"
                    name="Body Fat (7d Avg)"
                    stroke="#a78bfa"
                    strokeOpacity={0.55}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    connectNulls={true}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Toggleable Metric Chips */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-800/80 pt-3">
          {METRIC_CATALOG.map((m) => {
            const active = selectedMetrics.includes(m.key);
            const hasData = availableMetrics.has(m.key);
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => toggleMetric(m.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-[0.97] ${
                  active
                    ? 'border-zinc-600 bg-zinc-800 text-zinc-100'
                    : hasData
                      ? 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                      : 'border-zinc-800/50 bg-zinc-950/40 text-zinc-600 hover:text-zinc-400'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active || hasData ? m.color : '#3f3f46',
                  }}
                />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Natural Language Insights: Ask Your Data */}
      <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-zinc-100">
            Ask Your Data
          </h3>
        </div>
        <p className="mt-0.5 text-[11px] text-zinc-400">
          Ask Gemini about patterns across your synced nutrition, weight, sleep,
          activity, and Google Sheet notes.
        </p>

        {/* Starter Question Chips */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking || rows.length === 0}
              onClick={() => handleAsk(q)}
              className="rounded-xl border border-zinc-800 bg-zinc-950/80 px-2.5 py-1.5 text-left text-[11px] text-zinc-300 transition hover:border-sky-500/40 hover:text-sky-300 disabled:opacity-40"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Custom Question Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="mt-3 flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 pl-3 focus-within:border-sky-500/60"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={asking || rows.length === 0}
            placeholder={
              rows.length === 0
                ? 'Sync Health Data first to ask questions...'
                : 'Ask anything about your trends...'
            }
            className="flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={asking || rows.length === 0 || !question.trim()}
            aria-label="Ask Gemini about your trends"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400 disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {asking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
            ) : (
              <>
                <Send className="h-3 w-3" />
                Ask
              </>
            )}
          </button>
        </form>

        {asking && (
          <div className="mt-2.5 overflow-hidden rounded-lg border border-sky-500/30 bg-sky-500/10">
            <div className="h-1 w-full overflow-hidden bg-sky-950">
              <div className="animate-progress-slide h-full w-1/3 rounded-full bg-sky-400" />
            </div>
            <p className="px-3 py-1.5 text-[11px] text-sky-200">
              Analyzing {filteredRows.length || rows.length} days of synced
              metrics with Gemini...
            </p>
          </div>
        )}

        {askError && (
          <div className="mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {askError}
          </div>
        )}

        {askResult && !asking && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-sky-500/20 bg-zinc-950/90 p-3.5">
            <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-200">
              {askResult.answer}
            </p>

            {askResult.keyFindings.length > 0 && (
              <ul className="space-y-1 border-t border-zinc-800/80 pt-2.5 text-xs text-zinc-300">
                {askResult.keyFindings.map((finding, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />
                    <span>{finding}</span>
                  </li>
                ))}
              </ul>
            )}

            {askResult.suggestedOverlay &&
              askResult.suggestedOverlay.metrics.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
                  <span className="text-[11px] text-zinc-400">
                    Suggested view: {askResult.suggestedOverlay.reason}
                  </span>
                  <button
                    type="button"
                    onClick={applySuggestedOverlay}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500 hover:text-zinc-950"
                  >
                    <TrendingUp className="h-3 w-3" />
                    Overlay on Chart
                  </button>
                </div>
              )}
          </div>
        )}
      </div>
    </section>
  );
}
