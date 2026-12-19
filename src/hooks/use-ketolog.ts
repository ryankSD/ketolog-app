import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getAuthStatus, isDriveAuthExpired } from '@/lib/api-client';
import { consumeAuthRedirect } from '@/lib/auth-redirect';
import { makeFavoriteKey } from '@/lib/client-utils';
import type { FavoriteTaps } from '@/lib/favorite-taps';
import type { FavoriteFoodItem, NutritionLogEntry } from '@/lib/types';
import { useAuth } from './use-auth';
import { useFoodLog } from './use-food-log';
import { useMealComposer } from './use-meal-composer';
import { usePreferences } from './use-preferences';
import { useRecipeBook } from './use-recipe-book';
import { useRecipeChat, type FileReader } from './use-recipe-chat';
import { RECIPE_FAVORITE_PREFIX, useRecipes, type Recipes } from './use-recipes';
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
  const saveFromFile = useRef<Recipes['saveFromFile']>(() => null);
  const fileReader: FileReader = {
    onRead: (draft, file, isOpen) => {
      const saved = saveFromFile.current(draft, file);
      if (saved) {
        showToast(
          draft.baseId
            ? `Updated ${saved.title} from Drive`
            : isOpen
              ? 'Saved to your recipes'
              : `${saved.title} is in your recipes`
        );
      }
      return saved;
    },
    onFailed: (file, isOpen, failure) => {
      if (failure && isDriveAuthExpired(failure)) auth.markDriveExpired();
      if (!isOpen) showToast(`Couldn’t read ${file.name}. Open it to try again.`);
    },
  };
  const recipeChat = useRecipeChat(recipeBook, preferences.foodPreferences, fileReader);
  const foodLog = useFoodLog(auth, setError, showToast, dismissToast);
  const recipes = useRecipes(recipeBook, foodLog, auth, preferences, showToast);
  saveFromFile.current = recipes.saveFromFile;
  const composer = useMealComposer(
    auth,
    preferences,
    foodLog,
    setError,
    recipes.book.recipes,
    recipes.takeLogged
  );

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
    if (redirect.driveJustConnected && !redirect.isBackOnRecipes) openDrivePicker();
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
    setError(null);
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

  /** Starred recipes first, then the other favorites. */
  const allFavorites = useMemo(
    () => [...recipes.favorites, ...favorites],
    [favorites, recipes.favorites]
  );

  /**
   * Opens a favorite to review, or logs it, as set for where it was tapped. A
   * starred recipe logs its current version, from the leftovers if any.
   */
  const tapFavorite = (favorite: FavoriteFoodItem, from: keyof FavoriteTaps) => {
    const isLog = preferences.favoriteTaps[from] === 'log';
    if (favorite.id.startsWith(RECIPE_FAVORITE_PREFIX)) {
      const recipeId = favorite.id.slice(RECIPE_FAVORITE_PREFIX.length);
      if (isLog) recipes.quickLog(recipeId);
      else recipes.startLog({ recipeId });
    } else if (isLog) foodLog.quickLog(favorite);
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
    recipes,
    foodLog,
    composer,
    toast,
    showToast,
    dismissToast,
    error,
    dismissError,
    sync,
    toggleFavorite,
    allFavorites,
    tapFavorite,
    signOut,
    disconnectDrive,
  };
}

export type KetoLog = ReturnType<typeof useKetoLog>;
