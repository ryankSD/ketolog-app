import { useCallback, useEffect, useState } from 'react';
import type { LogSort, SortField } from '@/lib/meals';
import { readStorage, writeStorage } from '@/lib/storage';

const STORAGE_KEY = 'ketolog_log_view_v1';

export interface LogViewOptions {
  sort: LogSort;
  groupByMeal: boolean;
}

const DEFAULT_OPTIONS: LogViewOptions = {
  sort: { field: 'time', direction: 'down' },
  groupByMeal: false,
};

function loadOptions(): LogViewOptions {
  try {
    const saved = JSON.parse(readStorage(STORAGE_KEY) ?? 'null');
    if (!saved) return DEFAULT_OPTIONS;
    return {
      sort: {
        field: saved.sort?.field === 'netCarbs' ? 'netCarbs' : 'time',
        direction: saved.sort?.direction === 'up' ? 'up' : 'down',
      },
      groupByMeal: saved.groupByMeal === true,
    };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

/** How the log is sorted and grouped. Remembered on this device. */
export function useLogView() {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => setOptions(loadOptions()), []);

  const change = useCallback((next: LogViewOptions) => {
    setOptions(next);
    writeStorage(STORAGE_KEY, JSON.stringify(next));
  }, []);

  /** Sorts by a field, or reverses the order if it is already in use. */
  const sortBy = (field: SortField) => {
    const isReversing =
      options.sort.field === field && options.sort.direction === 'down';
    change({
      ...options,
      sort: { field, direction: isReversing ? 'up' : 'down' },
    });
  };

  const toggleGroupByMeal = () =>
    change({ ...options, groupByMeal: !options.groupByMeal });

  return { options, sortBy, toggleGroupByMeal };
}
