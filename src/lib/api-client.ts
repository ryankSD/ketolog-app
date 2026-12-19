import { isDemoMode } from './demo/demo-mode';
import type { LabelValues } from './label';
import type { ChatReply } from './recipe-draft';
import type {
  FoodMatch,
  OriginalFile,
  Recipe,
  RecipeBook,
  StepUse,
} from './recipe-types';
import type {
  AppBackupPayload,
  AuthStatusResponse,
  DailySummaryRow,
  DailyTargets,
  DriveFileItem,
  DriveFolderItem,
  DriveWorkspaceStatus,
  InsightsAskResponse,
  MatchedDriveFile,
  NutritionLogEntry,
  ParsedFoodItem,
} from './types';

/**
 * Every call the UI makes to the KetoLog server. Nothing else in the client
 * should use `fetch` or know an `/api` path, so moving the UI to another
 * platform only means changing this file.
 */

export interface ApiFailure {
  ok: false;
  /** HTTP status, or 0 when the server could not be reached */
  status: number;
  error?: string;
  code?: string;
  details?: unknown;
}

export type ApiResult<T> = { ok: true; data: T } | ApiFailure;

export const LOGIN_URLS = {
  health: '/api/auth/login',
  drive: '/api/auth/login?service=drive',
} as const;

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
type JsonObject = Record<string, unknown>;

async function send(
  method: HttpMethod,
  path: string,
  body?: unknown
): Promise<Response> {
  if (process.env.NODE_ENV === 'development' && isDemoMode()) {
    const { demoFetch } = await import('./demo/demo-server');
    return demoFetch(method, path, body);
  }
  return fetch(path, {
    method,
    ...(method === 'GET' ? { cache: 'no-store' as const } : {}),
    ...(body !== undefined
      ? {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
}

async function request<T>(
  method: HttpMethod,
  path: string,
  read: (data: JsonObject) => T,
  body?: unknown
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await send(method, path, body);
  } catch {
    return { ok: false, status: 0 };
  }

  const json: unknown = await res.json().catch(() => null);
  const data: JsonObject =
    typeof json === 'object' && json !== null ? (json as JsonObject) : {};

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: readString(data.error),
      code: readString(data.code),
      details: data.details,
    };
  }
  return { ok: true, data: read(data) };
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function readArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function withQuery(path: string, params: Record<string, string>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value.trim()) search.set(key, value.trim());
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

const ignore = () => undefined;

/** Turns a failure into text for the user. */
export function describeFailure(
  failure: ApiFailure,
  fallback: string,
  networkMessage: string
): string {
  if (failure.status === 0) return networkMessage;
  return failure.error || `${fallback} (HTTP ${failure.status}).`;
}

export function isDriveAuthExpired(failure: ApiFailure): boolean {
  return failure.status === 401 && failure.code === 'DRIVE_AUTH_EXPIRED';
}

/* ---------------------------------- Auth --------------------------------- */

export function getAuthStatus() {
  return request('GET', '/api/auth/status', (data) =>
    typeof data.authenticated === 'boolean'
      ? (data as unknown as AuthStatusResponse)
      : null
  );
}

export function logout() {
  return request('POST', '/api/auth/logout', ignore);
}

export function disconnectDrive() {
  return request('POST', '/api/auth/logout?service=drive', ignore);
}

/* ------------------------------ Nutrition log ----------------------------- */

export function listNutritionLogs() {
  return request('GET', '/api/health/nutrition', (data) =>
    readArray<NutritionLogEntry>(data.entries)
  );
}

/**
 * Saves entries and returns them in the same order. An entry's `name` is empty
 * when Google Health did not say what it called the new entry.
 */
export function createNutritionLogs(items: ParsedFoodItem[]) {
  return request(
    'POST',
    '/api/health/nutrition',
    (data) => readArray<NutritionLogEntry>(data.entries),
    { items }
  );
}

export function updateNutritionLog(name: string, item: ParsedFoodItem) {
  return request('PUT', '/api/health/nutrition', ignore, { name, item });
}

export function deleteNutritionLog(name: string) {
  return request('DELETE', '/api/health/nutrition', ignore, { name });
}

export interface ParseFoodRequest {
  input: string;
  currentLocalTime: string;
  timeZone: string;
  recentLogs: NutritionLogEntry[];
  recipesFolderId?: string;
  /** Checked by name before Drive is searched */
  savedRecipes?: Array<{ id: string; title: string; servings: number }>;
  images?: Array<{ mimeType: string; data: string; name: string }>;
  driveFiles?: Array<{ id: string; name: string; mimeType: string }>;
}

export function parseFood(body: ParseFoodRequest) {
  return request(
    'POST',
    '/api/parse-food',
    (data) => ({
      items: readArray<ParsedFoodItem>(data.items),
      matchedDriveFiles: Array.isArray(data.matchedDriveFiles)
        ? (data.matchedDriveFiles as MatchedDriveFile[])
        : undefined,
    }),
    body
  );
}

/* ------------------------------ Google Drive ------------------------------ */

export function getBackup() {
  return request(
    'GET',
    '/api/drive/backup',
    (data) => (data.backup as AppBackupPayload | null | undefined) ?? null
  );
}

export function saveBackup(payload: AppBackupPayload) {
  return request('PUT', '/api/drive/backup', ignore, payload);
}

export interface MealPhotoUpload {
  base64: string;
  mimeType: string;
  foodName: string;
  timestamp?: string;
}

export function uploadMealPhotos(photos: MealPhotoUpload[]) {
  return request('POST', '/api/drive/photos', ignore, { photos });
}

export function listDriveFiles(query: string, folderId: string) {
  return request(
    'GET',
    withQuery('/api/drive/files', { q: query, folderId }),
    (data) => readArray<DriveFileItem>(data.files)
  );
}

export function listDriveFolders(query: string) {
  return request('GET', withQuery('/api/drive/folders', { q: query }), (data) =>
    readArray<DriveFolderItem>(data.folders)
  );
}

function readWorkspaceStatus(data: JsonObject): DriveWorkspaceStatus | null {
  return (data.status as DriveWorkspaceStatus | undefined) ?? null;
}

export function getDriveWorkspace() {
  return request('GET', '/api/drive/workspace', readWorkspaceStatus);
}

export function deleteHistorySheet() {
  return request('DELETE', '/api/drive/workspace', readWorkspaceStatus);
}

/* --------------------------------- Recipes -------------------------------- */

const readBook = (data: JsonObject) =>
  (data.book as RecipeBook | null | undefined) ?? null;

export function getRecipeBook() {
  return request('GET', '/api/recipes/book', readBook);
}

/** Merges into the copy in Drive, and returns the merged book. */
export function saveRecipeBook(book: RecipeBook) {
  return request('PUT', '/api/recipes/book', readBook, book);
}

export interface RecipeMessageRequest {
  message: string;
  history: Array<{ from: 'you' | 'app'; text: string }>;
  current: Recipe | null;
  /** The cook's food preferences, followed in every recipe */
  preferences: string[];
  /** A Drive file to write the recipe down from */
  file?: OriginalFile;
}

/** Asks about the recipe, or asks for a change to it. */
export function sendRecipeMessage(body: RecipeMessageRequest) {
  return request(
    'POST',
    '/api/recipes/chat',
    (data) => data as unknown as ChatReply,
    body
  );
}

/** Asks which ingredients each step uses: one list per step. */
export function linkSteps(recipe: Recipe) {
  return request(
    'POST',
    '/api/recipes/steps',
    (data) => readArray<StepUse[]>(data.uses),
    { recipe }
  );
}

/** Foods with nutrition data, best match first. */
export function searchFoods(query: string) {
  return request('GET', withQuery('/api/recipes/foods', { q: query }), (data) =>
    readArray<FoodMatch>(data.foods)
  );
}

/** Searches the web for a packaged food's label. Null if there isn't one. */
export function findLabel(name: string) {
  return request(
    'GET',
    withQuery('/api/recipes/label', { q: name }),
    (data) => (data.food as FoodMatch | null | undefined) ?? null
  );
}

/** Reads a photo of a label. Null if it can't be read. */
export function readLabelPhoto(photo: { mimeType: string; data: string }) {
  return request(
    'POST',
    '/api/recipes/label',
    (data) => (data.label as LabelValues | null | undefined) ?? null,
    photo
  );
}

/**
 * Saves a recipe as a Google Doc. If the Doc was edited by hand since
 * `expectedModifiedTime`, a new one is made and `madeNew` says so.
 */
export function saveRecipeDoc(
  recipe: Recipe,
  folderId: string | null,
  expectedModifiedTime: string | null
) {
  return request(
    'POST',
    '/api/recipes/doc',
    (data) => ({
      driveFileId: readString(data.driveFileId) ?? null,
      modifiedTime: readString(data.modifiedTime) ?? null,
      madeNew: data.madeNew === true,
    }),
    { recipe, folderId, expectedModifiedTime }
  );
}

/* -------------------------------- Insights -------------------------------- */

export function getHistory() {
  return request('GET', '/api/insights/data', (data) => ({
    exists: Boolean(data.exists),
    spreadsheetUrl: readString(data.spreadsheetUrl) ?? null,
    rows: readArray<DailySummaryRow>(data.rows),
  }));
}

export function syncHistory(days: number, timeZone: string) {
  return request(
    'POST',
    '/api/insights/sync',
    (data) => ({
      spreadsheetUrl: readString(data.spreadsheetUrl) ?? null,
      rows: readArray<DailySummaryRow>(data.rows),
      updatedDatesCount:
        typeof data.updatedDatesCount === 'number' ? data.updatedDatesCount : 0,
      warnings: readArray<string>(data.warnings),
      hasScopeGap: Boolean(data.hasScopeGap),
    }),
    { days, timeZone }
  );
}

export interface DayNutritionTotals {
  caloriesIn: number;
  fatGrams: number;
  proteinGrams: number;
  totalCarbsGrams: number;
  fiberGrams: number;
  sugarAlcoholsGrams: number;
  netCarbsGrams: number;
}

/** Updates one day in the history sheet, if the sheet already exists. */
export function patchHistoryDay(date: string, totals: DayNutritionTotals) {
  return request('POST', '/api/insights/sync', ignore, {
    onlyIfExists: true,
    nutritionPatch: { date, ...totals },
  });
}

export function askInsights(
  question: string,
  rows: DailySummaryRow[],
  targets: DailyTargets
) {
  return request(
    'POST',
    '/api/insights/ask',
    (data) => data as unknown as InsightsAskResponse,
    { question, rows, targets }
  );
}
