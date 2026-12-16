import type { FavoriteTaps } from './favorite-taps';

export const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;

export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  BREAKFAST: 'Breakfast',
  LUNCH: 'Lunch',
  DINNER: 'Dinner',
  SNACK: 'Snack',
};

/** A nutrient the app doesn't show, as Google Health gave it, e.g. SODIUM. */
export interface OtherNutrient {
  nutrient: string;
  grams: number;
  /** Unit it was entered in, e.g. MILLIGRAM */
  unit?: string;
}

export interface ParsedFoodItem {
  foodDisplayName: string;
  timestamp: string;
  /** Client UTC offset in seconds (e.g. -28800 for UTC-8 / PST) for Google Health civil time */
  utcOffsetSeconds?: number;
  mealType: MealType;
  calories: number;
  totalFatGrams: number;
  proteinGrams: number;
  totalCarbsGrams: number;
  dietaryFiberGrams: number;
  sugarAlcoholsGrams: number;
  netCarbsGrams: number;
  /** Kept so that editing or restoring an entry doesn't lose them */
  otherNutrients?: OtherNutrient[];
}

export interface NutritionLogEntry extends ParsedFoodItem {
  /** Full Google Health resource name, e.g. users/me/dataTypes/nutrition-log/dataPoints/{id} */
  name: string;
  /** Short dataPoint ID derived from the resource name */
  id: string;
  /** Raw foodDisplayName as stored in Google Health (may include [SA:Xg]) */
  rawFoodDisplayName: string;
}

export interface DailyTargets {
  calories: number;
  fatGrams: number;
  proteinGrams: number;
  netCarbsGrams: number;
}

export const DEFAULT_DAILY_TARGETS: DailyTargets = {
  calories: 2537,
  fatGrams: 200,
  proteinGrams: 134,
  netCarbsGrams: 50,
};

export interface AuthStatusResponse {
  authenticated: boolean;
  configured: boolean;
  expired: boolean;
  expiresAt?: number;
  driveConnected: boolean;
  driveExpired: boolean;
}

export interface MediaAttachment {
  id: string;
  kind: 'image' | 'drive-doc' | 'drive-pdf';
  name: string;
  mimeType: string;
  /** Base64 payload (without data URL prefix) for client-uploaded photos */
  data?: string;
  /** Data URL for rendering photo thumbnail preview */
  previewUrl?: string;
  /** Google Drive file ID for attached Docs or PDFs */
  driveFileId?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}

export interface DriveFolderConfig {
  id: string;
  name: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
  shared: boolean;
  ownerName?: string;
  modifiedTime?: string;
}

export interface MatchedDriveFile {
  id: string;
  name: string;
}

export interface DailySummaryRow {
  /** Local calendar date YYYY-MM-DD */
  date: string;
  caloriesIn: number | null;
  fatGrams: number | null;
  proteinGrams: number | null;
  totalCarbsGrams: number | null;
  fiberGrams: number | null;
  sugarAlcoholsGrams: number | null;
  netCarbsGrams: number | null;
  hydrationOz: number | null;
  caloriesBurned: number | null;
  calorieDeficit: number | null;
  steps: number | null;
  weightLb: number | null;
  bodyFatPct: number | null;
  sleepHours: number | null;
  restingHeartRate: number | null;
  notes: string;
}

export type InsightMetricKey =
  | 'weightLb'
  | 'bodyFatPct'
  | 'netCarbsGrams'
  | 'caloriesIn'
  | 'caloriesBurned'
  | 'calorieDeficit'
  | 'fatGrams'
  | 'proteinGrams'
  | 'hydrationOz'
  | 'steps'
  | 'sleepHours'
  | 'restingHeartRate';

export interface InsightsAskResponse {
  answer: string;
  keyFindings: string[];
  suggestedOverlay?: {
    metrics: InsightMetricKey[];
    days: number;
    reason: string;
  };
}

export interface DriveWorkspaceStatus {
  exists: boolean;
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  rootFolderId?: string;
  rowCount?: number;
  lastDate?: string;
  hasBackup?: boolean;
  backupUpdatedAt?: number;
}

export interface AppBackupPayload {
  version: number;
  updatedAt: number;
  targets: DailyTargets;
  recipesFolder: DriveFolderConfig | null;
  saveMealPhotos: boolean;
  favoriteTaps: FavoriteTaps;
  favorites: FavoriteFoodItem[];
}

export interface FavoriteFoodItem {
  id: string;
  foodDisplayName: string;
  mealType: MealType;
  calories: number;
  totalFatGrams: number;
  proteinGrams: number;
  totalCarbsGrams: number;
  dietaryFiberGrams: number;
  sugarAlcoholsGrams: number;
  netCarbsGrams: number;
  createdAt: number;
}
