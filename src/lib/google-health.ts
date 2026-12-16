import {
  calculateNetCarbs,
  clampNonNegative,
  formatFoodDisplayNameWithSA,
  normalizeMealType,
  normalizeTimestamp,
  parseSugarAlcoholTag,
} from './nutrition';
import type { NutritionLogEntry, OtherNutrient, ParsedFoodItem } from './types';

export const GOOGLE_HEALTH_BASE_URL = 'https://health.googleapis.com/v4';
const NUTRITION_DATAPOINTS_PATH = '/users/me/dataTypes/nutrition-log/dataPoints';

export class GoogleHealthApiError extends Error {
  readonly status: number;
  readonly details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'GoogleHealthApiError';
    this.status = status;
    this.details = details;
  }
}

interface GoogleHealthQuantity {
  grams?: number;
  userProvidedUnit?: string;
  kcal?: number;
  value?: number;
}

interface GoogleHealthNutrient {
  nutrient?: string;
  quantity?: GoogleHealthQuantity;
}

interface GoogleHealthInterval {
  startTime?: string;
  startUtcOffset?: string;
  endTime?: string;
  endUtcOffset?: string;
}

interface GoogleHealthNutritionLog {
  foodDisplayName?: string;
  mealType?: string;
  interval?: GoogleHealthInterval;
  energy?: GoogleHealthQuantity;
  totalFat?: GoogleHealthQuantity;
  totalCarbohydrate?: GoogleHealthQuantity;
  nutrients?: GoogleHealthNutrient[];
}

export interface GoogleHealthDataPoint {
  name?: string;
  interval?: GoogleHealthInterval;
  nutritionLog?: GoogleHealthNutritionLog;
}

interface GoogleHealthListResponse {
  dataPoints?: GoogleHealthDataPoint[];
  nextPageToken?: string;
}

function readGrams(quantity?: GoogleHealthQuantity): number {
  if (!quantity) return 0;
  if (typeof quantity.grams === 'number') return quantity.grams;
  if (typeof quantity.value === 'number') return quantity.value;
  return 0;
}

function readKcal(quantity?: GoogleHealthQuantity): number {
  if (!quantity) return 0;
  if (typeof quantity.kcal === 'number') return quantity.kcal;
  if (typeof quantity.value === 'number') return quantity.value;
  return 0;
}

export function buildNutritionLogPayload(item: ParsedFoodItem) {
  const startIso = normalizeTimestamp(item.timestamp);
  const startMs = new Date(startIso).getTime();
  // Google Health API v4 requires startTime to be strictly earlier than endTime
  const endIso = new Date(startMs + 1000).toISOString();
  // Provide startUtcOffset / endUtcOffset (protobuf Duration, e.g. "-28800s") so
  // Google Health computes local civilStartTime instead of defaulting to UTC (0s)
  const offsetSeconds =
    typeof item.utcOffsetSeconds === 'number' && Number.isFinite(item.utcOffsetSeconds)
      ? Math.round(item.utcOffsetSeconds)
      : -new Date(startMs).getTimezoneOffset() * 60;
  const utcOffset = `${offsetSeconds}s`;
  const foodDisplayName = formatFoodDisplayNameWithSA(
    item.foodDisplayName,
    item.sugarAlcoholsGrams
  );

  return {
    nutritionLog: {
      foodDisplayName,
      mealType: normalizeMealType(item.mealType, startIso),
      interval: {
        startTime: startIso,
        startUtcOffset: utcOffset,
        endTime: endIso,
        endUtcOffset: utcOffset,
      },
      energy: { kcal: Math.round(clampNonNegative(item.calories)) },
      totalFat: { grams: clampNonNegative(item.totalFatGrams) },
      totalCarbohydrate: { grams: clampNonNegative(item.totalCarbsGrams) },
      nutrients: [
        {
          nutrient: 'PROTEIN',
          quantity: { grams: clampNonNegative(item.proteinGrams) },
        },
        {
          nutrient: 'DIETARY_FIBER',
          quantity: { grams: clampNonNegative(item.dietaryFiberGrams) },
        },
        ...(item.otherNutrients ?? []).map(({ nutrient, grams, unit }) => ({
          nutrient,
          quantity: { grams, ...(unit ? { userProvidedUnit: unit } : {}) },
        })),
      ],
    },
  };
}

/** Reads a protobuf Duration such as "-28800s". */
function readOffsetSeconds(offset?: string): number | undefined {
  const match = offset?.match(/^(-?\d+)(?:\.\d+)?s$/);
  return match ? Number(match[1]) : undefined;
}

/** Everything in an entry besides the protein and fiber the app shows. */
function readOtherNutrients(nutrients: GoogleHealthNutrient[]): OtherNutrient[] {
  return nutrients.flatMap(({ nutrient, quantity }) => {
    if (
      !nutrient ||
      !quantity ||
      nutrient === 'PROTEIN' ||
      nutrient === 'DIETARY_FIBER' ||
      nutrient === 'NUTRIENT_UNSPECIFIED'
    ) {
      return [];
    }
    const unit = quantity.userProvidedUnit;
    return [
      { nutrient, grams: readGrams(quantity), ...(unit ? { unit } : {}) },
    ];
  });
}

export function mapDataPointToEntry(
  dp: GoogleHealthDataPoint
): NutritionLogEntry | null {
  const log = dp.nutritionLog;
  if (!log) return null;

  const resourceName = dp.name || '';
  const id = resourceName.split('/').pop() || resourceName || crypto.randomUUID();
  const rawFoodDisplayName = log.foodDisplayName || 'Unnamed Food';
  const { displayName, sugarAlcoholsGrams } =
    parseSugarAlcoholTag(rawFoodDisplayName);

  const timestamp = normalizeTimestamp(
    log.interval?.startTime || dp.interval?.startTime
  );
  const utcOffsetSeconds = readOffsetSeconds(
    log.interval?.startUtcOffset || dp.interval?.startUtcOffset
  );
  const calories = Math.round(clampNonNegative(readKcal(log.energy)));
  const totalFatGrams = clampNonNegative(readGrams(log.totalFat));
  const totalCarbsGrams = clampNonNegative(readGrams(log.totalCarbohydrate));

  const nutrients = Array.isArray(log.nutrients) ? log.nutrients : [];
  const otherNutrients = readOtherNutrients(nutrients);
  const proteinNutrient = nutrients.find((n) => n.nutrient === 'PROTEIN');
  const fiberNutrient = nutrients.find((n) => n.nutrient === 'DIETARY_FIBER');

  const proteinGrams = clampNonNegative(readGrams(proteinNutrient?.quantity));
  const dietaryFiberGrams = clampNonNegative(readGrams(fiberNutrient?.quantity));
  const netCarbsGrams = calculateNetCarbs(
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams
  );

  return {
    name: resourceName,
    id,
    rawFoodDisplayName,
    foodDisplayName: displayName,
    mealType: normalizeMealType(log.mealType, timestamp),
    timestamp,
    ...(utcOffsetSeconds !== undefined ? { utcOffsetSeconds } : {}),
    calories,
    totalFatGrams,
    proteinGrams,
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams,
    netCarbsGrams,
    ...(otherNutrients.length > 0 ? { otherNutrients } : {}),
  };
}

async function parseJsonSafely(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

export async function googleHealthFetch<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${GOOGLE_HEALTH_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });

  const data = await parseJsonSafely(res);

  if (!res.ok) {
    const errObj =
      typeof data === 'object' && data !== null && 'error' in data
        ? (data as { error?: { message?: string } }).error
        : undefined;
    const message =
      errObj?.message || `Google Health API request failed with HTTP ${res.status}`;
    throw new GoogleHealthApiError(message, res.status, data);
  }

  return data as T;
}

async function fetchDataPointPages(
  accessToken: string,
  filter?: string
): Promise<GoogleHealthDataPoint[]> {
  const allPoints: GoogleHealthDataPoint[] = [];
  let pageToken: string | undefined;
  const maxPages = 20;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams();
    if (filter) {
      params.set('filter', filter);
    }
    if (pageToken) {
      params.set('pageToken', pageToken);
    }
    const qs = params.toString();
    const path = qs ? `${NUTRITION_DATAPOINTS_PATH}?${qs}` : NUTRITION_DATAPOINTS_PATH;

    const data = await googleHealthFetch<GoogleHealthListResponse>(
      path,
      accessToken,
      { method: 'GET' }
    );

    if (Array.isArray(data.dataPoints)) {
      allPoints.push(...data.dataPoints);
    }

    if (!data.nextPageToken) {
      break;
    }
    pageToken = data.nextPageToken;
  }

  return allPoints;
}

export async function listNutritionLogsInRange(
  accessToken: string,
  days = 8
): Promise<NutritionLogEntry[]> {
  const safeDays = Math.min(90, Math.max(1, Math.round(days)));
  const cutoffMs = Date.now() - safeDays * 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(cutoffMs).toISOString();
  const filter = `nutrition_log.interval.start_time >= "${cutoffIso}"`;

  let dataPoints: GoogleHealthDataPoint[];
  try {
    dataPoints = await fetchDataPointPages(accessToken, filter);
  } catch (error) {
    // Fallback if Health API rejects the filter expression on this backend build
    if (error instanceof GoogleHealthApiError && error.status === 400) {
      dataPoints = await fetchDataPointPages(accessToken);
    } else {
      throw error;
    }
  }

  return dataPoints
    .map(mapDataPointToEntry)
    .filter((entry): entry is NutritionLogEntry => {
      if (!entry) return false;
      const ts = new Date(entry.timestamp).getTime();
      return !Number.isNaN(ts) && ts >= cutoffMs;
    })
    .sort(
      (a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
}

/**
 * Reads nutrition logs from the last 7 full days (8-day UTC window to cover
 * all 7 local calendar days cleanly across timezones) for viewing, editing,
 * and Gemini leftover context.
 */
export async function listRecentNutritionLogs(
  accessToken: string
): Promise<NutritionLogEntry[]> {
  return listNutritionLogsInRange(accessToken, 8);
}

export async function createNutritionLog(
  accessToken: string,
  item: ParsedFoodItem
): Promise<NutritionLogEntry> {
  const payload = buildNutritionLogPayload(item);
  // Google documents the result as an Operation, whose own name is not the
  // entry's. The entry, when included, is in `response`.
  let created: GoogleHealthDataPoint & { response?: GoogleHealthDataPoint };
  try {
    created = await googleHealthFetch(NUTRITION_DATAPOINTS_PATH, accessToken, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const rejected = error instanceof GoogleHealthApiError && error.status === 400;
    if (!rejected || !item.otherNutrients?.length) throw error;
    // An edit has already deleted the old entry, so losing the extra nutrients
    // is better than losing the food
    console.error('Saved without extra nutrients, which were rejected:', error);
    const { otherNutrients: _rejected, ...rest } = item;
    return createNutritionLog(accessToken, rest);
  }

  const names = [created.response?.name, created.name];
  const name = names.find((n) => n?.includes('/dataPoints/')) ?? '';

  return {
    ...item,
    name,
    id: name.split('/').pop() || crypto.randomUUID(),
    rawFoodDisplayName: payload.nutritionLog.foodDisplayName,
  };
}

/**
 * Deletes nutrition logs via Google Health API v4 `batchDelete`.
 * Direct HTTP DELETE on individual dataPoints returns 404 Not Found.
 */
export async function batchDeleteNutritionLogs(
  accessToken: string,
  names: string[]
): Promise<unknown> {
  const validNames = names
    .map((n) => n.trim())
    .filter((n) => n.length > 0);

  if (validNames.length === 0) {
    throw new GoogleHealthApiError(
      'At least one dataPoint resource name is required for deletion.',
      400
    );
  }

  return googleHealthFetch<unknown>(
    `${NUTRITION_DATAPOINTS_PATH}:batchDelete`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ names: validNames }),
    }
  );
}
