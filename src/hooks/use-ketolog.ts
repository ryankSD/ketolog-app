import { useCallback, useEffect, useState } from 'react';
import { getAuthStatus } from '@/lib/api-client';
import { consumeAuthRedirect } from '@/lib/auth-redirect';
import { makeFavoriteKey } from '@/lib/client-utils';
import type { FavoriteTaps } from '@/lib/favorite-taps';
import type { FavoriteFoodItem, NutritionLogEntry } from '@/lib/types';
import { useAuth } from './use-auth';
import { useFoodLog } from './use-food-log';
import { useMealComposer } from './use-meal-composer';
import { usePreferences } from './use-preferences';
import { useRecipeBook } from './use-recipe-book';
import { useRecipeChat } from './use-recipe-chat';
import { useRecipeFinish } from './use-recipe-finish';
import { useToast } from './use-toast';

/** Everything the app shell needs, with the startup sequence that links it. */
export function useKetoLog() {
  const [error, setError] = useState<string | null>(null);
  const auth = useAuth();
  const preferences = usePreferences(auth.status.driveConnected);
  const recipeBook = useRecipeBook(
    auth.status.driveConnected,
    auth.markDriveExpired
  );
  const { toast, show: showToast, dismiss: dismissToast } = useToast();
  // Here rather than on its screen, so an answer still arrives after leaving
  const recipeChat = useRecipeChat(recipeBook);
  const recipeFinish = useRecipeFinish(
    recipeBook,
    auth,
    preferences,
    showToast
  );
  const foodLog = useFoodLog(auth, setError, showToast, dismissToast);
  const composer = useMealComposer(auth, preferences, foodLog, setError);

  const { finishCheck, markHealthExpired, signOut: endSession, signOutDrive } = auth;
  const {
    restore,
    favorites,
    favoriteKeys,
    toggleFavorite: toggle,
    restoreFavorites,
  } = preferences;
  const { reload, clear: clearLog } = foodLog;
  const { openDrivePicker, clearAttachments, clearDriveAttachments } = composer;

  useEffect(() => {
    const redirect = consumeAuthRedirect();
    if (redirect.errorMessage) setError(redirect.errorMessage);
    if (redirect.driveJustConnected) openDrivePicker();
  }, [openDrivePicker]);

  // Check sign-in once, then load the log and any newer Drive backup
  useEffect(() => {
    let active = true;

    async function start() {
      const result = await getAuthStatus();
      if (!active) return;

      const status = result.ok ? result.data : null;
      finishCheck(status);
      if (!status) return;

      if (status.driveConnected) void restore();
      if (status.expired) {
        markHealthExpired(
          'Your Google Health session expired. Reconnect to keep logging.'
        );
      } else if (status.authenticated) {
        await reload();
      }
    }

    void start();
    return () => {
      active = false;
    };
  }, [finishCheck, markHealthExpired, reload, restore]);

  const sync = useCallback(async () => {
    if (await reload()) showToast('Log is up to date');
  }, [reload, showToast]);

  const toggleFavorite = useCallback(
    (entry: NutritionLogEntry) => {
      const key = makeFavoriteKey(entry.foodDisplayName);
      const wasFavorite = favoriteKeys.has(key);
      toggle(entry);
      if (wasFavorite) {
        showToast('Removed from favorites', () =>
          restoreFavorites(favorites, [key])
        );
      } else {
        showToast('Added to favorites');
      }
    },
    [favoriteKeys, favorites, restoreFavorites, showToast, toggle]
  );

  /** Opens a favorite to review, or logs it, as set for where it was tapped. */
  const tapFavorite = (favorite: FavoriteFoodItem, from: keyof FavoriteTaps) => {
    if (preferences.favoriteTaps[from] === 'log') foodLog.quickLog(favorite);
    else composer.startFavorite(favorite);
  };

  const signOut = useCallback(async () => {
    await endSession();
    clearLog();
    clearAttachments();
  }, [endSession, clearLog, clearAttachments]);

  const disconnectDrive = useCallback(async () => {
    await signOutDrive();
    clearDriveAttachments();
  }, [signOutDrive, clearDriveAttachments]);

  const dismissError = useCallback(() => setError(null), []);

  return {
    auth,
    preferences,
    recipeBook,
    recipeChat,
    recipeFinish,
    foodLog,
    composer,
    toast,
    dismissToast,
    error,
    dismissError,
    sync,
    toggleFavorite,
    tapFavorite,
    signOut,
    disconnectDrive,
  };
}

export type KetoLog = ReturnType<typeof useKetoLog>;
