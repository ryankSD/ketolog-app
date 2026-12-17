import { useCallback, useState } from 'react';
import * as api from '@/lib/api-client';
import { addPortions } from '@/lib/fridge';
import type { Recipe } from '@/lib/recipe-types';
import type { useAuth } from './use-auth';
import type { usePreferences } from './use-preferences';
import type { RecipeBookStore } from './use-recipe-book';
import type { ShowToast } from './use-toast';

export interface FinishedRecipe {
  title: string;
  /** A date for each serving, or null for no plan */
  days: Array<string | null>;
}

export interface UnsavedDoc {
  recipe: Recipe;
  message: string;
}

/**
 * Saves a finished recipe and its servings at once, then makes its Google Doc
 * in the background.
 */
export function useRecipeFinish(
  { update }: Pick<RecipeBookStore, 'update'>,
  auth: ReturnType<typeof useAuth>,
  { recipesFolder }: Pick<ReturnType<typeof usePreferences>, 'recipesFolder'>,
  showToast: ShowToast
) {
  const [unsavedDoc, setUnsavedDoc] = useState<UnsavedDoc | null>(null);
  const { driveConnected } = auth.status;
  const { markDriveExpired } = auth;
  const folderId = recipesFolder?.id ?? null;

  const saveDoc = useCallback(
    async (recipe: Recipe) => {
      setUnsavedDoc(null);
      const result = await api.saveRecipeDoc(recipe, folderId);
      if (!result.ok) {
        if (api.isDriveAuthExpired(result)) markDriveExpired();
        setUnsavedDoc({
          recipe,
          message: `“${recipe.title}” is saved in KetoLog, but its Google Doc wasn’t made. ${api.describeFailure(
            result,
            'Google Drive didn’t accept it',
            'Check your connection.'
          )}`,
        });
        return;
      }
      const driveFileId = result.data;
      if (!driveFileId) return;
      update((book) => ({
        ...book,
        recipes: book.recipes.map((r) =>
          r.id === recipe.id ? { ...r, driveFileId } : r
        ),
      }));
    },
    [folderId, markDriveExpired, update]
  );

  const finish = useCallback(
    (draft: Recipe, { title, days }: FinishedRecipe) => {
      const recipe: Recipe = { ...draft, title, portionsMade: days.length };
      update((book) => ({
        ...book,
        recipes: [...book.recipes.filter((r) => r.id !== recipe.id), recipe],
        portions: addPortions(
          book.portions,
          recipe,
          days,
          days.map((_, i) => `${recipe.id}-${i + 1}`)
        ),
      }));
      if (driveConnected) {
        showToast('Recipe saved');
        void saveDoc(recipe);
      } else {
        showToast('Saved on this phone. Connect Drive to back it up.');
      }
    },
    [driveConnected, saveDoc, showToast, update]
  );

  return {
    finish,
    unsavedDoc,
    retryDoc: () => {
      if (unsavedDoc) void saveDoc(unsavedDoc.recipe);
    },
    dismissUnsavedDoc: () => setUnsavedDoc(null),
  };
}
