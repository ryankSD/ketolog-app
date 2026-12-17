import { readFavoriteTaps } from './favorite-taps';
import { readFoodPreferences } from './food-preferences';
import {
  GOOGLE_DRIVE_BASE_URL,
  GOOGLE_FOLDER_MIME,
  GoogleDriveApiError,
} from './google-drive';
import type {
  AppBackupPayload,
  DailySummaryRow,
  DriveWorkspaceStatus,
} from './types';

export const GOOGLE_DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3';
const GOOGLE_SHEETS_BASE_URL = 'https://sheets.googleapis.com/v4';
const GOOGLE_SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

export const HISTORY_SHEET_TAB = 'Daily Summary';
export const HISTORY_HEADERS = [
  'Date',
  'Calories In',
  'Fat (g)',
  'Protein (g)',
  'Total Carbs (g)',
  'Fiber (g)',
  'Sugar Alc (g)',
  'Net Carbs (g)',
  'Hydration (oz)',
  'Calories Burned',
  'Calorie Deficit',
  'Steps',
  'Weight (lb)',
  'Body Fat (%)',
  'Sleep (hrs)',
  'Resting HR',
  'Notes',
  // Last, so sheets made before it was added keep their columns
  'Exercise Calories',
] as const;

type ManagedRole =
  | 'root'
  | 'history_sheet'
  | 'meal_photos'
  | 'app_backup'
  | 'recipe_book'
  | 'recipes';

interface DriveMetaFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
}

export async function parseApiError(res: Response, label: string): Promise<GoogleDriveApiError> {
  const text = await res.text();
  if (!text) {
    return new GoogleDriveApiError(
      `${label} failed with HTTP ${res.status}`,
      res.status
    );
  }
  try {
    const data = JSON.parse(text) as { error?: { message?: string } };
    return new GoogleDriveApiError(
      data.error?.message || `${label} failed with HTTP ${res.status}`,
      res.status,
      data
    );
  } catch {
    return new GoogleDriveApiError(text.slice(0, 300), res.status, { raw: text });
  }
}

async function findManagedFileByRole(
  accessToken: string,
  role: ManagedRole,
  mimeType?: string
): Promise<DriveMetaFile | null> {
  const qParts = [
    'trashed = false',
    `appProperties has { key='ketologRole' and value='${role}' }`,
  ];
  if (mimeType) {
    qParts.push(`mimeType = '${mimeType}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,parents)',
    orderBy: 'modifiedTime desc',
    pageSize: '5',
  });

  const res = await fetch(`${GOOGLE_DRIVE_BASE_URL}/files?${params.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    throw await parseApiError(res, 'Google Drive lookup');
  }

  const data = (await res.json()) as { files?: DriveMetaFile[] };
  return data.files?.[0] ?? null;
}

async function createDriveFolder(
  accessToken: string,
  name: string,
  role: ManagedRole,
  parentId?: string
): Promise<DriveMetaFile> {
  const res = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files?fields=id,name,mimeType,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        mimeType: GOOGLE_FOLDER_MIME,
        ...(parentId ? { parents: [parentId] } : {}),
        appProperties: { ketologRole: role },
      }),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, `Create Drive folder "${name}"`);
  }

  return (await res.json()) as DriveMetaFile;
}

export async function ensureKetoLogRootFolder(
  accessToken: string
): Promise<DriveMetaFile> {
  const existing = await findManagedFileByRole(
    accessToken,
    'root',
    GOOGLE_FOLDER_MIME
  );
  if (existing) return existing;
  return createDriveFolder(accessToken, 'KetoLog', 'root');
}

export async function ensureMealPhotosFolder(
  accessToken: string
): Promise<DriveMetaFile> {
  const existing = await findManagedFileByRole(
    accessToken,
    'meal_photos',
    GOOGLE_FOLDER_MIME
  );
  if (existing) return existing;
  const root = await ensureKetoLogRootFolder(accessToken);
  return createDriveFolder(accessToken, 'Meal Photos', 'meal_photos', root.id);
}

/** Where recipes go when no recipes folder is chosen in Settings. */
export async function ensureRecipesFolder(
  accessToken: string
): Promise<DriveMetaFile> {
  const existing = await findManagedFileByRole(
    accessToken,
    'recipes',
    GOOGLE_FOLDER_MIME
  );
  if (existing) return existing;
  const root = await ensureKetoLogRootFolder(accessToken);
  return createDriveFolder(accessToken, 'Recipes', 'recipes', root.id);
}

export async function findHistorySpreadsheet(
  accessToken: string
): Promise<DriveMetaFile | null> {
  return findManagedFileByRole(accessToken, 'history_sheet', GOOGLE_SHEET_MIME);
}

export async function ensureHistorySpreadsheet(
  accessToken: string
): Promise<DriveMetaFile> {
  const existing = await findHistorySpreadsheet(accessToken);
  if (existing) return existing;

  const root = await ensureKetoLogRootFolder(accessToken);

  // 1. Create the Google Sheet via Sheets API v4 (authorized by drive.file)
  const createRes = await fetch(`${GOOGLE_SHEETS_BASE_URL}/spreadsheets`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: 'KetoLog History' },
      sheets: [
        {
          properties: {
            title: HISTORY_SHEET_TAB,
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
    cache: 'no-store',
  });

  if (!createRes.ok) {
    throw await parseApiError(createRes, 'Create KetoLog History spreadsheet');
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };
  const spreadsheetId = created.spreadsheetId;

  // 2. Move into KetoLog/ folder and attach ketologRole appProperty
  const patchRes = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files/${encodeURIComponent(spreadsheetId)}?addParents=${encodeURIComponent(root.id)}&fields=id,name,mimeType,webViewLink`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appProperties: { ketologRole: 'history_sheet' },
      }),
      cache: 'no-store',
    }
  );

  let meta: DriveMetaFile = {
    id: spreadsheetId,
    name: 'KetoLog History',
    mimeType: GOOGLE_SHEET_MIME,
    webViewLink:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };

  if (patchRes.ok) {
    meta = (await patchRes.json()) as DriveMetaFile;
  }

  // 3. Write header row
  const range = encodeURIComponent(`'${HISTORY_SHEET_TAB}'!A1:R1`);
  const headerRes = await fetch(
    `${GOOGLE_SHEETS_BASE_URL}/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [[...HISTORY_HEADERS]],
      }),
      cache: 'no-store',
    }
  );

  if (!headerRes.ok) {
    throw await parseApiError(headerRes, 'Initialize spreadsheet headers');
  }

  return meta;
}

function parseOptionalNumber(cell: unknown): number | null {
  if (cell === null || cell === undefined || cell === '') return null;
  const num = Number(cell);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
}

function formatDateCell(cell: unknown): string {
  if (typeof cell === 'string') {
    const trimmed = cell.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  // Handle Google Sheets serial date numbers (days since 1899-12-30)
  if (typeof cell === 'number' && Number.isFinite(cell) && cell > 20000) {
    const ms = Math.round((cell - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return '';
}

function rowToDailySummary(row: unknown[]): DailySummaryRow | null {
  const date = formatDateCell(row[0]);
  if (!date) return null;

  const caloriesIn = parseOptionalNumber(row[1]);
  const caloriesBurned = parseOptionalNumber(row[9]);
  const rawDeficit = parseOptionalNumber(row[10]);
  const calorieDeficit =
    rawDeficit !== null
      ? rawDeficit
      : caloriesBurned !== null && caloriesIn !== null
        ? Math.round(caloriesBurned - caloriesIn)
        : null;

  return {
    date,
    caloriesIn,
    fatGrams: parseOptionalNumber(row[2]),
    proteinGrams: parseOptionalNumber(row[3]),
    totalCarbsGrams: parseOptionalNumber(row[4]),
    fiberGrams: parseOptionalNumber(row[5]),
    sugarAlcoholsGrams: parseOptionalNumber(row[6]),
    netCarbsGrams: parseOptionalNumber(row[7]),
    hydrationOz: parseOptionalNumber(row[8]),
    caloriesBurned,
    calorieDeficit,
    steps: parseOptionalNumber(row[11]),
    weightLb: parseOptionalNumber(row[12]),
    bodyFatPct: parseOptionalNumber(row[13]),
    sleepHours: parseOptionalNumber(row[14]),
    restingHeartRate: parseOptionalNumber(row[15]),
    notes: typeof row[16] === 'string' ? row[16] : '',
    exerciseCalories: parseOptionalNumber(row[17]),
  };
}

function dailySummaryToRow(row: DailySummaryRow): Array<string | number> {
  const numOrBlank = (v: number | null) => (v === null ? '' : v);
  return [
    row.date,
    numOrBlank(row.caloriesIn),
    numOrBlank(row.fatGrams),
    numOrBlank(row.proteinGrams),
    numOrBlank(row.totalCarbsGrams),
    numOrBlank(row.fiberGrams),
    numOrBlank(row.sugarAlcoholsGrams),
    numOrBlank(row.netCarbsGrams),
    numOrBlank(row.hydrationOz),
    numOrBlank(row.caloriesBurned),
    numOrBlank(row.calorieDeficit),
    numOrBlank(row.steps),
    numOrBlank(row.weightLb),
    numOrBlank(row.bodyFatPct),
    numOrBlank(row.sleepHours),
    numOrBlank(row.restingHeartRate),
    row.notes || '',
    numOrBlank(row.exerciseCalories),
  ];
}

export async function readDailyHistoryRows(
  accessToken: string,
  spreadsheetId: string
): Promise<DailySummaryRow[]> {
  const range = encodeURIComponent(`'${HISTORY_SHEET_TAB}'!A2:R`);
  const res = await fetch(
    `${GOOGLE_SHEETS_BASE_URL}/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, 'Read KetoLog History spreadsheet');
  }

  const data = (await res.json()) as { values?: unknown[][] };
  const rawRows = Array.isArray(data.values) ? data.values : [];

  const byDate = new Map<string, DailySummaryRow>();
  for (const r of rawRows) {
    const parsed = rowToDailySummary(r);
    if (parsed) {
      byDate.set(parsed.date, parsed);
    }
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export type DailySummaryPatch = { date: string } & Partial<
  Omit<DailySummaryRow, 'date'>
>;

function emptyRow(date: string): DailySummaryRow {
  return {
    date,
    caloriesIn: null,
    fatGrams: null,
    proteinGrams: null,
    totalCarbsGrams: null,
    fiberGrams: null,
    sugarAlcoholsGrams: null,
    netCarbsGrams: null,
    hydrationOz: null,
    caloriesBurned: null,
    calorieDeficit: null,
    steps: null,
    weightLb: null,
    bodyFatPct: null,
    sleepHours: null,
    restingHeartRate: null,
    exerciseCalories: null,
    notes: '',
  };
}

export async function upsertDailySummaryRows(
  accessToken: string,
  spreadsheetId: string,
  patches: DailySummaryPatch[]
): Promise<DailySummaryRow[]> {
  const existingRows = await readDailyHistoryRows(accessToken, spreadsheetId);
  const byDate = new Map<string, DailySummaryRow>(
    existingRows.map((r) => [r.date, r])
  );

  for (const patch of patches) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(patch.date)) continue;
    const base = byDate.get(patch.date) || emptyRow(patch.date);
    const merged: DailySummaryRow = {
      ...base,
      caloriesIn:
        patch.caloriesIn !== undefined ? patch.caloriesIn : base.caloriesIn,
      fatGrams: patch.fatGrams !== undefined ? patch.fatGrams : base.fatGrams,
      proteinGrams:
        patch.proteinGrams !== undefined
          ? patch.proteinGrams
          : base.proteinGrams,
      totalCarbsGrams:
        patch.totalCarbsGrams !== undefined
          ? patch.totalCarbsGrams
          : base.totalCarbsGrams,
      fiberGrams:
        patch.fiberGrams !== undefined ? patch.fiberGrams : base.fiberGrams,
      sugarAlcoholsGrams:
        patch.sugarAlcoholsGrams !== undefined
          ? patch.sugarAlcoholsGrams
          : base.sugarAlcoholsGrams,
      netCarbsGrams:
        patch.netCarbsGrams !== undefined
          ? patch.netCarbsGrams
          : base.netCarbsGrams,
      hydrationOz:
        patch.hydrationOz !== undefined ? patch.hydrationOz : base.hydrationOz,
      caloriesBurned:
        patch.caloriesBurned !== undefined
          ? patch.caloriesBurned
          : base.caloriesBurned,
      calorieDeficit: base.calorieDeficit,
      steps: patch.steps !== undefined ? patch.steps : base.steps,
      weightLb: patch.weightLb !== undefined ? patch.weightLb : base.weightLb,
      bodyFatPct:
        patch.bodyFatPct !== undefined ? patch.bodyFatPct : base.bodyFatPct,
      sleepHours:
        patch.sleepHours !== undefined ? patch.sleepHours : base.sleepHours,
      restingHeartRate:
        patch.restingHeartRate !== undefined
          ? patch.restingHeartRate
          : base.restingHeartRate,
      exerciseCalories:
        patch.exerciseCalories !== undefined
          ? patch.exerciseCalories
          : base.exerciseCalories,
      // Always preserve user's manual Notes unless explicitly provided
      notes: patch.notes !== undefined ? patch.notes : base.notes,
    };

    if (merged.caloriesBurned !== null && merged.caloriesIn !== null) {
      merged.calorieDeficit = Math.round(merged.caloriesBurned - merged.caloriesIn);
    } else if (patch.calorieDeficit !== undefined) {
      merged.calorieDeficit = patch.calorieDeficit;
    } else {
      merged.calorieDeficit = null;
    }

    byDate.set(patch.date, merged);
  }

  const sorted = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const values: Array<Array<string | number>> = [
    [...HISTORY_HEADERS],
    ...sorted.map(dailySummaryToRow),
  ];

  const endRow = Math.max(values.length, existingRows.length + 1);
  // Pad blank rows if row count shrank (defensive)
  while (values.length < endRow) {
    values.push(Array(HISTORY_HEADERS.length).fill(''));
  }

  const range = encodeURIComponent(`'${HISTORY_SHEET_TAB}'!A1:R${values.length}`);
  const writeRes = await fetch(
    `${GOOGLE_SHEETS_BASE_URL}/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values }),
      cache: 'no-store',
    }
  );

  if (!writeRes.ok) {
    throw await parseApiError(writeRes, 'Write KetoLog History rows');
  }

  return sorted;
}

export async function deleteHistorySpreadsheet(
  accessToken: string
): Promise<{ deleted: boolean; spreadsheetId?: string }> {
  const existing = await findHistorySpreadsheet(accessToken);
  if (!existing) {
    return { deleted: false };
  }

  const res = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files/${encodeURIComponent(existing.id)}`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, 'Delete KetoLog History spreadsheet');
  }

  return { deleted: true, spreadsheetId: existing.id };
}

export async function uploadMealPhotoToDrive(
  accessToken: string,
  params: { base64: string; mimeType: string; fileName: string }
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const photosFolder = await ensureMealPhotosFolder(accessToken);
  const boundary = `ketolog_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    mimeType: params.mimeType,
    parents: [photosFolder.id],
    appProperties: { ketologRole: 'meal_photo' },
  });

  const binary = Buffer.from(params.base64, 'base64');
  const preamble = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
    'utf8'
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([preamble, binary, epilogue]);

  const res = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_URL}/files?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, 'Upload meal photo to Drive');
  }

  return (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };
}

export async function readAppBackupFromDrive(
  accessToken: string
): Promise<AppBackupPayload | null> {
  const existing = await findManagedFileByRole(
    accessToken,
    'app_backup',
    'application/json'
  );
  if (!existing) return null;

  const res = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files/${encodeURIComponent(existing.id)}?alt=media`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, 'Read KetoLog app backup');
  }

  try {
    const parsed = (await res.json()) as Partial<AppBackupPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.targets) {
      return null;
    }
    return {
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      updatedAt:
        typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      targets: parsed.targets,
      recipesFolder: parsed.recipesFolder ?? null,
      saveMealPhotos: Boolean(parsed.saveMealPhotos),
      favoriteTaps: readFavoriteTaps(parsed.favoriteTaps),
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      foodPreferences: readFoodPreferences(parsed.foodPreferences),
    };
  } catch {
    return null;
  }
}

export async function writeAppBackupToDrive(
  accessToken: string,
  payload: AppBackupPayload
): Promise<{ id: string; updatedAt: number }> {
  const id = await writeManagedJson(
    accessToken,
    'app_backup',
    'ketolog-config.json',
    payload
  );
  return { id, updatedAt: payload.updatedAt };
}

/** Reads a JSON file the app keeps in Drive. Null if there isn't one. */
export async function readManagedJson(
  accessToken: string,
  role: ManagedRole
): Promise<unknown> {
  const existing = await findManagedFileByRole(
    accessToken,
    role,
    'application/json'
  );
  if (!existing) return null;
  const res = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files/${encodeURIComponent(existing.id)}?alt=media`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );
  if (!res.ok) throw await parseApiError(res, `Read ${existing.name}`);
  return res.json();
}

/** Writes a JSON file in the KetoLog folder, creating it the first time. */
export async function writeManagedJson(
  accessToken: string,
  role: ManagedRole,
  fileName: string,
  content: unknown
): Promise<string> {
  const existing = await findManagedFileByRole(
    accessToken,
    role,
    'application/json'
  );
  const jsonBody = JSON.stringify(content, null, 2);

  if (existing) {
    const res = await fetch(
      `${GOOGLE_DRIVE_UPLOAD_URL}/files/${encodeURIComponent(existing.id)}?uploadType=media&fields=id`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: jsonBody,
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      throw await parseApiError(res, `Update ${fileName}`);
    }

    return existing.id;
  }

  const root = await ensureKetoLogRootFolder(accessToken);
  const boundary = `ketolog_cfg_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    name: fileName,
    mimeType: 'application/json',
    parents: [root.id],
    appProperties: { ketologRole: role },
  });

  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${jsonBody}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_URL}/files?uploadType=multipart&fields=id`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    throw await parseApiError(res, `Create ${fileName}`);
  }

  const created = (await res.json()) as { id: string };
  return created.id;
}

export async function getDriveWorkspaceStatus(
  accessToken: string
): Promise<DriveWorkspaceStatus> {
  const [root, sheet, backupFile] = await Promise.all([
    findManagedFileByRole(accessToken, 'root', GOOGLE_FOLDER_MIME),
    findHistorySpreadsheet(accessToken),
    findManagedFileByRole(accessToken, 'app_backup', 'application/json'),
  ]);

  let rowCount: number | undefined;
  let lastDate: string | undefined;

  if (sheet) {
    try {
      const rows = await readDailyHistoryRows(accessToken, sheet.id);
      rowCount = rows.length;
      lastDate = rows[rows.length - 1]?.date;
    } catch {
      // Ignore read failure if sheet tab was manually modified
    }
  }

  return {
    exists: Boolean(sheet),
    rootFolderId: root?.id,
    spreadsheetId: sheet?.id,
    spreadsheetUrl:
      sheet?.webViewLink ||
      (sheet
        ? `https://docs.google.com/spreadsheets/d/${sheet.id}/edit`
        : undefined),
    rowCount,
    lastDate,
    hasBackup: Boolean(backupFile),
    backupUpdatedAt: backupFile?.modifiedTime
      ? new Date(backupFile.modifiedTime).getTime()
      : undefined,
  };
}
