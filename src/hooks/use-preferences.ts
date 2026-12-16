import { useCallback, useEffect, useMemo, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  loadDailyTargets,
  loadFavorites,
  loadLocalConfigUpdatedAt,
  loadRecipesFolder,
  loadSaveMealPhotos,
  makeFavoriteKey,
  saveDailyTargets,
  saveFavorites,
  saveLocalConfigUpdatedAt,
  saveRecipesFolder,
  saveSaveMealPhotos,
  toFavoriteFoodItem,
} from '@/lib/client-utils';
import {
  DEFAULT_DAILY_TARGETS,
  type AppBackupPayload,
  type DailyTargets,
  type DriveFolderConfig,
  type FavoriteFoodItem,
  type NutritionLogEntry,
  type ParsedFoodItem,
} from '@/lib/types';

/**
 * Targets, favorites and Drive preferences. Stored on the device, and copied
 * to Google Drive after each change while Drive is connected.
 */
export function usePreferences(driveConnected: boolean) {
  const [targets, setTargets] = useState<DailyTargets>(DEFAULT_DAILY_TARGETS);
  const [recipesFolder, setRecipesFolder] = useState<DriveFolderConfig | null>(
    null
  );
  const [saveMealPhotos, setSaveMealPhotos] = useState(false);
  const [favorites, setFavorites] = useState<FavoriteFoodItem[]>([]);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    setTargets(loadDailyTargets());
    setFavorites(loadFavorites());
    setRecipesFolder(loadRecipesFolder());
    setSaveMealPhotos(loadSaveMealPhotos());
  }, []);

  const applyBackup = useCallback((backup: AppBackupPayload) => {
    if (backup.targets) {
      setTargets(backup.targets);
      saveDailyTargets(backup.targets);
    }
    setRecipesFolder(backup.recipesFolder ?? null);
    saveRecipesFolder(backup.recipesFolder ?? null);
    setSaveMealPhotos(Boolean(backup.saveMealPhotos));
    saveSaveMealPhotos(Boolean(backup.saveMealPhotos));
    if (Array.isArray(backup.favorites)) {
      setFavorites(backup.favorites);
      saveFavorites(backup.favorites);
    }
    saveLocalConfigUpdatedAt(backup.updatedAt || Date.now());
  }, []);

  const backUp = useCallback(
    async (override: Partial<AppBackupPayload> = {}): Promise<boolean> => {
      if (!driveConnected) return false;
      const now = Date.now();
      saveLocalConfigUpdatedAt(now);
      const result = await api.saveBackup({
        targets,
        recipesFolder,
        saveMealPhotos,
        favorites,
        ...override,
        version: 1,
        updatedAt: now,
      });
      return result.ok;
    },
    [driveConnected, targets, recipesFolder, saveMealPhotos, favorites]
  );

  /** Applies the Drive backup if it is newer than this device, or if forced. */
  const restore = useCallback(
    async (force = false): Promise<boolean> => {
      const result = await api.getBackup();
      if (!result.ok || !result.data) return false;
      if (force || result.data.updatedAt > loadLocalConfigUpdatedAt()) {
        applyBackup(result.data);
      }
      return true;
    },
    [applyBackup]
  );

  const changeFavorites = useCallback(
    (change: (prev: FavoriteFoodItem[]) => FavoriteFoodItem[]) => {
      setFavorites((prev) => {
        const next = change(prev);
        saveFavorites(next);
        void backUp({ favorites: next });
        return next;
      });
    },
    [backUp]
  );

  const upsertFavorites = useCallback(
    (items: ParsedFoodItem[]) => {
      if (items.length === 0) return;
      changeFavorites((prev) => {
        const next = [...prev];
        for (const item of items) {
          const key = makeFavoriteKey(item.foodDisplayName);
          const existingIdx = next.findIndex(
            (f) => makeFavoriteKey(f.foodDisplayName) === key
          );
          const fav = toFavoriteFoodItem(item);
          if (existingIdx >= 0) {
            next[existingIdx] = { ...fav, id: next[existingIdx].id };
          } else {
            next.unshift(fav);
          }
        }
        return next;
      });
    },
    [changeFavorites]
  );

  const toggleFavorite = useCallback(
    (entry: NutritionLogEntry) => {
      const key = makeFavoriteKey(entry.foodDisplayName);
      const isSame = (f: FavoriteFoodItem) =>
        makeFavoriteKey(f.foodDisplayName) === key;
      changeFavorites((prev) =>
        prev.some(isSame)
          ? prev.filter((f) => !isSame(f))
          : [toFavoriteFoodItem(entry), ...prev]
      );
    },
    [changeFavorites]
  );

  const removeFavorite = useCallback(
    (id: string) => changeFavorites((prev) => prev.filter((f) => f.id !== id)),
    [changeFavorites]
  );

  const saveFavorite = useCallback(
    (data: Omit<FavoriteFoodItem, 'id' | 'createdAt'>, existingId?: string) => {
      changeFavorites((prev) =>
        existingId
          ? prev.map((f) => (f.id === existingId ? { ...f, ...data } : f))
          : [
              {
                ...data,
                id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                createdAt: Date.now(),
              },
              ...prev,
            ]
      );
    },
    [changeFavorites]
  );

  const updateTargets = useCallback(
    (next: DailyTargets) => {
      setTargets(next);
      saveDailyTargets(next);
      void backUp({ targets: next });
    },
    [backUp]
  );

  const updateRecipesFolder = useCallback(
    (folder: DriveFolderConfig | null) => {
      setRecipesFolder(folder);
      saveRecipesFolder(folder);
      void backUp({ recipesFolder: folder });
    },
    [backUp]
  );

  const updateSaveMealPhotos = useCallback(
    (enabled: boolean) => {
      setSaveMealPhotos(enabled);
      saveSaveMealPhotos(enabled);
      void backUp({ saveMealPhotos: enabled });
    },
    [backUp]
  );

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((f) => makeFavoriteKey(f.foodDisplayName))),
    [favorites]
  );

  return {
    targets,
    recipesFolder,
    saveMealPhotos,
    favorites,
    favoriteKeys,
    backUp,
    restore,
    upsertFavorites,
    toggleFavorite,
    removeFavorite,
    saveFavorite,
    updateTargets,
    updateRecipesFolder,
    updateSaveMealPhotos,
  };
}

export type Preferences = ReturnType<typeof usePreferences>;
