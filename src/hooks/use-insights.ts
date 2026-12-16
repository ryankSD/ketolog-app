import { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  buildChartData,
  filterRowsByRange,
  findAvailableMetrics,
  isKnownMetric,
  toRangeOption,
  type RangeOption,
} from '@/lib/insights';
import type {
  DailySummaryRow,
  DailyTargets,
  InsightMetricKey,
  InsightsAskResponse,
} from '@/lib/types';

interface InsightsOptions {
  authenticated: boolean;
  driveConnected: boolean;
  targets: DailyTargets;
  onHealthExpired: (message?: string) => void;
  onDriveExpired: () => void;
}

/** History from the Google Sheet, the chart view, and questions about it. */
export function useInsights({
  authenticated,
  driveConnected,
  targets,
  onHealthExpired,
  onDriveExpired,
}: InsightsOptions) {
  const [rows, setRows] = useState<DailySummaryRow[]>([]);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(null);
  const [sheetExists, setSheetExists] = useState(false);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncWarnings, setSyncWarnings] = useState<string[]>([]);
  const [hasScopeGap, setHasScopeGap] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rangeDays, setRangeDays] = useState<RangeOption>(30);
  const [selectedMetrics, setSelectedMetrics] = useState<InsightMetricKey[]>([
    'weightLb',
    'netCarbsGrams',
  ]);
  const [manualNormalize, setManualNormalize] = useState(false);
  const [showRollingAvg, setShowRollingAvg] = useState(true);

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [askResult, setAskResult] = useState<InsightsAskResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await api.getHistory();
    setLoading(false);

    if (result.ok) {
      setSheetExists(result.data.exists);
      setSpreadsheetUrl(result.data.spreadsheetUrl);
      setRows(result.data.rows);
    } else if (api.isDriveAuthExpired(result)) {
      onDriveExpired();
    } else {
      setError(
        api.describeFailure(
          result,
          'Could not load KetoLog History',
          'Network error while reading KetoLog History spreadsheet.'
        )
      );
    }
  }, [onDriveExpired]);

  useEffect(() => {
    if (driveConnected) void load();
  }, [driveConnected, load]);

  const sync = async (days: number) => {
    if (!authenticated || !driveConnected) return;
    setSyncing(true);
    setError(null);
    setSyncMessage(null);
    setSyncWarnings([]);
    setHasScopeGap(false);

    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const result = await api.syncHistory(days, timeZone);
    setSyncing(false);

    if (!result.ok) {
      if (api.isDriveAuthExpired(result)) {
        onDriveExpired();
      } else if (result.status === 401) {
        onHealthExpired(result.error);
      } else {
        setError(
          api.describeFailure(
            result,
            'Sync failed',
            'Network error while syncing Health data to Google Sheets.'
          )
        );
      }
      return;
    }

    const { updatedDatesCount } = result.data;
    setSheetExists(true);
    setSpreadsheetUrl(result.data.spreadsheetUrl);
    setRows(result.data.rows);
    setSyncWarnings(result.data.warnings);
    setHasScopeGap(result.data.hasScopeGap);
    setSyncMessage(
      `Synced ${updatedDatesCount} day${updatedDatesCount === 1 ? '' : 's'} into KetoLog History.`
    );
  };

  const visibleRows = useMemo(
    () => filterRowsByRange(rows, rangeDays),
    [rows, rangeDays]
  );

  const availableMetrics = useMemo(
    () => findAvailableMetrics(visibleRows),
    [visibleRows]
  );

  // Three or more metrics can't share two axes, so they are always normalized
  const mustNormalize = selectedMetrics.length >= 3;
  const isNormalized = manualNormalize || mustNormalize;

  const chartData = useMemo(
    () => buildChartData(visibleRows, selectedMetrics, isNormalized),
    [visibleRows, selectedMetrics, isNormalized]
  );

  /** Adds or removes a metric, always keeping at least one. */
  const toggleMetric = (key: InsightMetricKey) => {
    setSelectedMetrics((prev) => {
      if (!prev.includes(key)) return [...prev, key];
      return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
    });
  };

  const ask = async (suggested?: string) => {
    const text = (suggested ?? question).trim();
    if (!text) return;
    if (suggested) setQuestion(suggested);

    setAsking(true);
    setAskError(null);
    const result = await api.askInsights(
      text,
      visibleRows.length > 0 ? visibleRows : rows,
      targets
    );
    setAsking(false);

    if (result.ok) {
      setAskResult(result.data);
    } else {
      setAskError(
        api.describeFailure(
          result,
          'Could not analyze trends',
          'Network error while asking Gemini for insights.'
        )
      );
    }
  };

  const applySuggestedOverlay = () => {
    const suggestion = askResult?.suggestedOverlay;
    if (!suggestion || !Array.isArray(suggestion.metrics)) return;
    const valid = suggestion.metrics.filter(isKnownMetric);
    if (valid.length > 0) setSelectedMetrics(valid);
    setRangeDays(toRangeOption(suggestion.days));
  };

  return {
    rows,
    visibleRows,
    spreadsheetUrl,
    sheetExists,
    loading,
    syncing,
    syncMessage,
    syncWarnings,
    hasScopeGap,
    error,
    rangeDays,
    selectedMetrics,
    availableMetrics,
    mustNormalize,
    isNormalized,
    showRollingAvg,
    chartData,
    question,
    asking,
    askError,
    askResult,
    sync,
    setRangeDays,
    setSelectedMetrics,
    toggleMetric,
    setManualNormalize,
    setShowRollingAvg,
    setQuestion,
    ask,
    applySuggestedOverlay,
  };
}
