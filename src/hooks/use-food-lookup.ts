import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import { compressImageFile } from '@/lib/image-utils';
import type { LabelValues } from '@/lib/label';
import type { FoodMatch } from '@/lib/recipe-types';

/** Finding an ingredient's nutrition by hand: a search, or a label photo. */
export function useFoodLookup() {
  const [results, setResults] = useState<FoodMatch[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the latest request may show its answer
  const latest = useRef(0);

  useEffect(
    () => () => {
      latest.current = -1;
    },
    []
  );

  /** Null if it failed or found nothing, undefined if a newer request began. */
  const run = useCallback(
    async <T>(
      task: () => Promise<api.ApiResult<T>>,
      problem: string
    ): Promise<T | null | undefined> => {
      const id = ++latest.current;
      setBusy(true);
      setError(null);
      const result = await task();
      if (latest.current !== id) return undefined;
      setBusy(false);
      if (result.ok) return result.data;
      setError(
        api.describeFailure(
          result,
          problem,
          'Couldn’t reach KetoLog. Check your connection and try again.'
        )
      );
      return null;
    },
    []
  );

  /** USDA foods first, then a web search for a label if there are none. */
  const search = useCallback(
    async (query: string) => {
      const term = query.trim();
      if (!term) return;
      setResults(null);
      const foods = await run(async () => {
        const found = await api.searchFoods(term);
        if (!found.ok || found.data.length > 0) return found;
        const label = await api.findLabel(term);
        if (!label.ok) return label;
        return { ok: true, data: label.data ? [label.data] : [] };
      }, 'The search didn’t work');
      if (foods) setResults(foods);
    },
    [run]
  );

  const searchLabel = useCallback(
    async (query: string) => {
      const label = await run(
        () => api.findLabel(query.trim()),
        'The label search didn’t work'
      );
      if (label) setResults((foods) => [label, ...(foods ?? [])]);
      return Boolean(label);
    },
    [run]
  );

  const readPhoto = useCallback(
    async (file: File): Promise<LabelValues | null> => {
      let photo: { mimeType: string; data: string };
      try {
        const { mimeType, data } = await compressImageFile(file);
        photo = { mimeType, data };
      } catch {
        setError('That photo couldn’t be opened. Try another one.');
        return null;
      }
      let wasRead = false;
      const label = await run(async () => {
        const result = await api.readLabelPhoto(photo);
        wasRead = result.ok;
        return result;
      }, 'The photo couldn’t be read');
      if (label === null && wasRead) {
        setError(
          'The label couldn’t be read. Try a closer photo, or type the numbers.'
        );
      }
      return label ?? null;
    },
    [run]
  );

  return { results, busy, error, search, searchLabel, readPhoto };
}
