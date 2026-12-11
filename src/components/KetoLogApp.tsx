'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Flame,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
  Utensils,
  X,
} from 'lucide-react';
import {
  createDateForLocalKey,
  getLast7DayOptions,
  getLocalIsoWithOffset,
  getUtcOffsetSeconds,
  inferMealTypeForDate,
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
  toLocalDateKey,
  type DayOption,
} from '@/lib/client-utils';
import { compressImageFile } from '@/lib/image-utils';
import {
  DEFAULT_DAILY_TARGETS,
  type AppBackupPayload,
  type AuthStatusResponse,
  type DailyTargets,
  type DriveFileItem,
  type DriveFolderConfig,
  type FavoriteFoodItem,
  type MatchedDriveFile,
  type MediaAttachment,
  type NutritionLogEntry,
  type ParsedFoodItem,
} from '@/lib/types';
import { ChatInputBar } from './ChatInputBar';
import { ConfirmationModal } from './ConfirmationModal';
import { DrivePickerModal } from './DrivePickerModal';
import { FavoriteEditorModal } from './FavoriteEditorModal';
import { FoodLogList, type MealFilter } from './FoodLogList';
import { InsightsTab } from './InsightsTab';
import { MacroDashboard } from './MacroDashboard';
import { ReconnectBanner } from './ReconnectBanner';
import { SettingsModal } from './SettingsModal';

interface ModalState {
  mode: 'create' | 'edit' | 'manual';
  items: ParsedFoodItem[];
  editingResourceName?: string;
  matchedDriveFiles?: MatchedDriveFile[];
}

interface FavoriteModalState {
  mode: 'create' | 'edit';
  favorite?: FavoriteFoodItem;
}

export function KetoLogApp() {
  const [targets, setTargets] = useState<DailyTargets>(DEFAULT_DAILY_TARGETS);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    authenticated: false,
    configured: true,
    expired: false,
    driveConnected: false,
    driveExpired: false,
  });
  const [authChecked, setAuthChecked] = useState(false);

  const [recentEntries, setRecentEntries] = useState<NutritionLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);

  const [sessionExpiredBanner, setSessionExpiredBanner] = useState<string | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [parsing, setParsing] = useState(false);

  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'log' | 'insights'>('log');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [recipesFolder, setRecipesFolder] = useState<DriveFolderConfig | null>(
    null
  );
  const [saveMealPhotos, setSaveMealPhotos] = useState(false);
  const [dayOptions, setDayOptions] = useState<DayOption[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [mealFilter, setMealFilter] = useState<MealFilter>('ALL');
  const [favorites, setFavorites] = useState<FavoriteFoodItem[]>([]);
  const [quickLoggingFavoriteId, setQuickLoggingFavoriteId] = useState<
    string | null
  >(null);
  const [favoriteModalState, setFavoriteModalState] =
    useState<FavoriteModalState | null>(null);

  // Load persisted daily targets, favorites, recipes folder, photo pref, and last 7 days on mount
  useEffect(() => {
    setTargets(loadDailyTargets());
    setFavorites(loadFavorites());
    setRecipesFolder(loadRecipesFolder());
    setSaveMealPhotos(loadSaveMealPhotos());
    const days = getLast7DayOptions();
    setDayOptions(days);
    setSelectedDateKey(days[days.length - 1]?.key || toLocalDateKey(new Date()));

    // Surface OAuth callback errors or open Drive picker after Drive OAuth
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('auth_error');
    const driveConnectedParam = params.get('drive_connected');
    let shouldCleanUrl = false;

    if (authError) {
      const errorMessages: Record<string, string> = {
        oauth_not_configured:
          'Google OAuth environment variables are not configured in .env.local.',
        invalid_oauth_state:
          'OAuth verification failed (state mismatch). Please try connecting again.',
        token_exchange_failed:
          'Could not complete Google sign-in. Verify your OAuth client credentials and redirect URI.',
        access_denied: 'Google sign-in was cancelled.',
      };
      setErrorBanner(
        errorMessages[authError] || `Google authentication error: ${authError}`
      );
      params.delete('auth_error');
      shouldCleanUrl = true;
    }

    if (driveConnectedParam === '1') {
      setDrivePickerOpen(true);
      params.delete('drive_connected');
      shouldCleanUrl = true;
    }

    if (shouldCleanUrl) {
      const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  const handleUnauthorized = useCallback((message?: string) => {
    setAuthStatus((prev) => ({
      ...prev,
      authenticated: false,
      expired: true,
    }));
    setSessionExpiredBanner(
      message ||
        'Your Google Health connection expired (7-day Testing-mode refresh limit). Tap to reconnect.'
    );
  }, []);

  const fetchNutritionLogs = useCallback(async (): Promise<
    NutritionLogEntry[] | null
  > => {
    setLoadingLogs(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/health/nutrition', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        handleUnauthorized(data.error);
        return null;
      }

      if (!res.ok) {
        setErrorBanner(
          data.error || `Failed to load Google Health logs (HTTP ${res.status}).`
        );
        return null;
      }

      setSessionExpiredBanner(null);
      const loaded = Array.isArray(data.entries)
        ? (data.entries as NutritionLogEntry[])
        : [];
      setRecentEntries(loaded);
      return loaded;
    } catch {
      setErrorBanner('Network error while loading Google Health logs.');
      return null;
    } finally {
      setLoadingLogs(false);
    }
  }, [handleUnauthorized]);

  const applyBackupLocally = useCallback((backup: AppBackupPayload) => {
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

  const pushBackupToDrive = useCallback(
    async (override?: Partial<AppBackupPayload>): Promise<boolean> => {
      if (!authStatus.driveConnected) return false;
      const now = Date.now();
      saveLocalConfigUpdatedAt(now);
      const payload: AppBackupPayload = {
        version: 1,
        updatedAt: now,
        targets: override?.targets ?? targets,
        recipesFolder:
          override && 'recipesFolder' in override
            ? (override.recipesFolder ?? null)
            : recipesFolder,
        saveMealPhotos: override?.saveMealPhotos ?? saveMealPhotos,
        favorites: override?.favorites ?? favorites,
      };
      try {
        const res = await fetch('/api/drive/backup', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        return res.ok;
      } catch {
        return false;
      }
    },
    [authStatus.driveConnected, targets, recipesFolder, saveMealPhotos, favorites]
  );

  const restoreBackupFromDrive = useCallback(
    async (force = false): Promise<boolean> => {
      try {
        const res = await fetch('/api/drive/backup', { cache: 'no-store' });
        if (!res.ok) return false;
        const data = (await res.json()) as { backup?: AppBackupPayload | null };
        if (!data.backup) return false;
        const localUpdatedAt = loadLocalConfigUpdatedAt();
        if (force || data.backup.updatedAt > localUpdatedAt) {
          applyBackupLocally(data.backup);
        }
        return true;
      } catch {
        return false;
      }
    },
    [applyBackupLocally]
  );

  const syncDayNutritionToSheet = useCallback(
    async (dateKey: string, allEntries: NutritionLogEntry[]) => {
      if (!authStatus.driveConnected || !dateKey) return;
      const dayEntries = allEntries.filter(
        (e) => toLocalDateKey(e.timestamp) === dateKey
      );
      const totals = dayEntries.reduce(
        (acc, e) => ({
          caloriesIn: acc.caloriesIn + e.calories,
          fatGrams: Math.round((acc.fatGrams + e.totalFatGrams) * 10) / 10,
          proteinGrams:
            Math.round((acc.proteinGrams + e.proteinGrams) * 10) / 10,
          totalCarbsGrams:
            Math.round((acc.totalCarbsGrams + e.totalCarbsGrams) * 10) / 10,
          fiberGrams:
            Math.round((acc.fiberGrams + e.dietaryFiberGrams) * 10) / 10,
          sugarAlcoholsGrams:
            Math.round((acc.sugarAlcoholsGrams + e.sugarAlcoholsGrams) * 10) /
            10,
          netCarbsGrams:
            Math.round((acc.netCarbsGrams + e.netCarbsGrams) * 10) / 10,
        }),
        {
          caloriesIn: 0,
          fatGrams: 0,
          proteinGrams: 0,
          totalCarbsGrams: 0,
          fiberGrams: 0,
          sugarAlcoholsGrams: 0,
          netCarbsGrams: 0,
        }
      );

      try {
        await fetch('/api/insights/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            onlyIfExists: true,
            nutritionPatch: {
              date: dateKey,
              ...totals,
            },
          }),
        });
      } catch {
        // Non-blocking background sync
      }
    },
    [authStatus.driveConnected]
  );

  // Check OAuth status on mount, load logs if authenticated, and check Drive backup if connected
  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        const status = (await res.json()) as AuthStatusResponse;
        if (!active) return;

        setAuthStatus(status);
        setAuthChecked(true);

        if (status.driveConnected) {
          void restoreBackupFromDrive(false);
        }

        if (status.expired) {
          setSessionExpiredBanner(
            'Your Google Health session expired. Tap Reconnect Google to resume logging.'
          );
        } else if (status.authenticated) {
          await fetchNutritionLogs();
        }
      } catch {
        if (!active) return;
        setAuthChecked(true);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [fetchNutritionLogs, restoreBackupFromDrive]);

  // Group 7-day Google Health entries by local calendar date
  const { selectedDayEntries, daysWithEntries, historyContextCount } = useMemo(() => {
    const activeKey = selectedDateKey || toLocalDateKey(new Date());
    const forSelectedDay: NutritionLogEntry[] = [];
    const daySet = new Set<string>();
    let otherDaysCount = 0;

    for (const entry of recentEntries) {
      const key = toLocalDateKey(entry.timestamp);
      daySet.add(key);
      if (key === activeKey) {
        forSelectedDay.push(entry);
      } else {
        otherDaysCount += 1;
      }
    }

    return {
      selectedDayEntries: forSelectedDay,
      daysWithEntries: daySet,
      historyContextCount: otherDaysCount,
    };
  }, [recentEntries, selectedDateKey]);

  const selectedDayMeta = useMemo(
    () => dayOptions.find((d) => d.key === selectedDateKey),
    [dayOptions, selectedDateKey]
  );

  // Compute daily consumed totals for the selected day
  const consumed = useMemo(() => {
    return selectedDayEntries.reduce(
      (acc, entry) => ({
        calories: acc.calories + entry.calories,
        fatGrams: Math.round((acc.fatGrams + entry.totalFatGrams) * 10) / 10,
        proteinGrams: Math.round((acc.proteinGrams + entry.proteinGrams) * 10) / 10,
        netCarbsGrams:
          Math.round((acc.netCarbsGrams + entry.netCarbsGrams) * 10) / 10,
      }),
      { calories: 0, fatGrams: 0, proteinGrams: 0, netCarbsGrams: 0 }
    );
  }, [selectedDayEntries]);

  const favoriteKeys = useMemo(
    () => new Set(favorites.map((f) => makeFavoriteKey(f.foodDisplayName))),
    [favorites]
  );

  const upsertFavorites = useCallback(
    (items: ParsedFoodItem[]) => {
      if (items.length === 0) return;
      setFavorites((prev) => {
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
        saveFavorites(next);
        void pushBackupToDrive({ favorites: next });
        return next;
      });
    },
    [pushBackupToDrive]
  );

  const handleToggleFavoriteFromEntry = useCallback(
    (entry: NutritionLogEntry) => {
      const key = makeFavoriteKey(entry.foodDisplayName);
      setFavorites((prev) => {
        const exists = prev.some(
          (f) => makeFavoriteKey(f.foodDisplayName) === key
        );
        const next = exists
          ? prev.filter((f) => makeFavoriteKey(f.foodDisplayName) !== key)
          : [toFavoriteFoodItem(entry), ...prev];
        saveFavorites(next);
        void pushBackupToDrive({ favorites: next });
        return next;
      });
    },
    [pushBackupToDrive]
  );

  const handleRemoveFavorite = useCallback(
    (id: string) => {
      setFavorites((prev) => {
        const next = prev.filter((f) => f.id !== id);
        saveFavorites(next);
        void pushBackupToDrive({ favorites: next });
        return next;
      });
    },
    [pushBackupToDrive]
  );

  const handleEditFavorite = useCallback((fav: FavoriteFoodItem) => {
    setFavoriteModalState({ mode: 'edit', favorite: fav });
  }, []);

  const handleCreateFavorite = useCallback(() => {
    setFavoriteModalState({ mode: 'create' });
  }, []);

  const handleSaveFavorite = useCallback(
    (data: Omit<FavoriteFoodItem, 'id' | 'createdAt'>, existingId?: string) => {
      setFavorites((prev) => {
        let next: FavoriteFoodItem[];
        if (existingId) {
          next = prev.map((f) =>
            f.id === existingId ? { ...f, ...data } : f
          );
        } else {
          const newFav: FavoriteFoodItem = {
            ...data,
            id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            createdAt: Date.now(),
          };
          next = [newFav, ...prev];
        }
        saveFavorites(next);
        void pushBackupToDrive({ favorites: next });
        return next;
      });
      setFavoriteModalState(null);
    },
    [pushBackupToDrive]
  );

  const handleManualEntry = useCallback(() => {
    const targetDate = createDateForLocalKey(selectedDateKey);
    setModalError(null);
    setModalState({
      mode: 'manual',
      items: [
        {
          foodDisplayName: '',
          timestamp: targetDate.toISOString(),
          utcOffsetSeconds: getUtcOffsetSeconds(targetDate),
          mealType: inferMealTypeForDate(targetDate),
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
  }, [selectedDateKey]);

  const handleQuickLogFavorite = useCallback(
    async (fav: FavoriteFoodItem) => {
      if (!authStatus.authenticated) {
        setErrorBanner(
          'Connect your Google account first to log favorites to Google Health.'
        );
        return;
      }

      setQuickLoggingFavoriteId(fav.id);
      setErrorBanner(null);

      try {
        const targetDate = createDateForLocalKey(selectedDateKey);
        const item: ParsedFoodItem = {
          foodDisplayName: fav.foodDisplayName,
          timestamp: targetDate.toISOString(),
          utcOffsetSeconds: getUtcOffsetSeconds(targetDate),
          mealType: fav.mealType || inferMealTypeForDate(targetDate),
          calories: fav.calories,
          totalFatGrams: fav.totalFatGrams,
          proteinGrams: fav.proteinGrams,
          totalCarbsGrams: fav.totalCarbsGrams,
          dietaryFiberGrams: fav.dietaryFiberGrams,
          sugarAlcoholsGrams: fav.sugarAlcoholsGrams,
          netCarbsGrams: fav.netCarbsGrams,
        };

        const res = await fetch('/api/health/nutrition', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: [item] }),
        });

        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          handleUnauthorized(data.error);
          return;
        }
        if (!res.ok) {
          setErrorBanner(
            data.error || `Failed to quick-log favorite (HTTP ${res.status}).`
          );
          return;
        }

        const loaded = await fetchNutritionLogs();
        if (loaded) {
          void syncDayNutritionToSheet(toLocalDateKey(targetDate), loaded);
        }
      } catch {
        setErrorBanner('Network error while quick-logging favorite.');
      } finally {
        setQuickLoggingFavoriteId(null);
      }
    },
    [
      authStatus.authenticated,
      fetchNutritionLogs,
      handleUnauthorized,
      selectedDateKey,
      syncDayNutritionToSheet,
    ]
  );

  const handleSaveTargets = (next: DailyTargets) => {
    setTargets(next);
    saveDailyTargets(next);
    void pushBackupToDrive({ targets: next });
    setSettingsOpen(false);
  };

  const handleSaveRecipesFolder = useCallback(
    (folder: DriveFolderConfig | null) => {
      setRecipesFolder(folder);
      saveRecipesFolder(folder);
      void pushBackupToDrive({ recipesFolder: folder });
    },
    [pushBackupToDrive]
  );

  const handleToggleSaveMealPhotos = useCallback(
    (enabled: boolean) => {
      setSaveMealPhotos(enabled);
      saveSaveMealPhotos(enabled);
      void pushBackupToDrive({ saveMealPhotos: enabled });
    },
    [pushBackupToDrive]
  );

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthStatus((prev) => ({
        ...prev,
        authenticated: false,
        expired: false,
        driveConnected: false,
        driveExpired: false,
      }));
      setRecentEntries([]);
      setAttachments([]);
      setSessionExpiredBanner(null);
    }
  };

  const handleDisconnectDrive = async () => {
    try {
      await fetch('/api/auth/logout?service=drive', { method: 'POST' });
    } finally {
      setAuthStatus((prev) => ({
        ...prev,
        driveConnected: false,
        driveExpired: false,
      }));
      setAttachments((prev) => prev.filter((a) => a.kind === 'image'));
    }
  };

  const handleAddPhotoFiles = async (fileList: FileList) => {
    const incoming = Array.from(fileList).filter((f) =>
      f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)
    );
    if (incoming.length === 0) {
      setErrorBanner('Please select a valid image file.');
      return;
    }

    const existingImageCount = attachments.filter((a) => a.kind === 'image').length;
    const remainingSlots = Math.max(0, 4 - existingImageCount);
    if (remainingSlots === 0) {
      setErrorBanner('You can attach up to 4 photos at a time.');
      return;
    }

    setProcessingPhoto(true);
    setErrorBanner(null);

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
      setErrorBanner('Could not prepare photo. Please try another image.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSelectDriveFile = (file: DriveFileItem) => {
    const isDoc = file.mimeType === 'application/vnd.google-apps.document';
    setAttachments((prev) => {
      const alreadyExists = prev.some((a) => a.driveFileId === file.id);
      if (alreadyExists) {
        return prev.filter((a) => a.driveFileId !== file.id);
      }
      const existingDriveCount = prev.filter((a) => a.kind !== 'image').length;
      if (existingDriveCount >= 3) {
        setErrorBanner('You can attach up to 3 Google Drive files at a time.');
        return prev;
      }
      return [
        ...prev,
        {
          id: `drive-${file.id}`,
          kind: isDoc ? 'drive-doc' : 'drive-pdf',
          name: file.name,
          mimeType: file.mimeType,
          driveFileId: file.id,
        },
      ];
    });
    setDrivePickerOpen(false);
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleParseFood = async () => {
    const trimmed = chatInput.trim();
    if (!trimmed && attachments.length === 0) return;

    setParsing(true);
    setErrorBanner(null);
    setModalError(null);

    try {
      const timeZone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const images = attachments
        .filter((a) => a.kind === 'image' && a.data)
        .map((a) => ({
          mimeType: a.mimeType,
          data: a.data!,
          name: a.name,
        }));
      const driveFiles = attachments
        .filter((a) => a.kind !== 'image' && a.driveFileId)
        .map((a) => ({
          id: a.driveFileId!,
          name: a.name,
          mimeType: a.mimeType,
        }));

      const res = await fetch('/api/parse-food', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: trimmed,
          currentLocalTime: getLocalIsoWithOffset(),
          timeZone,
          recentLogs: recentEntries,
          ...(recipesFolder ? { recipesFolderId: recipesFolder.id } : {}),
          ...(images.length > 0 ? { images } : {}),
          ...(driveFiles.length > 0 ? { driveFiles } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401 && data.code === 'DRIVE_AUTH_EXPIRED') {
        setAuthStatus((prev) => ({
          ...prev,
          driveConnected: false,
          driveExpired: true,
        }));
        setDrivePickerOpen(true);
        return;
      }

      if (!res.ok) {
        setErrorBanner(
          data.error || `Could not parse meal (HTTP ${res.status}).`
        );
        return;
      }

      const items = Array.isArray(data.items)
        ? (data.items as ParsedFoodItem[])
        : [];
      if (items.length === 0) {
        setErrorBanner(
          'Gemini did not find any food items to log. Try adding more detail.'
        );
        return;
      }

      const matchedDriveFiles = Array.isArray(data.matchedDriveFiles)
        ? (data.matchedDriveFiles as MatchedDriveFile[])
        : undefined;

      setModalState({
        mode: 'create',
        items,
        matchedDriveFiles,
      });
    } catch {
      setErrorBanner('Network error while parsing your meal.');
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmModal = async (
    items: ParsedFoodItem[],
    itemsToFavorite: ParsedFoodItem[]
  ) => {
    if (!modalState || items.length === 0) return;

    if (!authStatus.authenticated) {
      setModalError(
        'Connect your Google account first to save entries to Google Health.'
      );
      return;
    }

    setSavingEntry(true);
    setModalError(null);

    try {
      const isEdit =
        modalState.mode === 'edit' && Boolean(modalState.editingResourceName);

      const res = await fetch('/api/health/nutrition', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? { name: modalState.editingResourceName, item: items[0] }
            : { items }
        ),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        setModalState(null);
        handleUnauthorized(data.error);
        return;
      }

      if (!res.ok) {
        const detailStr =
          data.details && typeof data.details === 'object'
            ? ` — ${JSON.stringify(data.details)}`
            : '';
        setModalError(
          `${data.error || `Failed to save entry (HTTP ${res.status})`}${detailStr}`
        );
        return;
      }

      if (itemsToFavorite.length > 0) {
        upsertFavorites(itemsToFavorite);
      }

      // Archive attached meal photos to KetoLog/Meal Photos/ if enabled in Settings
      if (!isEdit && saveMealPhotos && authStatus.driveConnected) {
        const photoAttachments = attachments.filter(
          (a) => a.kind === 'image' && a.data
        );
        if (photoAttachments.length > 0) {
          void fetch('/api/drive/photos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              photos: photoAttachments.map((p) => ({
                base64: p.data,
                mimeType: p.mimeType,
                foodName: items[0]?.foodDisplayName || 'meal',
                timestamp: items[0]?.timestamp,
              })),
            }),
          }).catch(() => {
            // Non-blocking background photo archive
          });
        }
      }

      setModalState(null);
      if (!isEdit) {
        setChatInput('');
        setAttachments([]);
      }
      const loaded = await fetchNutritionLogs();
      if (loaded) {
        const affectedDates = new Set(
          items.map((item) => toLocalDateKey(item.timestamp))
        );
        for (const dk of affectedDates) {
          void syncDayNutritionToSheet(dk, loaded);
        }
      }
    } catch {
      setModalError('Network error while saving to Google Health.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleEditEntry = (entry: NutritionLogEntry) => {
    setModalError(null);
    setModalState({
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
        },
      ],
    });
  };

  const handleDeleteEntry = async (entry: NutritionLogEntry) => {
    if (!entry.name) return;
    setDeletingName(entry.name);
    setErrorBanner(null);

    try {
      const res = await fetch('/api/health/nutrition', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: entry.name }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        handleUnauthorized(data.error);
        return;
      }

      if (!res.ok) {
        setErrorBanner(
          data.error || `Failed to delete entry (HTTP ${res.status}).`
        );
        return;
      }

      const nextEntries = recentEntries.filter((item) => item.name !== entry.name);
      setRecentEntries(nextEntries);
      void syncDayNutritionToSheet(toLocalDateKey(entry.timestamp), nextEntries);
    } catch {
      setErrorBanner('Network error while deleting entry.');
    } finally {
      setDeletingName(null);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-950 text-zinc-100">
      {/* Sticky Top Chrome: App Bar + 401 Reconnect Banner + Consumed -> Target -> Remaining Dashboard */}
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-1 sm:px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-zinc-100 leading-none">
                KetoLog
              </h1>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-zinc-500">
                <span>
                  {selectedDayMeta
                    ? selectedDayMeta.isToday
                      ? `${selectedDayMeta.weekday}, ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}`
                      : selectedDayMeta.fullLabel
                    : '\u00A0'}
                </span>
                {selectedDayMeta && !selectedDayMeta.isToday && (
                  <button
                    type="button"
                    onClick={() => {
                      const today = dayOptions[dayOptions.length - 1];
                      if (today) setSelectedDateKey(today.key);
                    }}
                    className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300 transition hover:bg-sky-500/25"
                  >
                    Back to Today
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Log | Insights Tab Switcher */}
            <div
              role="tablist"
              aria-label="App views"
              className="mr-1 inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900 p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'log'}
                onClick={() => setActiveTab('log')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  activeTab === 'log'
                    ? 'bg-sky-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Utensils className="h-3 w-3" />
                Log
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'insights'}
                onClick={() => setActiveTab('insights')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  activeTab === 'insights'
                    ? 'bg-sky-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BarChart3 className="h-3 w-3" />
                Insights
              </button>
            </div>

            {authStatus.authenticated && activeTab === 'log' && (
              <button
                type="button"
                onClick={fetchNutritionLogs}
                disabled={loadingLogs}
                aria-label="Refresh logs from Google Health"
                className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingLogs ? 'animate-spin text-sky-400' : ''}`}
                />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Daily target settings"
              className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
            >
              <Settings className="h-4 w-4" />
            </button>

            {authChecked &&
              (authStatus.authenticated ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Disconnect Google"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
                >
                  <LogOut className="h-3.5 w-3.5 text-zinc-400" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              ) : (
                <a
                  href="/api/auth/login"
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-sky-400"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Connect
                </a>
              ))}
          </div>
        </div>

        {sessionExpiredBanner && (
          <ReconnectBanner message={sessionExpiredBanner} />
        )}

        {activeTab === 'log' && (
          <MacroDashboard consumed={consumed} targets={targets} />
        )}
      </header>

      {/* Main Scrollable Content */}
      <main className={activeTab === 'log' ? 'flex-1 pb-40' : 'flex-1 pb-10'}>
        {errorBanner && (
          <div className="mx-auto max-w-2xl px-3 pt-3 sm:px-4">
            <div
              role="alert"
              className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span className="break-words">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'log' ? (
          <FoodLogList
            entries={selectedDayEntries}
            dayOptions={dayOptions}
            selectedDateKey={selectedDateKey}
            daysWithEntries={daysWithEntries}
            onSelectDateKey={(key) => {
              setSelectedDateKey(key);
              setMealFilter('ALL');
            }}
            mealFilter={mealFilter}
            onSelectMealFilter={setMealFilter}
            historyContextCount={historyContextCount}
            authenticated={authStatus.authenticated}
            authConfigured={authStatus.configured}
            loading={!authChecked || loadingLogs}
            deletingName={deletingName}
            favoriteKeys={favoriteKeys}
            onToggleFavorite={handleToggleFavoriteFromEntry}
            onEdit={handleEditEntry}
            onDelete={handleDeleteEntry}
            onExampleSelect={(text) => setChatInput(text)}
          />
        ) : (
          <InsightsTab
            authenticated={authStatus.authenticated}
            driveConnected={authStatus.driveConnected}
            driveExpired={authStatus.driveExpired}
            targets={targets}
            onHealthExpired={handleUnauthorized}
            onDriveExpired={() => {
              setAuthStatus((prev) => ({
                ...prev,
                driveConnected: false,
                driveExpired: true,
              }));
            }}
          />
        )}
      </main>

      {/* Fixed Bottom Conversational Input Bar (Log tab only) */}
      {activeTab === 'log' && (
        <ChatInputBar
          value={chatInput}
          onChange={setChatInput}
          onSubmit={handleParseFood}
          attachments={attachments}
          onAddPhotoFiles={handleAddPhotoFiles}
          onRemoveAttachment={handleRemoveAttachment}
          onOpenDrivePicker={() => setDrivePickerOpen(true)}
          driveConnected={authStatus.driveConnected}
          parsing={parsing}
          processingPhoto={processingPhoto}
          favorites={favorites}
          quickLoggingFavoriteId={quickLoggingFavoriteId}
          authenticated={authStatus.authenticated}
          onQuickLogFavorite={handleQuickLogFavorite}
          onEditFavorite={handleEditFavorite}
          onCreateFavorite={handleCreateFavorite}
          onManualEntry={handleManualEntry}
          onRemoveFavorite={handleRemoveFavorite}
        />
      )}

      {/* Editable Confirmation Card (Create, Edit, Manual) */}
      {modalState && (
        <ConfirmationModal
          mode={modalState.mode}
          initialItems={modalState.items}
          matchedDriveFiles={modalState.matchedDriveFiles}
          favoriteKeys={favoriteKeys}
          saving={savingEntry}
          error={modalError}
          onCancel={() => {
            if (!savingEntry) {
              setModalState(null);
              setModalError(null);
            }
          }}
          onConfirm={handleConfirmModal}
        />
      )}

      {/* Favorite Editor Modal (affects future entries only) */}
      {favoriteModalState && (
        <FavoriteEditorModal
          mode={favoriteModalState.mode}
          initialFavorite={favoriteModalState.favorite}
          onCancel={() => setFavoriteModalState(null)}
          onSave={handleSaveFavorite}
        />
      )}

      {/* Google Drive Recipe Picker Modal */}
      {drivePickerOpen && (
        <DrivePickerModal
          driveConnected={authStatus.driveConnected}
          driveExpired={authStatus.driveExpired}
          authConfigured={authStatus.configured}
          recipesFolder={recipesFolder}
          attachedFileIds={attachments
            .map((a) => a.driveFileId)
            .filter((id): id is string => Boolean(id))}
          onClose={() => setDrivePickerOpen(false)}
          onSelectFile={handleSelectDriveFile}
          onDriveExpired={() => {
            setAuthStatus((prev) => ({
              ...prev,
              driveConnected: false,
              driveExpired: true,
            }));
          }}
          onDisconnectDrive={handleDisconnectDrive}
        />
      )}

      {/* Daily Target & Drive Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          targets={targets}
          recipesFolder={recipesFolder}
          saveMealPhotos={saveMealPhotos}
          driveConnected={authStatus.driveConnected}
          driveExpired={authStatus.driveExpired}
          authConfigured={authStatus.configured}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveTargets}
          onSaveRecipesFolder={handleSaveRecipesFolder}
          onToggleSaveMealPhotos={handleToggleSaveMealPhotos}
          onBackupNow={() => pushBackupToDrive()}
          onRestoreBackup={() => restoreBackupFromDrive(true)}
          onDriveExpired={() => {
            setAuthStatus((prev) => ({
              ...prev,
              driveConnected: false,
              driveExpired: true,
            }));
          }}
        />
      )}
    </div>
  );
}
