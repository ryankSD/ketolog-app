import { useCallback, useEffect, useRef, useState } from 'react';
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
  /** What `items` answer, so old ones aren't taken for the current search's */
  const [answered, setAnswered] = useState<{ query: string; search: unknown } | null>(null);
  const latest = useRef(0);

  const run = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    const id = ++latest.current;
    const result = await search(query);
    // A newer search is on its way, and answers can arrive out of order
    if (id !== latest.current) return;
    setLoading(false);

    if (result.ok) {
      setItems(result.data);
      setAnswered({ query, search });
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

  return {
    items,
    loading,
    error,
    refresh: run,
    /** The query `items` are for, or null if there are none from this search */
    answeredQuery: answered?.search === search ? answered.query : null,
  };
}
