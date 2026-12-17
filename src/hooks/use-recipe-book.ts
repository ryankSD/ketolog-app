import { useCallback, useEffect, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  EMPTY_BOOK,
  isAhead,
  mergeBooks,
  sanitizeRecipeBook,
  stampChanges,
} from '@/lib/recipe-book';
import type { RecipeBook } from '@/lib/recipe-types';
import { readStorage, writeStorage } from '@/lib/storage';

const STORAGE_KEY = 'ketolog_recipe_book_v1';

export type SyncState = 'saved' | 'saving' | 'offline';

function loadBook(): RecipeBook {
  try {
    return sanitizeRecipeBook(JSON.parse(readStorage(STORAGE_KEY) ?? 'null'));
  } catch {
    return EMPTY_BOOK;
  }
}

/**
 * Recipes, leftovers, scheduled food and remembered foods. Kept on the device first, then
 * merged with the copy in Drive, so nothing is lost while Drive is away.
 */
export function useRecipeBook(
  driveConnected: boolean,
  onDriveExpired: () => void
) {
  const [book, setBook] = useState<RecipeBook>(EMPTY_BOOK);
  const [syncState, setSyncState] = useState<SyncState>('offline');
  const bookRef = useRef<RecipeBook>(EMPTY_BOOK);

  const commit = useCallback((next: RecipeBook) => {
    bookRef.current = next;
    setBook(next);
    writeStorage(STORAGE_KEY, JSON.stringify(next));
  }, []);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    bookRef.current = loadBook();
    setBook(bookRef.current);
  }, []);

  const hasUnsaved = useRef(false);
  const syncing = useRef(false);

  /** One request at a time. Changes made meanwhile go in the next one. */
  const sync = useCallback(async () => {
    if (!driveConnected) {
      setSyncState('offline');
      return;
    }
    if (syncing.current) return;
    syncing.current = true;
    do {
      const isSaving = hasUnsaved.current;
      hasUnsaved.current = false;
      if (isSaving) setSyncState('saving');
      const result = isSaving
        ? await api.saveRecipeBook(bookRef.current)
        : await api.getRecipeBook();
      if (!result.ok) {
        if (isSaving) hasUnsaved.current = true;
        setSyncState('offline');
        if (api.isDriveAuthExpired(result)) onDriveExpired();
        break;
      }
      const merged = mergeBooks(bookRef.current, result.data);
      commit(merged);
      if (!isSaving && isAhead(merged, result.data)) hasUnsaved.current = true;
      if (!hasUnsaved.current) setSyncState('saved');
    } while (hasUnsaved.current);
    syncing.current = false;
  }, [commit, driveConnected, onDriveExpired]);

  // On startup, and on coming back, when another device may have changed it
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    void sync();
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
    };
  }, [sync]);

  const update = useCallback(
    (change: (book: RecipeBook) => RecipeBook) => {
      const before = bookRef.current;
      const after = change(before);
      if (after === before) return;
      commit(stampChanges(before, after, Date.now()));
      hasUnsaved.current = true;
      void sync();
    },
    [commit, sync]
  );

  return { book, update, syncState, sync };
}

export type RecipeBookStore = ReturnType<typeof useRecipeBook>;
