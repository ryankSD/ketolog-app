import {
  GoogleHealthApiError,
  googleHealthFetch,
  listNutritionLogsInRange,
} from './google-health';
import type { DailySummaryPatch } from './google-sheets';

const GRAMS_PER_LB = 453.59237;
const ML_PER_FL_OZ = 29.5735;

export function formatIsoToLocalDateKey(
  iso: string,
  timeZone = 'UTC'
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    // en-CA produces YYYY-MM-DD cleanly
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

interface CivilDate {
  year: number;
  month: number;
  day: number;
}

/** Google Health's CivilDateTime. Without a time it means midnight. */
interface CivilDateTime {
  date?: Partial<CivilDate>;
}

function dateKeyToCivilDateTime(dateKey: string): { date: CivilDate } {
  const [year, month, day] = dateKey.split('-').map(Number);
  return { date: { year, month, day } };
}

function civilDateToKey(cd?: Partial<CivilDate> | null): string {
  if (!cd || !cd.year || !cd.month || !cd.day) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${cd.year}-${pad(cd.month)}-${pad(cd.day)}`;
}

/** Counts calendar days, so a daylight saving change can't skip or repeat one. */
function getDateKeyOffsetDays(daysAgo: number, timeZone: string): string {
  const today = formatIsoToLocalDateKey(new Date().toISOString(), timeZone);
  const target = new Date(`${today}T00:00:00Z`);
  target.setUTCDate(target.getUTCDate() - daysAgo);
  return target.toISOString().slice(0, 10);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

async function listGenericDataPoints(
  accessToken: string,
  dataType: string,
  filter?: string,
  useReconcile = false,
  maxPages = 15
): Promise<Record<string, unknown>[]> {
  const results: Record<string, unknown>[] = [];
  let pageToken: string | undefined;
  const basePath = `/users/me/dataTypes/${dataType}/dataPoints${useReconcile ? ':reconcile' : ''}`;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams();
    if (filter) params.set('filter', filter);
    if (pageToken) params.set('pageToken', pageToken);
    const qs = params.toString();
    const path = qs ? `${basePath}?${qs}` : basePath;

    const data = await googleHealthFetch<{
      dataPoints?: Record<string, unknown>[];
      nextPageToken?: string;
    }>(path, accessToken, { method: 'GET' });

    if (Array.isArray(data.dataPoints)) {
      results.push(...data.dataPoints);
    }
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return results;
}

async function runDailyRollUpChunked(
  accessToken: string,
  dataType: string,
  totalDays: number,
  maxChunkDays: number,
  timeZone: string
): Promise<Record<string, unknown>[]> {
  const allRollups: Record<string, unknown>[] = [];
  let remainingEndOffset = 0;

  while (remainingEndOffset < totalDays) {
    const chunkSpan = Math.min(maxChunkDays - 1, totalDays - remainingEndOffset);
    const startOffset = remainingEndOffset + chunkSpan;
    const endOffset = remainingEndOffset;

    const startKey = getDateKeyOffsetDays(startOffset, timeZone);
    // The end is exclusive, so it is the day after the chunk's last day
    const endKey = getDateKeyOffsetDays(endOffset - 1, timeZone);

    const res = await googleHealthFetch<{
      rollupDataPoints?: Record<string, unknown>[];
    }>(`/users/me/dataTypes/${dataType}/dataPoints:dailyRollUp`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        range: {
          start: dateKeyToCivilDateTime(startKey),
          end: dateKeyToCivilDateTime(endKey),
        },
        windowSizeDays: 1,
      }),
    });

    if (Array.isArray(res.rollupDataPoints)) {
      allRollups.push(...res.rollupDataPoints);
    }

    remainingEndOffset += chunkSpan + 1;
  }

  return allRollups;
}

function extractPointDateKey(
  dp: Record<string, unknown>,
  nestedKey: string,
  timeZone: string
): string {
  const nested = (dp[nestedKey] || {}) as Record<string, unknown>;

  // 1. Civil date (daily metrics & rollups)
  const civilDate =
    (nested.date as Partial<CivilDate> | undefined) ||
    (dp.date as Partial<CivilDate> | undefined) ||
    (dp.civilStartTime as CivilDateTime | undefined)?.date;
  const fromCivil = civilDateToKey(civilDate);
  if (fromCivil) return fromCivil;

  // 2. Sample time / interval startTime / endTime
  const interval = (nested.interval || dp.interval) as
    | { startTime?: string; endTime?: string }
    | undefined;
  const sampleTime = nested.sampleTime as
    | { physicalTime?: string }
    | undefined;
  const iso =
    sampleTime?.physicalTime ||
    interval?.endTime ||
    interval?.startTime ||
    (nested.endTime as string | undefined) ||
    (nested.startTime as string | undefined);

  if (typeof iso === 'string') {
    return formatIsoToLocalDateKey(iso, timeZone);
  }
  return '';
}

function extractNumericDeep(obj: unknown, keys: string[]): number | null {
  if (typeof obj === 'number' && Number.isFinite(obj)) return obj;
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Record<string, unknown>;
  for (const key of keys) {
    if (key in rec) {
      const val = rec[key];
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim() !== '') {
        const parsed = Number(val);
        if (Number.isFinite(parsed)) return parsed;
      }
      if (val && typeof val === 'object') {
        const inner = extractNumericDeep(val, [
          'value',
          'kcal',
          'grams',
          'kilograms',
          'pounds',
          'milliliters',
          'liters',
          'count',
          'beatsPerMinute',
          'bpm',
          'percentage',
          'percent',
          'sum',
          'avg',
          'mean',
        ]);
        if (inner !== null) return inner;
      }
    }
  }
  return null;
}

export interface SyncHealthMetricsResult {
  patches: DailySummaryPatch[];
  warnings: string[];
  hasScopeGap: boolean;
}

/**
 * Pulls nutrition logs + body comp + energy/steps + sleep + resting HR + hydration
 * from Google Health API v4 over the last `days` days and returns merged per-date
 * patches ready to upsert into the governed Google Sheet.
 */
export async function collectHealthDailySummaries(
  accessToken: string,
  days = 14,
  timeZone = 'UTC'
): Promise<SyncHealthMetricsResult> {
  const safeDays = Math.min(30, Math.max(1, Math.round(days)));
  // Reads a day more than needed, then drops days before firstDay: the read
  // starts partway through a day, and its partial totals would replace full ones
  const readDays = safeDays + 2;
  const firstDay = getDateKeyOffsetDays(safeDays, timeZone);
  const cutoffMs = Date.now() - readDays * 24 * 60 * 60 * 1000;
  const cutoffIso = new Date(cutoffMs).toISOString();

  const byDate = new Map<string, DailySummaryPatch>();
  const warnings: string[] = [];
  let hasScopeGap = false;

  const getPatch = (date: string): DailySummaryPatch => {
    let existing = byDate.get(date);
    if (!existing) {
      existing = { date };
      byDate.set(date, existing);
    }
    return existing;
  };

  const handleMetricError = (label: string, err: unknown) => {
    if (err instanceof GoogleHealthApiError) {
      if (err.status === 401) {
        throw err; // Propagate 401 so caller refreshes or prompts reconnect
      }
      if (err.status === 403) {
        hasScopeGap = true;
        warnings.push(
          `${label}: permission not granted yet (reconnect Google Health to enable).`
        );
        return;
      }
      warnings.push(`${label}: ${err.message}`);
      return;
    }
    warnings.push(
      `${label}: ${err instanceof Error ? err.message : 'unavailable'}`
    );
  };

  // 1. Nutrition logs (exact Net Carbs including [SA:Xg])
  try {
    const entries = await listNutritionLogsInRange(accessToken, readDays);
    const nutritionTotals = new Map<
      string,
      {
        caloriesIn: number;
        fatGrams: number;
        proteinGrams: number;
        totalCarbsGrams: number;
        fiberGrams: number;
        sugarAlcoholsGrams: number;
        netCarbsGrams: number;
      }
    >();

    for (const e of entries) {
      const dateKey = formatIsoToLocalDateKey(e.timestamp, timeZone);
      if (!dateKey) continue;
      const cur = nutritionTotals.get(dateKey) || {
        caloriesIn: 0,
        fatGrams: 0,
        proteinGrams: 0,
        totalCarbsGrams: 0,
        fiberGrams: 0,
        sugarAlcoholsGrams: 0,
        netCarbsGrams: 0,
      };
      cur.caloriesIn += e.calories;
      cur.fatGrams += e.totalFatGrams;
      cur.proteinGrams += e.proteinGrams;
      cur.totalCarbsGrams += e.totalCarbsGrams;
      cur.fiberGrams += e.dietaryFiberGrams;
      cur.sugarAlcoholsGrams += e.sugarAlcoholsGrams;
      cur.netCarbsGrams += e.netCarbsGrams;
      nutritionTotals.set(dateKey, cur);
    }

    for (const [dateKey, totals] of nutritionTotals) {
      const patch = getPatch(dateKey);
      patch.caloriesIn = Math.round(totals.caloriesIn);
      patch.fatGrams = round1(totals.fatGrams);
      patch.proteinGrams = round1(totals.proteinGrams);
      patch.totalCarbsGrams = round1(totals.totalCarbsGrams);
      patch.fiberGrams = round1(totals.fiberGrams);
      patch.sugarAlcoholsGrams = round1(totals.sugarAlcoholsGrams);
      patch.netCarbsGrams = round1(totals.netCarbsGrams);
    }
  } catch (err) {
    handleMetricError('Nutrition', err);
  }

  // 2. Hydration (covered by googlehealth.nutrition.readonly)
  try {
    let points: Record<string, unknown>[];
    try {
      points = await listGenericDataPoints(
        accessToken,
        'hydration-log',
        `hydration_log.interval.start_time >= "${cutoffIso}"`
      );
    } catch (e) {
      if (e instanceof GoogleHealthApiError && e.status === 400) {
        points = await listGenericDataPoints(accessToken, 'hydration-log');
      } else {
        throw e;
      }
    }

    const ozByDate = new Map<string, number>();
    for (const dp of points) {
      const dateKey = extractPointDateKey(dp, 'hydrationLog', timeZone);
      if (!dateKey) continue;
      const log = (dp.hydrationLog || {}) as Record<string, unknown>;
      const ml = extractNumericDeep(log, ['amountConsumed', 'volume', 'milliliters']);
      if (ml !== null && ml > 0) {
        // Values <= 20 are likely liters; otherwise milliliters
        const oz = ml <= 20 ? (ml * 1000) / ML_PER_FL_OZ : ml / ML_PER_FL_OZ;
        ozByDate.set(dateKey, (ozByDate.get(dateKey) || 0) + oz);
      }
    }
    for (const [dateKey, oz] of ozByDate) {
      getPatch(dateKey).hydrationOz = round1(oz);
    }
  } catch (err) {
    handleMetricError('Hydration', err);
  }

  // 3. Weight (grams -> lbs)
  try {
    let points: Record<string, unknown>[];
    try {
      points = await listGenericDataPoints(
        accessToken,
        'weight',
        `weight.sample_time.physical_time >= "${cutoffIso}"`
      );
    } catch (e) {
      if (e instanceof GoogleHealthApiError && e.status === 400) {
        points = await listGenericDataPoints(accessToken, 'weight');
      } else {
        throw e;
      }
    }

    const weightBuckets = new Map<string, number[]>();
    for (const dp of points) {
      const dateKey = extractPointDateKey(dp, 'weight', timeZone);
      if (!dateKey) continue;
      const w = (dp.weight || {}) as Record<string, unknown>;
      const grams = extractNumericDeep(w, ['weightGrams', 'grams', 'mass']);
      const kg = extractNumericDeep(w, ['weightKilograms', 'kilograms', 'kg']);
      const lbs =
        grams !== null && grams > 1000
          ? grams / GRAMS_PER_LB
          : kg !== null && kg > 20
            ? kg * 2.2046226
            : grams !== null && grams > 20 && grams < 500
              ? grams * 2.2046226
              : null;

      if (lbs !== null && lbs > 40 && lbs < 1000) {
        const arr = weightBuckets.get(dateKey) || [];
        arr.push(lbs);
        weightBuckets.set(dateKey, arr);
      }
    }
    for (const [dateKey, arr] of weightBuckets) {
      const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
      getPatch(dateKey).weightLb = round1(avg);
    }
  } catch (err) {
    handleMetricError('Weight', err);
  }

  // 4. Body Fat %
  try {
    let points: Record<string, unknown>[];
    try {
      points = await listGenericDataPoints(
        accessToken,
        'body-fat',
        `body_fat.sample_time.physical_time >= "${cutoffIso}"`
      );
    } catch (e) {
      if (e instanceof GoogleHealthApiError && e.status === 400) {
        points = await listGenericDataPoints(accessToken, 'body-fat');
      } else {
        throw e;
      }
    }

    const bfBuckets = new Map<string, number[]>();
    for (const dp of points) {
      const dateKey = extractPointDateKey(dp, 'bodyFat', timeZone);
      if (!dateKey) continue;
      const bf = (dp.bodyFat || {}) as Record<string, unknown>;
      const pct = extractNumericDeep(bf, [
        'percentage',
        'bodyFatPercentage',
        'percent',
        'value',
      ]);
      if (pct !== null && pct > 0 && pct < 80) {
        const normalized = pct <= 1 ? pct * 100 : pct;
        const arr = bfBuckets.get(dateKey) || [];
        arr.push(normalized);
        bfBuckets.set(dateKey, arr);
      }
    }
    for (const [dateKey, arr] of bfBuckets) {
      const avg = arr.reduce((s, v) => s + v, 0) / arr.length;
      getPatch(dateKey).bodyFatPct = round1(avg);
    }
  } catch (err) {
    handleMetricError('Body Fat', err);
  }

  // 5. Total Calories Burned (dailyRollUp, 14-day max chunk)
  try {
    const rollups = await runDailyRollUpChunked(
      accessToken,
      'total-calories',
      safeDays,
      14,
      timeZone
    );
    for (const dp of rollups) {
      const dateKey = extractPointDateKey(dp, 'totalCalories', timeZone);
      if (!dateKey) continue;
      const kcal = extractNumericDeep(dp.totalCalories, ['kcalSum']);
      if (kcal !== null && kcal > 0) {
        getPatch(dateKey).caloriesBurned = Math.round(kcal);
      }
    }
  } catch (err) {
    handleMetricError('Calories Burned', err);
  }

  // 6. Steps (dailyRollUp, 14-day chunk)
  try {
    const rollups = await runDailyRollUpChunked(
      accessToken,
      'steps',
      safeDays,
      14,
      timeZone
    );
    for (const dp of rollups) {
      const dateKey = extractPointDateKey(dp, 'steps', timeZone);
      if (!dateKey) continue;
      const count = extractNumericDeep(dp.steps, ['countSum']);
      if (count !== null && count >= 0) {
        getPatch(dateKey).steps = Math.round(count);
      }
    }
  } catch (err) {
    handleMetricError('Steps', err);
  }

  // 7. Exercise calories (reconcile, so a workout from two sources counts once)
  try {
    const points = await listGenericDataPoints(
      accessToken,
      'exercise',
      `exercise.interval.civil_start_time >= "${firstDay}"`,
      true
    );
    for (const dp of points) {
      const dateKey = extractPointDateKey(dp, 'exercise', timeZone);
      if (!dateKey) continue;
      const exercise = (dp.exercise || {}) as Record<string, unknown>;
      const kcal = extractNumericDeep(exercise.metricsSummary, ['caloriesKcal']);
      if (kcal !== null && kcal > 0) {
        const patch = getPatch(dateKey);
        patch.exerciseCalories = Math.round((patch.exerciseCalories ?? 0) + kcal);
      }
    }
  } catch (err) {
    handleMetricError('Exercise', err);
  }

  // 8. Sleep (reconcile -> sum hours by wake-up date)
  try {
    let points: Record<string, unknown>[];
    try {
      points = await listGenericDataPoints(
        accessToken,
        'sleep',
        `sleep.interval.end_time >= "${cutoffIso}"`,
        true
      );
    } catch (e) {
      if (e instanceof GoogleHealthApiError && e.status === 400) {
        points = await listGenericDataPoints(accessToken, 'sleep', undefined, true);
      } else {
        throw e;
      }
    }

    const sleepHoursByDate = new Map<string, number>();
    for (const dp of points) {
      const sleep = (dp.sleep || {}) as Record<string, unknown>;
      const interval = (sleep.interval || dp.interval) as
        | { startTime?: string; endTime?: string }
        | undefined;
      const dateKey = extractPointDateKey(dp, 'sleep', timeZone);
      if (!dateKey) continue;

      let hours: number | null = null;
      const minutesAsleep = extractNumericDeep(sleep, [
        'minutesAsleep',
        'durationMinutes',
        'sleepDurationMinutes',
      ]);
      if (minutesAsleep !== null && minutesAsleep > 0) {
        hours = minutesAsleep / 60;
      } else if (interval?.startTime && interval?.endTime) {
        const diffMs =
          new Date(interval.endTime).getTime() -
          new Date(interval.startTime).getTime();
        if (diffMs > 0 && diffMs < 24 * 60 * 60 * 1000) {
          hours = diffMs / (1000 * 60 * 60);
        }
      }

      if (hours !== null && hours > 0) {
        sleepHoursByDate.set(
          dateKey,
          (sleepHoursByDate.get(dateKey) || 0) + hours
        );
      }
    }
    for (const [dateKey, hrs] of sleepHoursByDate) {
      getPatch(dateKey).sleepHours = round2(hrs);
    }
  } catch (err) {
    handleMetricError('Sleep', err);
  }

  // 9. Daily Resting Heart Rate
  try {
    const points = await listGenericDataPoints(
      accessToken,
      'daily-resting-heart-rate'
    );
    for (const dp of points) {
      const dateKey = extractPointDateKey(
        dp,
        'dailyRestingHeartRate',
        timeZone
      );
      if (!dateKey) continue;
      const rhrObj = (dp.dailyRestingHeartRate || {}) as Record<string, unknown>;
      const bpm = extractNumericDeep(rhrObj, [
        'beatsPerMinute',
        'restingHeartRate',
        'bpm',
        'value',
      ]);
      if (bpm !== null && bpm >= 25 && bpm <= 200) {
        getPatch(dateKey).restingHeartRate = Math.round(bpm);
      }
    }
  } catch (err) {
    handleMetricError('Resting Heart Rate', err);
  }

  const patches = Array.from(byDate.values())
    .filter((patch) => patch.date >= firstDay)
    .sort((a, b) => a.date.localeCompare(b.date));

  return { patches, warnings, hasScopeGap };
}
