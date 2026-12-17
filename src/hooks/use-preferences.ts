import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  loadDailyTargets,
  loadFavoriteTaps,
  loadFavorites,
  loadFoodPreferences,
  loadLocalConfigUpdatedAt,
  loadRecipesFolder,
  loadSaveMealPhotos,
  makeFavoriteKey,
  saveDailyTargets,
  saveFavoriteTaps,
  saveFavorites,
  saveFoodPreferences,
  saveLocalConfigUpdatedAt,
  saveRecipesFolder,
  saveSaveMealPhotos,
  toFavoriteFoodItem,
} from '@/lib/client-utils';
import {
  DEFAULT_FAVORITE_TAPS,
  readFavoriteTaps,
  type FavoriteTaps,
} from '@/lib/favorite-taps';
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
  const [favoriteTaps, setFavoriteTaps] = useState(DEFAULT_FAVORITE_TAPS);
  const [favorites, setFavorites] = useState<FavoriteFoodItem[]>([]);
  const [foodPreferences, setFoodPreferences] = useState<string[]>([]);
  const favoritesRef = useRef<FavoriteFoodItem[]>([]);

  const replaceFavorites = useCallback((next: FavoriteFoodItem[]) => {
    favoritesRef.current = next;
    setFavorites(next);
  }, []);

  // Loaded after mount because storage isn't available while server rendering
  useEffect(() => {
    setTargets(loadDailyTargets());
    replaceFavorites(loadFavorites());
    setRecipesFolder(loadRecipesFolder());
    setSaveMealPhotos(loadSaveMealPhotos());
    setFavoriteTaps(loadFavoriteTaps());
    setFoodPreferences(loadFoodPreferences());
  }, [replaceFavorites]);

  const applyBackup = useCallback((backup: AppBackupPayload) => {
    if (backup.targets) {
      setTargets(backup.targets);
      saveDailyTargets(backup.targets);
    }
    setRecipesFolder(backup.recipesFolder ?? null);
    saveRecipesFolder(backup.recipesFolder ?? null);
    setSaveMealPhotos(Boolean(backup.saveMealPhotos));
    saveSaveMealPhotos(Boolean(backup.saveMealPhotos));
    const taps = readFavoriteTaps(backup.favoriteTaps);
    setFavoriteTaps(taps);
    saveFavoriteTaps(taps);
    if (Array.isArray(backup.favorites)) {
      replaceFavorites(backup.favorites);
      saveFavorites(backup.favorites);
    }
    if (backup.foodPreferences) {
      setFoodPreferences(backup.foodPreferences);
      saveFoodPreferences(backup.foodPreferences);
    }
    saveLocalConfigUpdatedAt(backup.updatedAt || Date.now());
  }, [replaceFavorites]);

  /**
   * One upload at a time, and only the newest waits. Moving a favorite several
   * places makes a change per step, and an older upload must not finish last.
   */
  const uploading = useRef<Promise<boolean> | null>(null);
  const nextUpload = useRef<AppBackupPayload | null>(null);
  const upload = useCallback((payload: AppBackupPayload): Promise<boolean> => {
    nextUpload.current = payload;
    uploading.current ??= (async () => {
      let ok = false;
      while (nextUpload.current) {
        const next = nextUpload.current;
        nextUpload.current = null;
        ok = (await api.saveBackup(next)).ok;
      }
      uploading.current = null;
      return ok;
    })();
    return uploading.current;
  }, []);

  const backUp = useCallback(
    async (override: Partial<AppBackupPayload> = {}): Promise<boolean> => {
      if (!driveConnected) return false;
      const now = Date.now();
      saveLocalConfigUpdatedAt(now);
      return upload({
        targets,
        recipesFolder,
        saveMealPhotos,
        favoriteTaps,
        favorites: favoritesRef.current,
        foodPreferences,
        ...override,
        version: 1,
        updatedAt: now,
      });
    },
    [
      driveConnected,
      targets,
      recipesFolder,
      saveMealPhotos,
      favoriteTaps,
      foodPreferences,
      upload,
    ]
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
      const next = change(favoritesRef.current);
      replaceFavorites(next);
      saveFavorites(next);
      void backUp();
    },
    [backUp, replaceFavorites]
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

  /** Puts back favorites removed since `before`, where they were. */
  const restoreFavorites = useCallback(
    (before: FavoriteFoodItem[], keys: string[]) =>
      changeFavorites((prev) => {
        const next = [...prev];
        before.forEach((fav, i) => {
          const key = makeFavoriteKey(fav.foodDisplayName);
          const exists = next.some(
            (f) => makeFavoriteKey(f.foodDisplayName) === key
          );
          if (keys.includes(key) && !exists) next.splice(i, 0, fav);
        });
        return next;
      }),
    [changeFavorites]
  );

  const removeFavorite = useCallback(
    (id: string) => changeFavorites((prev) => prev.filter((f) => f.id !== id)),
    [changeFavorites]
  );

  /** Puts favorites in the given order. Any not listed keep theirs, at the end. */
  const reorderFavorites = useCallback(
    (ids: string[]) =>
      changeFavorites((prev) => {
        const byId = new Map(prev.map((f) => [f.id, f]));
        const ordered = ids.flatMap((id) => byId.get(id) ?? []);
        const listed = new Set(ids);
        return [...ordered, ...prev.filter((f) => !listed.has(f.id))];
      }),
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

  const updateFavoriteTaps = useCallback(
    (next: FavoriteTaps) => {
      setFavoriteTaps(next);
      saveFavoriteTaps(next);
      void backUp({ favoriteTaps: next });
    },
    [backUp]
  );

  const updateFoodPreferences = useCallback(
    (next: string[]) => {
      setFoodPreferences(next);
      saveFoodPreferences(next);
      void backUp({ foodPreferences: next });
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
    favoriteTaps,
    favorites,
    favoriteKeys,
    foodPreferences,
    updateFoodPreferences,
    backUp,
    restore,
    upsertFavorites,
    toggleFavorite,
    restoreFavorites,
    removeFavorite,
    reorderFavorites,
    saveFavorite,
    updateTargets,
    updateRecipesFolder,
    updateSaveMealPhotos,
    updateFavoriteTaps,
  };
}

export type Preferences = ReturnType<typeof usePreferences>;
