'use client';

import {
  ChevronDown,
  ExternalLink,
  Loader2,
  LogIn,
  RefreshCcw,
  Send,
} from 'lucide-react';
import { useInsights } from '@/hooks/use-insights';
import { LOGIN_URLS } from '@/lib/api-client';
import type { DailyTargets } from '@/lib/types';
import { Button, ButtonLink } from './ui/button';
import { Notice } from './ui/notice';
import { WeekTable } from './WeekTable';

interface InsightsTabProps {
  authenticated: boolean;
  driveConnected: boolean;
  driveExpired: boolean;
  targets: DailyTargets;
  onHealthExpired: (msg?: string) => void;
  onDriveExpired: () => void;
}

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
    weeks,
    spreadsheetUrl,
    sheetExists,
    syncing,
    syncWarnings,
    syncCollapsed,
    asking,
    askResult,
  } = insights;

  if (!authenticated || !driveConnected) {
    return (
      <section>
        <div className="rounded-panel bg-surface p-5">
          <h2 className="text-title font-bold leading-tight">
            Week by week
          </h2>
          <p className="mt-2 max-w-prose text-meta text-ink-muted">
            KetoLog automatically creates and manages a private{' '}
            <strong className="text-ink">KetoLog/KetoLog History</strong>{' '}
            Google Sheet in your Drive, syncing exact Net Carbs alongside Weight,
            Exercise, Calories Burned, Steps, Sleep, Resting HR, and Hydration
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

  return (
    <section className="space-y-3">
      {/* Sync & Sheet Status Bar */}
      <div className="rounded-panel bg-surface p-4">
        {/* The button's ::after makes the whole header the tap target */}
        <div className="relative flex min-h-12 items-center justify-between gap-3">
          <div>
            <h2 className="text-total font-bold">
              <button
                type="button"
                aria-expanded={!syncCollapsed}
                aria-controls="history-sync"
                onClick={insights.toggleSyncCollapsed}
                className="text-left after:absolute after:-inset-2"
              >
                KetoLog History Sync
              </button>
            </h2>
            <p className="mt-0.5 text-note text-ink-muted">
              {sheetExists
                ? `${rows.length} day${rows.length === 1 ? '' : 's'} saved in KetoLog/KetoLog History`
                : 'Tap Sync to auto-create your KetoLog History Google Sheet.'}
            </p>
          </div>
          <ChevronDown
            aria-hidden
            className={`pointer-events-none shrink-0 text-ink-muted transition-transform duration-250 ease-settle ${
              syncCollapsed ? '' : 'rotate-180'
            }`}
          />
        </div>

        <div id="history-sync" hidden={syncCollapsed}>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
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

          {insights.syncMessage && (
            <p className="mt-2 text-note text-ink-muted">
              {insights.syncMessage}
            </p>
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

        {/* Outside the section so a failure still shows while it is closed */}
        {insights.error && (
          <Notice className="mt-2.5 bg-field">{insights.error}</Notice>
        )}
      </div>

      <div className="rounded-panel bg-surface p-4">
        <h2 className="text-total font-bold">Week by week</h2>
        {weeks.length > 0 ? (
          <>
            <p className="mb-3 mt-0.5 text-note text-ink-muted">
              Food is a daily average of full days you logged, so today
              isn&rsquo;t counted yet.
            </p>
            <WeekTable weeks={weeks} targets={targets} />
          </>
        ) : (
          <p className="mt-0.5 text-note text-ink-muted">
            {insights.loading
              ? 'Loading your history…'
              : 'Nothing saved yet. Use 30d Backfill above to bring in your last 30 days.'}
          </p>
        )}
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
              Analyzing {rows.length} days of synced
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

          </div>
        )}
      </div>
    </section>
  );
}
