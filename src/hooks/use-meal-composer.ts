import { useCallback, useState } from 'react';
import * as api from '@/lib/api-client';
import {
  createDateForLocalKey,
  favoriteToFoodItem,
  getLocalIsoWithOffset,
  getUtcOffsetSeconds,
  inferMealTypeForDate,
} from '@/lib/client-utils';
import { compressImageFile } from '@/lib/image-utils';
import { getRecipeTotals } from '@/lib/recipe-math';
import type { Recipe } from '@/lib/recipe-types';
import { applySavedRecipes } from '@/lib/saved-recipe-items';
import type {
  DriveFileItem,
  FavoriteFoodItem,
  MatchedDriveFile,
  MediaAttachment,
  NutritionLogEntry,
  ParsedFoodItem,
} from '@/lib/types';
import type { Auth } from './use-auth';
import type { FoodLog } from './use-food-log';
import type { Preferences } from './use-preferences';

const MAX_PHOTOS = 4;
const MAX_DRIVE_FILES = 3;

/** The entry being reviewed before it is saved. */
export interface EntryReview {
  mode: 'create' | 'edit' | 'manual' | 'favorite';
  items: ParsedFoodItem[];
  editingResourceName?: string;
  matchedDriveFiles?: MatchedDriveFile[];
}

/** Describing a meal, parsing it, and reviewing it before saving. */
export function useMealComposer(
  auth: Auth,
  preferences: Preferences,
  foodLog: FoodLog,
  setError: (message: string | null) => void,
  /** Saved recipes, which the chat checks by name before Drive */
  savedRecipes: Recipe[],
  /** After saving foods that came from saved recipes */
  onRecipesLogged: (items: ParsedFoodItem[]) => void
) {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);

  const [review, setReview] = useState<EntryReview | null>(null);
  const [saving, setSaving] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const openDrivePicker = useCallback(() => setDrivePickerOpen(true), []);
  const closeDrivePicker = useCallback(() => setDrivePickerOpen(false), []);

  const addPhotos = async (fileList: FileList) => {
    const incoming = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)
    );
    if (incoming.length === 0) {
      setError('Please select a valid image file.');
      return;
    }

    const photoCount = attachments.filter((a) => a.kind === 'image').length;
    const remainingSlots = Math.max(0, MAX_PHOTOS - photoCount);
    if (remainingSlots === 0) {
      setError(`You can attach up to ${MAX_PHOTOS} photos at a time.`);
      return;
    }

    setProcessingPhoto(true);
    setError(null);

    try {
      const processed: MediaAttachment[] = [];
      for (const file of incoming.slice(0, remainingSlots)) {
        const compressed = await compressImageFile(file);
        processed.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'image',
          name: file.name || 'Photo',
          mimeType: compressed.mimeType,
          data: compressed.data,
          previewUrl: compressed.previewUrl,
        });
      }
      setAttachments((prev) => [...prev, ...processed]);
    } catch {
      setError('Could not prepare photo. Please try another image.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  /** Attaches a Drive file, or removes it if it is already attached. */
  const toggleDriveFile = (file: DriveFileItem) => {
    setDrivePickerOpen(false);
    if (attachments.some((a) => a.driveFileId === file.id)) {
      setAttachments((prev) => prev.filter((a) => a.driveFileId !== file.id));
      return;
    }
    if (attachments.filter((a) => a.kind !== 'image').length >= MAX_DRIVE_FILES) {
      setError(
        `You can attach up to ${MAX_DRIVE_FILES} Google Drive files at a time.`
      );
      return;
    }
    const isDoc = file.mimeType === 'application/vnd.google-apps.document';
    setAttachments((prev) => [
      ...prev,
      {
        id: `drive-${file.id}`,
        kind: isDoc ? 'drive-doc' : 'drive-pdf',
        name: file.name,
        mimeType: file.mimeType,
        driveFileId: file.id,
      },
    ]);
  };

  const removeAttachment = (id: string) =>
    setAttachments((prev) => prev.filter((a) => a.id !== id));

  const clearAttachments = useCallback(() => setAttachments([]), []);

  const clearDriveAttachments = useCallback(
    () => setAttachments((prev) => prev.filter((a) => a.kind === 'image')),
    []
  );

  const parse = async () => {
    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;

    setParsing(true);
    setError(null);
    setReviewError(null);

    const images = attachments.flatMap((a) =>
      a.kind === 'image' && a.data
        ? [{ mimeType: a.mimeType, data: a.data, name: a.name }]
        : []
    );
    const driveFiles = attachments.flatMap((a) =>
      a.kind !== 'image' && a.driveFileId
        ? [{ id: a.driveFileId, name: a.name, mimeType: a.mimeType }]
        : []
    );

    const result = await api.parseFood({
      input: trimmed,
      // The prompt names the day being viewed, so the meal is logged to that day
      currentLocalTime: getLocalIsoWithOffset(
        createDateForLocalKey(foodLog.selectedDateKey)
      ),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      recentLogs: foodLog.entries,
      ...(preferences.recipesFolder
        ? { recipesFolderId: preferences.recipesFolder.id }
        : {}),
      ...(savedRecipes.length > 0
        ? {
            savedRecipes: savedRecipes.map((r) => ({
              id: r.id,
              title: r.title,
              servings: r.portionsMade,
            })),
          }
        : {}),
      ...(images.length > 0 ? { images } : {}),
      ...(driveFiles.length > 0 ? { driveFiles } : {}),
    });
    setParsing(false);

    if (!result.ok) {
      if (api.isDriveAuthExpired(result)) {
        auth.markDriveExpired();
        setDrivePickerOpen(true);
        return;
      }
      setError(
        api.describeFailure(
          result,
          'Could not parse meal',
          'Network error while parsing your meal.'
        )
      );
      return;
    }

    if (result.data.items.length === 0) {
      setError(
        'Gemini did not find any food items to log. Try adding more detail.'
      );
      return;
    }
    const items = applySavedRecipes(result.data.items, savedRecipes, new Date());
    setReview({ mode: 'create', ...result.data, items });
    // A saved recipe with foods that have no nutrition logs low numbers
    const incomplete = savedRecipes.flatMap((recipe) => {
      if (!items.some((item) => item.recipeId === recipe.id)) return [];
      const { missing } = getRecipeTotals(recipe);
      return missing.length > 0 ? [`${recipe.title} (${missing.join(', ')})`] : [];
    });
    if (incomplete.length > 0) {
      setReviewError(
        `Not counted, with no nutrition: ${incomplete.join('; ')}. These numbers are low.`
      );
    }
  };

  const startManualEntry = () => {
    const when = createDateForLocalKey(foodLog.selectedDateKey);
    setReviewError(null);
    setReview({
      mode: 'manual',
      items: [
        {
          foodDisplayName: '',
          timestamp: when.toISOString(),
          utcOffsetSeconds: getUtcOffsetSeconds(when),
          mealType: inferMealTypeForDate(when),
          calories: 0,
          totalFatGrams: 0,
          proteinGrams: 0,
          totalCarbsGrams: 0,
          dietaryFiberGrams: 0,
          sugarAlcoholsGrams: 0,
          netCarbsGrams: 0,
        },
      ],
    });
  };

  /** Opens a favorite to adjust the amount, meal or time before saving. */
  const startFavorite = (favorite: FavoriteFoodItem) => {
    setReviewError(null);
    setReview({
      mode: 'favorite',
      items: [favoriteToFoodItem(favorite, foodLog.selectedDateKey)],
    });
  };

  const startEdit = (entry: NutritionLogEntry) => {
    setReviewError(null);
    setReview({
      mode: 'edit',
      editingResourceName: entry.name,
      items: [
        {
          foodDisplayName: entry.foodDisplayName,
          timestamp: entry.timestamp,
          mealType: entry.mealType,
          calories: entry.calories,
          totalFatGrams: entry.totalFatGrams,
          proteinGrams: entry.proteinGrams,
          totalCarbsGrams: entry.totalCarbsGrams,
          dietaryFiberGrams: entry.dietaryFiberGrams,
          sugarAlcoholsGrams: entry.sugarAlcoholsGrams,
          netCarbsGrams: entry.netCarbsGrams,
          otherNutrients: entry.otherNutrients,
        },
      ],
    });
  };

  const cancelReview = () => {
    if (saving) return;
    setReview(null);
    setReviewError(null);
  };

  /** Copies meal photos to Drive in the background, if turned on in Settings. */
  const archivePhotos = (firstItem: ParsedFoodItem) => {
    if (!preferences.saveMealPhotos || !auth.status.driveConnected) return;
    const photos = attachments.flatMap((a) =>
      a.kind === 'image' && a.data
        ? [
            {
              base64: a.data,
              mimeType: a.mimeType,
              foodName: firstItem.foodDisplayName || 'meal',
              timestamp: firstItem.timestamp,
            },
          ]
        : []
    );
    if (photos.length > 0) void api.uploadMealPhotos(photos);
  };

  const confirmReview = async (
    items: ParsedFoodItem[],
    itemsToFavorite: ParsedFoodItem[]
  ) => {
    if (!review || items.length === 0) return;

    if (!auth.status.authenticated) {
      setReviewError(
        'Connect your Google account first to save entries to Google Health.'
      );
      return;
    }

    setSaving(true);
    setReviewError(null);

    const editingName =
      review.mode === 'edit' ? review.editingResourceName : undefined;
    const result = editingName
      ? await api.updateNutritionLog(editingName, items[0])
      : await api.createNutritionLogs(items);

    if (!result.ok) {
      setSaving(false);
      if (result.status === 401) {
        setReview(null);
        auth.markHealthExpired(result.error);
        return;
      }
      const details =
        result.details && typeof result.details === 'object'
          ? ` — ${JSON.stringify(result.details)}`
          : '';
      setReviewError(
        api.describeFailure(
          result,
          'Failed to save entry',
          'Network error while saving to Google Health.'
        ) + details
      );
      return;
    }

    preferences.upsertFavorites(itemsToFavorite);
    setReview(null);
    if (!editingName) {
      const fromRecipes = items.filter((item) => item.recipeId);
      if (fromRecipes.length > 0) onRecipesLogged(fromRecipes);
    }
    // Only a meal described in the bar uses up what was typed there
    if (review.mode === 'create') {
      archivePhotos(items[0]);
      setInput('');
      setAttachments([]);
    }
    // An edit can move a food, which changes the day it came from too
    const changed = editingName ? [...review.items, ...items] : items;
    await foodLog.refreshAfterSave(changed.map((item) => item.timestamp));
    setSaving(false);
  };

  return {
    input,
    setInput,
    attachments,
    processingPhoto,
    parsing,
    drivePickerOpen,
    review,
    saving,
    reviewError,
    openDrivePicker,
    closeDrivePicker,
    addPhotos,
    toggleDriveFile,
    removeAttachment,
    clearAttachments,
    clearDriveAttachments,
    parse,
    startManualEntry,
    startFavorite,
    startEdit,
    cancelReview,
    confirmReview,
  };
}

export type MealComposer = ReturnType<typeof useMealComposer>;
