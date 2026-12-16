'use client';

import {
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
import { ErrorNotice } from './ui/notice';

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
      <section className="mx-auto max-w-2xl px-4 py-6">
        <div className="rounded-2xl border border-line bg-surface/60 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent-bright">
            <TrendingUp className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-ink">
            Trends &amp; AI Insights
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-ink-muted">
            KetoLog automatically creates and manages a private{' '}
            <strong className="text-ink">KetoLog/KetoLog History</strong>{' '}
            Google Sheet in your Drive, syncing exact Net Carbs alongside Weight,
            Body Fat, Calories Burned, Steps, Sleep, Resting HR, and Hydration
            from Google Health.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {!authenticated && (
              <ButtonLink href={LOGIN_URLS.health}>
                <LogIn className="h-4 w-4" />
                Connect Google Health
              </ButtonLink>
            )}
            {!driveConnected && (
              <ButtonLink href={LOGIN_URLS.drive}>
                <LogIn className="h-4 w-4" />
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
    <section className="mx-auto max-w-2xl space-y-4 px-3 py-4 pb-12 sm:px-4">
      {/* Sync & Sheet Status Bar */}
      <div className="rounded-2xl border border-line/90 bg-surface/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <BarChart3 className="h-4 w-4 text-accent-bright" />
              KetoLog History Sync
            </h2>
            <p className="mt-0.5 text-caption text-ink-muted">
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
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              {syncing ? 'Syncing...' : 'Sync 14d'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => insights.sync(30)}
              disabled={syncing}
            >
              30d Backfill
            </Button>

            {spreadsheetUrl && (
              <ButtonLink
                variant="secondary"
                size="sm"
                href={spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Sheet
                <ExternalLink className="h-3 w-3" />
              </ButtonLink>
            )}
          </div>
        </div>

        {insights.syncMessage && (
          <p className="mt-2 text-caption text-accent-ink">{insights.syncMessage}</p>
        )}

        {insights.error && (
          <ErrorNotice className="mt-2.5">{insights.error}</ErrorNotice>
        )}

        {syncWarnings.length > 0 && (
          <div className="mt-2.5 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-caption text-warning-ink">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Partial metric notice</span>
              {insights.hasScopeGap && (
                <a
                  href={LOGIN_URLS.health}
                  className="inline-flex items-center gap-1 min-h-11 rounded-lg bg-warning-bright px-3 text-caption font-semibold text-on-accent hover:bg-warning-bright"
                >
                  Reconnect Google Health
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              )}
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-warning-ink/80">
              {syncWarnings.slice(0, 4).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Interactive Multi-Line Trends Card */}
      <div className="rounded-2xl border border-line/90 bg-surface/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Date Range Pills */}
          <div className="flex items-center gap-1 rounded-xl border border-line bg-canvas p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => insights.setRangeDays(opt)}
                className={`min-h-11 min-w-11 rounded-lg px-2 text-caption font-semibold transition ${
                  rangeDays === opt
                    ? 'bg-accent/20 text-accent-ink'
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
                className="min-h-11 rounded-lg border border-line bg-canvas px-3 text-caption font-medium text-ink-soft transition hover:border-accent/40 hover:text-accent-ink"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scale & Smoothing Toggles */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-caption text-ink-muted">
          <div className="flex items-center gap-3">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={isNormalized}
                disabled={insights.mustNormalize}
                onChange={(e) => insights.setManualNormalize(e.target.checked)}
                className="h-5 w-5 accent-accent"
              />
              <span>
                Normalize (0–100%)
                {insights.mustNormalize ? ' · Auto' : ''}
              </span>
            </label>

            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showRollingAvg}
                onChange={(e) => insights.setShowRollingAvg(e.target.checked)}
                className="h-5 w-5 accent-accent"
              />
              <span>7d Trend Avg</span>
            </label>
          </div>
          <span className="inline-flex items-center gap-1 text-caption text-ink-subtle">
            <SlidersHorizontal className="h-3 w-3" />
            {selectedMetrics.length} overlaid
          </span>
        </div>

        {/* Chart Area */}
        <div className="mt-3 h-64 w-full">
          {insights.loading && rows.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-ink-muted">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent-bright" />
              Loading history from Google Sheets...
            </div>
          ) : chartData.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 text-center">
              <p className="text-sm font-medium text-ink-soft">
                No trend data yet
              </p>
              <p className="mt-1 text-xs text-ink-subtle">
                Click <strong className="text-ink-soft">Sync 14d</strong> or{' '}
                <strong className="text-ink-soft">30d Backfill</strong> above to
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
                  tick={{ fill: 'var(--color-ink-subtle)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-line)' }}
                  tickLine={false}
                  minTickGap={18}
                />
                <YAxis
                  yAxisId="left"
                  domain={isNormalized ? [0, 100] : ['auto', 'auto']}
                  tick={{
                    fill: isNormalized
                      ? 'var(--color-ink-subtle)'
                      : leftMetric?.color || 'var(--color-ink-muted)',
                    fontSize: 12,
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
                    tick={{ fill: rightMetric.color, fontSize: 12 }}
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
                      <div className="rounded-xl border border-line-strong bg-canvas/95 px-3 py-2 text-xs shadow-xl">
                        <p className="mb-1 font-semibold text-ink">
                          {pt.shortDate}{' '}
                          <span className="font-normal text-ink-subtle">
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
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/80 pt-3">
          {METRIC_CATALOG.map((m) => {
            const active = selectedMetrics.includes(m.key);
            const hasData = insights.availableMetrics.has(m.key);
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => insights.toggleMetric(m.key)}
                className={`inline-flex items-center min-h-11 gap-1.5 rounded-full border px-3 text-caption font-medium transition active:scale-[0.97] ${
                  active
                    ? 'border-line-strong bg-raised text-ink'
                    : hasData
                      ? 'border-line bg-canvas/70 text-ink-muted hover:border-line-strong hover:text-ink'
                      : 'border-line/50 bg-canvas/40 text-ink-subtle hover:text-ink-muted'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active || hasData ? m.color : 'var(--color-line-strong)',
                  }}
                />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Natural Language Insights: Ask Your Data */}
      <div className="rounded-2xl border border-line/90 bg-surface/70 p-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent-bright" />
          <h3 className="text-sm font-semibold text-ink">
            Ask Your Data
          </h3>
        </div>
        <p className="mt-0.5 text-caption text-ink-muted">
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
              onClick={() => insights.ask(q)}
              className="min-h-11 rounded-xl border border-line bg-canvas/80 px-3 py-1.5 text-left text-caption text-ink-soft transition hover:border-accent/40 hover:text-accent-ink disabled:opacity-40"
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
          className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-canvas p-1.5 pl-3 focus-within:border-accent/60"
        >
          <input
            type="text"
            value={insights.question}
            onChange={(e) => insights.setQuestion(e.target.value)}
            disabled={asking || rows.length === 0}
            placeholder={
              rows.length === 0
                ? 'Sync Health Data first to ask questions...'
                : 'Ask anything about your trends...'
            }
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={asking || rows.length === 0 || !insights.question.trim()}
            aria-label="Ask Gemini about your trends"
            className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent transition hover:bg-accent-bright disabled:bg-raised disabled:text-ink-subtle"
          >
            {asking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-bright" />
            ) : (
              <>
                <Send className="h-3 w-3" />
                Ask
              </>
            )}
          </button>
        </form>

        {asking && (
          <div className="mt-2.5 overflow-hidden rounded-lg border border-accent/30 bg-accent/10">
            <div className="h-1 w-full overflow-hidden bg-accent/15">
              <div className="animate-progress-slide h-full w-1/3 rounded-full bg-accent-bright" />
            </div>
            <p className="px-3 py-1.5 text-caption text-accent-ink">
              Analyzing {visibleRows.length || rows.length} days of synced
              metrics with Gemini...
            </p>
          </div>
        )}

        {insights.askError && (
          <ErrorNotice className="mt-2.5">{insights.askError}</ErrorNotice>
        )}

        {askResult && !asking && (
          <div className="mt-3 space-y-2.5 rounded-xl border border-accent/20 bg-canvas/90 p-3.5">
            <p className="whitespace-pre-line text-xs leading-relaxed text-ink">
              {askResult.answer}
            </p>

            {askResult.keyFindings.length > 0 && (
              <ul className="space-y-1 border-t border-line/80 pt-2.5 text-xs text-ink-soft">
                {askResult.keyFindings.map((finding, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-bright" />
                    <span>{finding}</span>
                  </li>
                ))}
              </ul>
            )}

            {askResult.suggestedOverlay &&
              askResult.suggestedOverlay.metrics.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-2.5">
                  <span className="text-caption text-ink-muted">
                    Suggested view: {askResult.suggestedOverlay.reason}
                  </span>
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={insights.applySuggestedOverlay}
                  >
                    <TrendingUp className="h-3 w-3" />
                    Overlay on Chart
                  </Button>
                </div>
              )}
          </div>
        )}
      </div>
    </section>
  );
}
