import {
  DEFAULT_FAVORITE_TAPS,
  readFavoriteTaps,
  type FavoriteTaps,
} from './favorite-taps';
import {
  DEFAULT_FOOD_PREFERENCES,
  readFoodPreferences,
} from './food-preferences';
import {
  calculateNetCarbs,
  clampNonNegative,
  normalizeMealType,
  parseSugarAlcoholTag,
} from './nutrition';
import { readStorage, removeStorage, writeStorage } from './storage';
import {
  DEFAULT_DAILY_TARGETS,
  type DailyTargets,
  type DriveFolderConfig,
  type FavoriteFoodItem,
  type MealType,
  type ParsedFoodItem,
} from './types';

const TARGETS_STORAGE_KEY = 'ketolog_daily_targets_v1';
const FAVORITES_STORAGE_KEY = 'ketolog_favorites_v1';
const RECIPES_FOLDER_STORAGE_KEY = 'ketolog_drive_recipes_folder_v1';
const SAVE_PHOTOS_STORAGE_KEY = 'ketolog_save_meal_photos_v1';
const FAVORITE_TAPS_STORAGE_KEY = 'ketolog_favorite_taps_v1';
const FOOD_PREFERENCES_STORAGE_KEY = 'ketolog_food_preferences_v1';
const LOCAL_CONFIG_UPDATED_AT_KEY = 'ketolog_local_config_updated_at_v1';

export function loadDailyTargets(): DailyTargets {
  if (typeof window === 'undefined') return DEFAULT_DAILY_TARGETS;
  try {
    const raw = readStorage(TARGETS_STORAGE_KEY);
    if (!raw) return DEFAULT_DAILY_TARGETS;
    const parsed = JSON.parse(raw) as Partial<DailyTargets>;
    return {
      calories:
        typeof parsed.calories === 'number' && parsed.calories > 0
          ? Math.round(parsed.calories)
          : DEFAULT_DAILY_TARGETS.calories,
      fatGrams:
        typeof parsed.fatGrams === 'number' && parsed.fatGrams >= 0
          ? Math.round(parsed.fatGrams)
          : DEFAULT_DAILY_TARGETS.fatGrams,
      proteinGrams:
        typeof parsed.proteinGrams === 'number' && parsed.proteinGrams > 0
          ? Math.round(parsed.proteinGrams)
          : DEFAULT_DAILY_TARGETS.proteinGrams,
      netCarbsGrams:
        typeof parsed.netCarbsGrams === 'number' && parsed.netCarbsGrams >= 0
          ? Math.round(parsed.netCarbsGrams)
          : DEFAULT_DAILY_TARGETS.netCarbsGrams,
    };
  } catch {
    return DEFAULT_DAILY_TARGETS;
  }
}

export function computeMacroSplitPercentages(targets: DailyTargets): {
  fatPct: number;
  proteinPct: number;
  netCarbsPct: number;
  impliedCalories: number;
} {
  const fatCal = Math.max(0, targets.fatGrams) * 9;
  const proteinCal = Math.max(0, targets.proteinGrams) * 4;
  const netCarbsCal = Math.max(0, targets.netCarbsGrams) * 4;
  const total = fatCal + proteinCal + netCarbsCal;
  if (total <= 0) {
    return {
      fatPct: 0,
      proteinPct: 0,
      netCarbsPct: 0,
      impliedCalories: 0,
    };
  }
  return {
    fatPct: Math.round((fatCal / total) * 100),
    proteinPct: Math.round((proteinCal / total) * 100),
    netCarbsPct: Math.round((netCarbsCal / total) * 100),
    impliedCalories: Math.round(total),
  };
}

export function saveDailyTargets(targets: DailyTargets): void {
  writeStorage(TARGETS_STORAGE_KEY, JSON.stringify(targets));
}

/**
 * Formats a Date into an ISO 8601 string with local timezone offset,
 * e.g. "2026-12-06T14:30:00-08:00", so Gemini resolves relative times accurately.
 */
export function getLocalIsoWithOffset(date: Date = new Date()): string {
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const offsetMin = -date.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const hoursOffset = pad(Math.floor(Math.abs(offsetMin) / 60));
  const minsOffset = pad(Math.abs(offsetMin) % 60);

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${hoursOffset}:${minsOffset}`
  );
}

/**
 * Converts an ISO timestamp string to a `datetime-local` input value (`YYYY-MM-DDTHH:mm`).
 */
export function isoToLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return isoToLocalDateTimeInput(new Date().toISOString());
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/**
 * Converts a `datetime-local` input value (`YYYY-MM-DDTHH:mm`) back to UTC ISO 8601.
 */
export function localDateTimeInputToIso(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

/**
 * Returns the browser's UTC offset in seconds at the given local `datetime-local`
 * value or Date (e.g. -28800 for UTC-8 / PST).
 */
export function getUtcOffsetSeconds(value: string | Date): number {
  const date = typeof value === 'string' ? new Date(value) : value;
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return -safeDate.getTimezoneOffset() * 60;
}

export function isLocalToday(isoTimestamp: string): boolean {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

/**
 * Returns a local calendar date key `YYYY-MM-DD` for a Date or ISO timestamp.
 */
export function toLocalDateKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())}`;
}

export interface DayOption {
  key: string;
  /** "Mon" */
  weekday: string;
  /** "Monday" */
  weekdayLong: string;
  dayNum: number;
  /** "Today", "Yesterday", or "Monday, Dec 7" */
  title: string;
  /** "Monday, December 7", for screen readers */
  fullDate: string;
  isToday: boolean;
  isYesterday: boolean;
}

/**
 * Returns the last 7 local calendar days in chronological order (oldest → today).
 */
export function getLast7DayOptions(now: Date = new Date()): DayOption[] {
  const days: DayOption[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const isToday = offset === 0;
    const isYesterday = offset === 1;
    days.push({
      key: toLocalDateKey(d),
      weekday: d.toLocaleDateString([], { weekday: 'short' }),
      weekdayLong: d.toLocaleDateString([], { weekday: 'long' }),
      dayNum: d.getDate(),
      title: isToday
        ? 'Today'
        : isYesterday
          ? 'Yesterday'
          : d.toLocaleDateString([], {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            }),
      fullDate: d.toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
      isToday,
      isYesterday,
    });
  }
  return days;
}

/**
 * Builds a Date on the selected local `YYYY-MM-DD` date using the current
 * local clock time (so adding an entry to a past day lands on that date).
 */
export function createDateForLocalKey(dateKey: string): Date {
  const now = new Date();
  if (!dateKey || dateKey === toLocalDateKey(now)) {
    return now;
  }
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return now;
  }
  return new Date(
    parts[0],
    parts[1] - 1,
    parts[2],
    now.getHours(),
    now.getMinutes(),
    now.getSeconds()
  );
}

export function formatEntryTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? rounded.toLocaleString() : rounded.toFixed(1);
}

export function makeFavoriteKey(name: string): string {
  const { displayName } = parseSugarAlcoholTag(name || '');
  return displayName.trim().toLowerCase();
}

export function loadFavorites(): FavoriteFoodItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = readStorage(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Partial<FavoriteFoodItem> =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as Partial<FavoriteFoodItem>).foodDisplayName === 'string'
      )
      .map((item) => {
        const { displayName } = parseSugarAlcoholTag(item.foodDisplayName || '');
        const totalCarbsGrams = clampNonNegative(Number(item.totalCarbsGrams ?? 0));
        const dietaryFiberGrams = clampNonNegative(
          Number(item.dietaryFiberGrams ?? 0)
        );
        const sugarAlcoholsGrams = clampNonNegative(
          Number(item.sugarAlcoholsGrams ?? 0)
        );
        return {
          id:
            typeof item.id === 'string' && item.id
              ? item.id
              : `fav-${makeFavoriteKey(displayName)}`,
          foodDisplayName: displayName,
          mealType: normalizeMealType(item.mealType),
          calories: Math.round(clampNonNegative(Number(item.calories ?? 0))),
          totalFatGrams: clampNonNegative(Number(item.totalFatGrams ?? 0)),
          proteinGrams: clampNonNegative(Number(item.proteinGrams ?? 0)),
          totalCarbsGrams,
          dietaryFiberGrams,
          sugarAlcoholsGrams,
          netCarbsGrams: calculateNetCarbs(
            totalCarbsGrams,
            dietaryFiberGrams,
            sugarAlcoholsGrams
          ),
          createdAt:
            typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        };
      });
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: FavoriteFoodItem[]): void {
  writeStorage(
    FAVORITES_STORAGE_KEY,
    JSON.stringify(favorites)
  );
}

export function loadRecipesFolder(): DriveFolderConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = readStorage(RECIPES_FOLDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DriveFolderConfig>;
    if (
      typeof parsed?.id === 'string' &&
      parsed.id.trim() &&
      typeof parsed?.name === 'string' &&
      parsed.name.trim()
    ) {
      return { id: parsed.id.trim(), name: parsed.name.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRecipesFolder(folder: DriveFolderConfig | null): void {
  if (!folder) {
    removeStorage(RECIPES_FOLDER_STORAGE_KEY);
  } else {
    writeStorage(
      RECIPES_FOLDER_STORAGE_KEY,
      JSON.stringify(folder)
    );
  }
}

export function loadSaveMealPhotos(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return readStorage(SAVE_PHOTOS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveSaveMealPhotos(enabled: boolean): void {
  writeStorage(
    SAVE_PHOTOS_STORAGE_KEY,
    enabled ? 'true' : 'false'
  );
}

export function loadFavoriteTaps(): FavoriteTaps {
  try {
    return readFavoriteTaps(
      JSON.parse(readStorage(FAVORITE_TAPS_STORAGE_KEY) ?? 'null')
    );
  } catch {
    return DEFAULT_FAVORITE_TAPS;
  }
}

export function saveFavoriteTaps(taps: FavoriteTaps): void {
  writeStorage(FAVORITE_TAPS_STORAGE_KEY, JSON.stringify(taps));
}

export function loadFoodPreferences(): string[] {
  try {
    return (
      readFoodPreferences(
        JSON.parse(readStorage(FOOD_PREFERENCES_STORAGE_KEY) ?? 'null')
      ) ?? DEFAULT_FOOD_PREFERENCES
    );
  } catch {
    return DEFAULT_FOOD_PREFERENCES;
  }
}

export function saveFoodPreferences(list: string[]): void {
  writeStorage(FOOD_PREFERENCES_STORAGE_KEY, JSON.stringify(list));
}

export function loadLocalConfigUpdatedAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = readStorage(LOCAL_CONFIG_UPDATED_AT_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

export function saveLocalConfigUpdatedAt(timestampMs: number): void {
  writeStorage(
    LOCAL_CONFIG_UPDATED_AT_KEY,
    String(Math.round(timestampMs))
  );
}

export function inferMealTypeForDate(date: Date = new Date()): MealType {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return 'BREAKFAST';
  if (hour >= 11 && hour < 15) return 'LUNCH';
  if (hour >= 17 && hour < 22) return 'DINNER';
  return 'SNACK';
}

export function toFavoriteFoodItem(
  item: Pick<
    ParsedFoodItem,
    | 'foodDisplayName'
    | 'mealType'
    | 'calories'
    | 'totalFatGrams'
    | 'proteinGrams'
    | 'totalCarbsGrams'
    | 'dietaryFiberGrams'
    | 'sugarAlcoholsGrams'
  >
): FavoriteFoodItem {
  const { displayName } = parseSugarAlcoholTag(item.foodDisplayName);
  const totalCarbsGrams = clampNonNegative(item.totalCarbsGrams);
  const dietaryFiberGrams = clampNonNegative(item.dietaryFiberGrams);
  const sugarAlcoholsGrams = clampNonNegative(item.sugarAlcoholsGrams);
  return {
    id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    foodDisplayName: displayName,
    mealType: normalizeMealType(item.mealType),
    calories: Math.round(clampNonNegative(item.calories)),
    totalFatGrams: clampNonNegative(item.totalFatGrams),
    proteinGrams: clampNonNegative(item.proteinGrams),
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams,
    netCarbsGrams: calculateNetCarbs(
      totalCarbsGrams,
      dietaryFiberGrams,
      sugarAlcoholsGrams
    ),
    createdAt: Date.now(),
  };
}

/** A favorite as a new entry on the given day, at the current time. */
export function favoriteToFoodItem(
  fav: FavoriteFoodItem,
  dateKey: string
): ParsedFoodItem {
  const when = createDateForLocalKey(dateKey);
  return {
    foodDisplayName: fav.foodDisplayName,
    timestamp: when.toISOString(),
    utcOffsetSeconds: getUtcOffsetSeconds(when),
    mealType: fav.mealType || inferMealTypeForDate(when),
    calories: fav.calories,
    totalFatGrams: fav.totalFatGrams,
    proteinGrams: fav.proteinGrams,
    totalCarbsGrams: fav.totalCarbsGrams,
    dietaryFiberGrams: fav.dietaryFiberGrams,
    sugarAlcoholsGrams: fav.sugarAlcoholsGrams,
    netCarbsGrams: fav.netCarbsGrams,
  };
}
