import { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '@/lib/api-client';
import { readStorage, writeStorage } from '@/lib/storage';
import type {
  DailySummaryRow,
  DailyTargets,
  InsightsAskResponse,
} from '@/lib/types';
import { buildWeeks } from '@/lib/weeks';

const SYNC_COLLAPSED_STORAGE_KEY = 'ketolog_sync_collapsed_v1';

interface InsightsOptions {
  authenticated: boolean;
  driveConnected: boolean;
  targets: DailyTargets;
  onHealthExpired: (message?: string) => void;
  onDriveExpired: () => void;
}

/** History from the Google Sheet, week by week, and questions about it. */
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
  // Insights only opens after a tap, so storage is available on first render
  const [syncCollapsed, setSyncCollapsed] = useState(
    () => readStorage(SYNC_COLLAPSED_STORAGE_KEY) === 'true'
  );
  const [error, setError] = useState<string | null>(null);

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

  /** Opens or closes the sync section. Remembered on this device. */
  const toggleSyncCollapsed = () => {
    const next = !syncCollapsed;
    setSyncCollapsed(next);
    writeStorage(SYNC_COLLAPSED_STORAGE_KEY, String(next));
  };

  const weeks = useMemo(() => buildWeeks(rows), [rows]);

  const ask = async (suggested?: string) => {
    const text = (suggested ?? question).trim();
    if (!text) return;
    if (suggested) setQuestion(suggested);

    setAsking(true);
    setAskError(null);
    const result = await api.askInsights(text, rows, targets);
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

  return {
    rows,
    weeks,
    spreadsheetUrl,
    sheetExists,
    loading,
    syncing,
    syncMessage,
    syncWarnings,
    hasScopeGap,
    syncCollapsed,
    error,
    question,
    asking,
    askError,
    askResult,
    sync,
    toggleSyncCollapsed,
    setQuestion,
    ask,
  };
}
