import { readDocxText } from './docx-text';
import type { DriveFileItem, DriveFolderItem } from './types';

export const GOOGLE_DRIVE_BASE_URL = 'https://www.googleapis.com/drive/v3';
export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const PDF_MIME = 'application/pdf';
export const GOOGLE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const GOOGLE_SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
export const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** Photos of recipe cards that Gemini can read */
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
/** Files a recipe can be read from */
const RECIPE_MIMES = [GOOGLE_DOC_MIME, PDF_MIME, DOCX_MIME, ...IMAGE_MIMES];
const isRecipeMime = (mime: string | undefined) =>
  mime !== undefined && RECIPE_MIMES.includes(mime);

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB safe cap for Gemini inlineData
const MAX_DOC_CHARS = 60_000;

export class GoogleDriveApiError extends Error {
  readonly status: number;
  readonly details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'GoogleDriveApiError';
    this.status = status;
    this.details = details;
  }
}

async function parseErrorResponse(res: Response): Promise<{
  message: string;
  details: unknown;
}> {
  const text = await res.text();
  if (!text) {
    return {
      message: `Google Drive API request failed with HTTP ${res.status}`,
      details: null,
    };
  }
  try {
    const data = JSON.parse(text) as { error?: { message?: string } };
    return {
      message:
        data.error?.message ||
        `Google Drive API request failed with HTTP ${res.status}`,
      details: data,
    };
  } catch {
    return { message: text.slice(0, 300), details: { raw: text } };
  }
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  shared?: boolean;
  ownedByMe?: boolean;
  owners?: Array<{ displayName?: string }>;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
}

async function driveFilesPage(
  accessToken: string,
  params: URLSearchParams
): Promise<{ files: RawDriveFile[]; nextPageToken?: string }> {
  const res = await fetch(`${GOOGLE_DRIVE_BASE_URL}/files?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const { message, details } = await parseErrorResponse(res);
    throw new GoogleDriveApiError(message, res.status, details);
  }

  const data = (await res.json()) as {
    files?: RawDriveFile[];
    nextPageToken?: string;
  };
  return {
    files: Array.isArray(data.files) ? data.files : [],
    nextPageToken: data.nextPageToken,
  };
}

const driveFilesQuery = async (accessToken: string, params: URLSearchParams) =>
  (await driveFilesPage(accessToken, params)).files;

/**
 * Lists folders across My Drive, Shared with me, Shared Drives, and folder shortcuts.
 */
export async function listDriveFolders(
  accessToken: string,
  searchQuery?: string
): Promise<DriveFolderItem[]> {
  const trimmed = (searchQuery || '').trim();
  const qParts = [
    'trashed = false',
    `(mimeType = '${GOOGLE_FOLDER_MIME}' or mimeType = '${GOOGLE_SHORTCUT_MIME}')`,
  ];
  if (trimmed) {
    qParts.push(`name contains '${escapeDriveQueryValue(trimmed)}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields:
      'files(id,name,mimeType,shared,ownedByMe,owners(displayName),modifiedTime,shortcutDetails(targetId,targetMimeType))',
    orderBy: 'modifiedTime desc',
    pageSize: '60',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const rawFiles = await driveFilesQuery(accessToken, params);
  const seenIds = new Set<string>();
  const folders: DriveFolderItem[] = [];

  for (const f of rawFiles) {
    const isFolder = f.mimeType === GOOGLE_FOLDER_MIME;
    const isFolderShortcut =
      f.mimeType === GOOGLE_SHORTCUT_MIME &&
      f.shortcutDetails?.targetMimeType === GOOGLE_FOLDER_MIME &&
      Boolean(f.shortcutDetails?.targetId);

    if (!isFolder && !isFolderShortcut) continue;

    const resolvedId = isFolderShortcut ? f.shortcutDetails!.targetId! : f.id;
    if (seenIds.has(resolvedId)) continue;
    seenIds.add(resolvedId);

    const isShared = Boolean(f.shared || f.ownedByMe === false);
    const ownerName =
      f.ownedByMe === false ? f.owners?.[0]?.displayName : undefined;

    folders.push({
      id: resolvedId,
      name: f.name,
      shared: isShared,
      ...(ownerName ? { ownerName } : {}),
      modifiedTime: f.modifiedTime,
    });
  }

  return folders;
}

async function listImmediateSubfolderIds(
  accessToken: string,
  folderId: string
): Promise<string[]> {
  const safeId = escapeDriveQueryValue(folderId);
  const params = new URLSearchParams({
    q: `'${safeId}' in parents and trashed = false and (mimeType = '${GOOGLE_FOLDER_MIME}' or mimeType = '${GOOGLE_SHORTCUT_MIME}')`,
    fields: 'files(id,mimeType,shortcutDetails(targetId,targetMimeType))',
    pageSize: '20',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const raw = await driveFilesQuery(accessToken, params);
  const subIds: string[] = [];
  for (const f of raw) {
    if (f.mimeType === GOOGLE_FOLDER_MIME) {
      subIds.push(f.id);
    } else if (
      f.mimeType === GOOGLE_SHORTCUT_MIME &&
      f.shortcutDetails?.targetMimeType === GOOGLE_FOLDER_MIME &&
      f.shortcutDetails?.targetId
    ) {
      subIds.push(f.shortcutDetails.targetId);
    }
  }
  return subIds.slice(0, 15);
}

export interface ListDriveRecipeOptions {
  searchQuery?: string;
  folderId?: string;
  includeSubfolders?: boolean;
  pageSize?: number;
  /** More than the first page of files, up to this many pages */
  maxPages?: number;
}

export async function listDriveRecipeFiles(
  accessToken: string,
  options: ListDriveRecipeOptions | string = {}
): Promise<DriveFileItem[]> {
  const opts: ListDriveRecipeOptions =
    typeof options === 'string' ? { searchQuery: options } : options;

  const trimmed = (opts.searchQuery || '').trim();
  const folderId = (opts.folderId || '').trim();
  const includeSubfolders = opts.includeSubfolders ?? Boolean(folderId);
  const pageSize = Math.min(100, Math.max(10, opts.pageSize ?? (folderId ? 80 : 30)));

  const parentIds: string[] = [];
  if (folderId) {
    parentIds.push(folderId);
    if (includeSubfolders) {
      try {
        const subIds = await listImmediateSubfolderIds(accessToken, folderId);
        for (const subId of subIds) {
          if (!parentIds.includes(subId)) {
            parentIds.push(subId);
          }
        }
      } catch {
        // Proceed with the top-level folder if subfolder listing fails
      }
    }
  }

  const mimeClause = `(${[...RECIPE_MIMES, GOOGLE_SHORTCUT_MIME]
    .map((mime) => `mimeType = '${mime}'`)
    .join(' or ')})`;
  const qParts = ['trashed = false', mimeClause];

  if (parentIds.length > 0) {
    const parentExpr = parentIds
      .map((id) => `'${escapeDriveQueryValue(id)}' in parents`)
      .join(' or ');
    qParts.push(`(${parentExpr})`);
  }

  if (trimmed) {
    qParts.push(`name contains '${escapeDriveQueryValue(trimmed)}'`);
  }

  const params = new URLSearchParams({
    q: qParts.join(' and '),
    fields:
      'nextPageToken,files(id,name,mimeType,modifiedTime,size,shortcutDetails(targetId,targetMimeType))',
    orderBy: 'modifiedTime desc',
    pageSize: String(pageSize),
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const rawFiles: RawDriveFile[] = [];
  for (let page = 0; page < (opts.maxPages ?? 1); page++) {
    const { files, nextPageToken } = await driveFilesPage(accessToken, params);
    rawFiles.push(...files);
    if (!nextPageToken) break;
    params.set('pageToken', nextPageToken);
  }
  const seenIds = new Set<string>();
  const results: DriveFileItem[] = [];

  for (const f of rawFiles) {
    let resolvedId = f.id;
    let resolvedMime = f.mimeType;

    if (f.mimeType === GOOGLE_SHORTCUT_MIME) {
      const targetId = f.shortcutDetails?.targetId;
      const targetMime = f.shortcutDetails?.targetMimeType;
      if (!targetId || !targetMime || !isRecipeMime(targetMime)) continue;
      resolvedId = targetId;
      resolvedMime = targetMime;
    } else if (!isRecipeMime(f.mimeType)) {
      continue;
    }

    if (seenIds.has(resolvedId)) continue;
    seenIds.add(resolvedId);

    results.push({
      id: resolvedId,
      name: f.name,
      mimeType: resolvedMime,
      modifiedTime: f.modifiedTime,
      size: f.size,
    });
  }

  return results;
}

export type DriveFileGeminiPayload =
  | { kind: 'text'; name: string; text: string }
  | { kind: 'inlineData'; name: string; mimeType: string; data: string };

export async function fetchDriveFileForGemini(
  accessToken: string,
  file: { id: string; name: string; mimeType: string }
): Promise<DriveFileGeminiPayload> {
  const encodedId = encodeURIComponent(file.id);

  if (file.mimeType === GOOGLE_DOC_MIME) {
    const url = `${GOOGLE_DRIVE_BASE_URL}/files/${encodedId}/export?mimeType=text%2Fplain`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });

    if (!res.ok) {
      const { message, details } = await parseErrorResponse(res);
      throw new GoogleDriveApiError(message, res.status, details);
    }

    const text = (await res.text()).slice(0, MAX_DOC_CHARS).trim();
    if (!text) {
      throw new GoogleDriveApiError(
        `Google Doc "${file.name}" appears to be empty.`,
        400
      );
    }

    return { kind: 'text', name: file.name, text };
  }

  if (
    file.mimeType === PDF_MIME ||
    file.mimeType === DOCX_MIME ||
    IMAGE_MIMES.includes(file.mimeType)
  ) {
    const url = `${GOOGLE_DRIVE_BASE_URL}/files/${encodedId}?alt=media&supportsAllDrives=true`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });

    if (!res.ok) {
      const { message, details } = await parseErrorResponse(res);
      throw new GoogleDriveApiError(message, res.status, details);
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      throw new GoogleDriveApiError(`"${file.name}" is empty.`, 400);
    }
    if (arrayBuffer.byteLength > MAX_PDF_BYTES) {
      throw new GoogleDriveApiError(
        `"${file.name}" is over the 15 MB limit.`,
        413
      );
    }

    // Word files are read here, since Gemini can't read them itself
    if (file.mimeType === DOCX_MIME) {
      const text = readDocxText(new Uint8Array(arrayBuffer))
        .slice(0, MAX_DOC_CHARS)
        .trim();
      if (!text) {
        throw new GoogleDriveApiError(
          `Word file "${file.name}" has no text KetoLog can read.`,
          400
        );
      }
      return { kind: 'text', name: file.name, text };
    }

    const data = Buffer.from(arrayBuffer).toString('base64');
    return { kind: 'inlineData', name: file.name, mimeType: file.mimeType, data };
  }

  throw new GoogleDriveApiError(
    `Unsupported Drive file type (${file.mimeType}). Use a Google Doc, PDF, Word file or photo.`,
    400
  );
}
