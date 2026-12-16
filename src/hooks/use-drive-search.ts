import { useCallback, useEffect, useState } from 'react';
import { describeFailure, type ApiResult } from '@/lib/api-client';

interface DriveSearchOptions<T> {
  enabled: boolean;
  query: string;
  /** Must be stable (useCallback); changing it runs the search again. */
  search: (query: string) => Promise<ApiResult<T[]>>;
  onExpired: () => void;
  /** Plural noun for error messages, e.g. "files" */
  noun: string;
}

/** Searches Drive as the user types, waiting for a short pause first. */
export function useDriveSearch<T>({
  enabled,
  query,
  search,
  onExpired,
  noun,
}: DriveSearchOptions<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    const result = await search(query);
    setLoading(false);

    if (result.ok) {
      setItems(result.data);
    } else if (result.status === 401) {
      onExpired();
    } else {
      setError(
        describeFailure(
          result,
          `Could not load Google Drive ${noun}`,
          `Network error while loading Google Drive ${noun}.`
        )
      );
    }
  }, [enabled, query, search, onExpired, noun]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void run(), 250);
    return () => window.clearTimeout(timer);
  }, [enabled, run]);

  return { items, loading, error, refresh: run };
}
