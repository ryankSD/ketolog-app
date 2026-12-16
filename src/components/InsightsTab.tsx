'use client';

import {
  ExternalLink,
  Loader2,
  LogIn,
  RefreshCcw,
  Send,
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
import { useInsights } from '@/hooks/use-insights';
import { LOGIN_URLS } from '@/lib/api-client';
import {
  METRIC_BY_KEY,
  METRIC_CATALOG,
  RANGE_OPTIONS,
  formatMetricValue,
  type ChartPoint,
} from '@/lib/insights';
import type { DailyTargets, InsightMetricKey } from '@/lib/types';
import { Button, ButtonLink } from './ui/button';
import { Notice } from './ui/notice';

interface InsightsTabProps {
  authenticated: boolean;
  driveConnected: boolean;
  driveExpired: boolean;
  targets: DailyTargets;
  onHealthExpired: (msg?: string) => void;
  onDriveExpired: () => void;
}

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

export function InsightsTab({
  authenticated,
  driveConnected,
  driveExpired,
  targets,
  onHealthExpired,
  onDriveExpired,
}: InsightsTabProps) {
  const insights = useInsights({
    authenticated,
    driveConnected,
    targets,
    onHealthExpired,
    onDriveExpired,
  });
  const {
    rows,
    visibleRows,
    spreadsheetUrl,
    sheetExists,
    syncing,
    syncWarnings,
    rangeDays,
    selectedMetrics,
    isNormalized,
    showRollingAvg,
    chartData,
    asking,
    askResult,
  } = insights;

  if (!authenticated || !driveConnected) {
    return (
      <section>
        <div className="rounded-panel bg-surface p-5">
          <h2 className="text-title font-bold leading-tight">
            Trends &amp; AI Insights
          </h2>
          <p className="mt-2 max-w-prose text-meta text-ink-muted">
            KetoLog automatically creates and manages a private{' '}
            <strong className="text-ink">KetoLog/KetoLog History</strong>{' '}
            Google Sheet in your Drive, syncing exact Net Carbs alongside Weight,
            Body Fat, Calories Burned, Steps, Sleep, Resting HR, and Hydration
            from Google Health.
          </p>

          <div className="mt-4 grid gap-2.5">
            {!authenticated && (
              <ButtonLink href={LOGIN_URLS.health}>
                <LogIn />
                Connect Google Health
              </ButtonLink>
            )}
            {!driveConnected && (
              <ButtonLink href={LOGIN_URLS.drive}>
                <LogIn />
                {driveExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              </ButtonLink>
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
    <section className="space-y-3">
      {/* Sync & Sheet Status Bar */}
      <div className="rounded-panel bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-total font-bold">
              KetoLog History Sync
            </h2>
            <p className="mt-0.5 text-note text-ink-muted">
              {sheetExists
                ? `${rows.length} day${rows.length === 1 ? '' : 's'} saved in KetoLog/KetoLog History`
                : 'Tap Sync to auto-create your KetoLog History Google Sheet.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              onClick={() => insights.sync(14)}
              disabled={syncing}
            >
              {syncing ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <RefreshCcw className="h-5 w-5" />
              )}
              {syncing ? 'Syncing…' : 'Sync 14d'}
            </Button>

            <Button
              variant="on-surface"
              size="sm"
              onClick={() => insights.sync(30)}
              disabled={syncing}
            >
              30d Backfill
            </Button>

            {spreadsheetUrl && (
              <ButtonLink
                variant="on-surface"
                size="sm"
                href={spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Sheet
                <ExternalLink className="h-4 w-4" />
              </ButtonLink>
            )}
          </div>
        </div>

        {insights.syncMessage && (
          <p className="mt-2 text-note text-ink-muted">{insights.syncMessage}</p>
        )}

        {insights.error && (
          <Notice className="mt-2.5 bg-field">{insights.error}</Notice>
        )}

        {syncWarnings.length > 0 && (
          <div className="mt-2.5 rounded-control bg-field px-3.5 py-3 text-note">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Partial metric notice</span>
              {insights.hasScopeGap && (
                <ButtonLink href={LOGIN_URLS.health} size="sm">
                  Reconnect Google Health
                </ButtonLink>
              )}
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">
              {syncWarnings.slice(0, 4).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Interactive Multi-Line Trends Card */}
      <div className="rounded-panel bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Date Range Pills */}
          <div className="flex items-center gap-1 rounded-control bg-field p-0.5">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                aria-pressed={rangeDays === opt}
                onClick={() => insights.setRangeDays(opt)}
                className={`min-h-12 min-w-12 rounded-control px-2 text-note font-semibold transition duration-150 ${
                  rangeDays === opt
                    ? 'bg-accent text-on-accent'
                    : 'text-ink-muted hover:text-ink'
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
                onClick={() => insights.setSelectedMetrics(preset.metrics)}
                className="min-h-12 rounded-control bg-field px-3.5 text-note font-semibold transition duration-150 active:scale-[0.97]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scale & Smoothing Toggles */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-note text-ink-muted">
          <div className="flex flex-wrap items-center gap-x-4">
            <label className="inline-flex min-h-12 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isNormalized}
                disabled={insights.mustNormalize}
                onChange={(e) => insights.setManualNormalize(e.target.checked)}
                className="h-5 w-5 shrink-0"
              />
              <span>
                Normalize (0–100%)
                {insights.mustNormalize ? ' · Auto' : ''}
              </span>
            </label>

            <label className="inline-flex min-h-12 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showRollingAvg}
                onChange={(e) => insights.setShowRollingAvg(e.target.checked)}
                className="h-5 w-5 shrink-0"
              />
              <span>7d Trend Avg</span>
            </label>
          </div>
          <span className="text-note text-ink-muted">
            {selectedMetrics.length} overlaid
          </span>
        </div>

        {/* Chart Area */}
        <div className="mt-3 h-64 w-full">
          {insights.loading && rows.length === 0 ? (
            <div className="flex h-full items-center justify-center text-meta text-ink-muted">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading history from Google Sheets…
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <p className="text-body font-semibold">
                No trend data yet
              </p>
              <p className="mt-1 text-meta text-ink-muted">
                Tap <strong className="text-ink">Sync 14d</strong> or{' '}
                <strong className="text-ink">30d Backfill</strong> above to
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
                  stroke="var(--color-line)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: 'var(--color-ink-muted)', fontSize: 13 }}
                  axisLine={{ stroke: 'var(--color-line)' }}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  yAxisId="left"
                  domain={isNormalized ? [0, 100] : ['auto', 'auto']}
                  tick={{
                    fill: isNormalized
                      ? 'var(--color-ink-muted)'
                      : leftMetric?.color || 'var(--color-ink-muted)',
                    fontSize: 13,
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
                    tick={{ fill: rightMetric.color, fontSize: 13 }}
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
                      <div className="rounded-control border border-line bg-sheet px-3 py-2 text-caption shadow-pop">
                        <p className="mb-1 font-semibold text-ink">
                          {pt.shortDate}{' '}
                          <span className="font-normal text-ink-muted">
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
                                <span className="inline-flex items-center gap-1.5 text-ink-muted">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: meta.color }}
                                  />
                                  {meta.label}
                                </span>
                                <span className="font-semibold text-ink">
                                  {formatMetricValue(key, realVal)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        {pt.notes && (
                          <p className="mt-1.5 border-t border-line pt-1 text-caption italic text-ink-muted">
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
                    stroke={METRIC_BY_KEY.get('weightLb')?.color}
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
                    stroke={METRIC_BY_KEY.get('bodyFatPct')?.color}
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
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3.5">
          {METRIC_CATALOG.map((m) => {
            const active = selectedMetrics.includes(m.key);
            const hasData = insights.availableMetrics.has(m.key);
            return (
              <button
                key={m.key}
                type="button"
                aria-pressed={active}
                onClick={() => insights.toggleMetric(m.key)}
                className={`inline-flex min-h-12 items-center gap-2 rounded-control border-[1.5px] px-3.5 text-note font-semibold transition duration-150 active:scale-[0.97] ${
                  active
                    ? 'border-accent bg-field text-ink'
                    : hasData
                      ? 'border-transparent bg-field text-ink'
                      : 'border-transparent text-ink-muted'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active || hasData ? m.color : 'var(--color-line)',
                  }}
                />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Natural Language Insights: Ask Your Data */}
      <div className="rounded-panel bg-surface p-4">
        <h2 className="text-total font-bold">Ask your data</h2>
        <p className="mt-0.5 text-note text-ink-muted">
          Ask Gemini about patterns across your synced nutrition, weight, sleep,
          activity, and Google Sheet notes.
        </p>

        {/* Starter Question Chips */}
        <div className="mt-3 flex flex-wrap gap-2">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking || rows.length === 0}
              onClick={() => insights.ask(q)}
              className="min-h-12 rounded-control bg-field px-3.5 py-2 text-left text-note transition duration-150 active:scale-[0.98] disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Custom Question Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void insights.ask();
          }}
          className="mt-3 flex items-center gap-2 rounded-panel border-[1.5px] border-line bg-field p-0.75 pl-3.5 focus-within:border-accent"
        >
          <input
            type="text"
            value={insights.question}
            onChange={(e) => insights.setQuestion(e.target.value)}
            disabled={asking || rows.length === 0}
            aria-label="Question about your trends"
            placeholder={
              rows.length === 0
                ? 'Sync first to ask questions'
                : 'Ask about your trends'
            }
            className="min-h-12 min-w-0 flex-1 bg-transparent text-control outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={asking || rows.length === 0 || !insights.question.trim()}
            aria-label="Ask Gemini about your trends"
            className="inline-flex min-h-12 items-center gap-2 rounded-tile bg-accent px-3.5 text-meta font-semibold text-on-accent transition duration-150 active:scale-95 disabled:opacity-50"
          >
            {asking ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Send className="h-4 w-4" />
                Ask
              </>
            )}
          </button>
        </form>

        {asking && (
          <div className="mt-2.5 overflow-hidden rounded-control bg-field">
            <div className="h-1 w-full overflow-hidden">
              <div className="animate-progress-slide h-full w-1/3 rounded-full bg-accent" />
            </div>
            <p className="px-3.5 py-2.5 text-meta">
              Analyzing {visibleRows.length || rows.length} days of synced
              metrics with Gemini…
            </p>
          </div>
        )}

        {insights.askError && (
          <Notice className="mt-2.5 bg-field">{insights.askError}</Notice>
        )}

        {askResult && !asking && (
          <div className="mt-3 space-y-3 rounded-control bg-field p-3.5">
            <p className="max-w-prose whitespace-pre-line text-meta leading-relaxed">
              {askResult.answer}
            </p>

            {askResult.keyFindings.length > 0 && (
              <ul className="max-w-prose space-y-1.5 border-t border-line pt-3 text-meta">
                {askResult.keyFindings.map((finding, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                    <span>{finding}</span>
                  </li>
                ))}
              </ul>
            )}

            {askResult.suggestedOverlay &&
              askResult.suggestedOverlay.metrics.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-caption text-ink-muted">
                    Suggested view: {askResult.suggestedOverlay.reason}
                  </span>
                  <Button
                    variant="on-surface"
                    size="sm"
                    onClick={insights.applySuggestedOverlay}
                  >
                    <TrendingUp className="h-5 w-5" />
                    Show on chart
                  </Button>
                </div>
              )}
          </div>
        )}
      </div>
    </section>
  );
}
