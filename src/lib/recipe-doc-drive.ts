import { GOOGLE_DRIVE_BASE_URL } from './google-drive';
import {
  ensureRecipesFolder,
  GOOGLE_DRIVE_UPLOAD_URL,
  parseApiError,
} from './google-sheets';
import { buildRecipeHtml } from './recipe-doc';
import { describeRecipe } from './recipe-text';
import type { Recipe } from './recipe-types';

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

/** Finds the recipe's Doc even if an earlier save never got its answer back. */
async function findRecipeDoc(
  accessToken: string,
  recipeId: string
): Promise<string | null> {
  const value = recipeId.replace(/[\\']/g, '\\$&');
  const params = new URLSearchParams({
    q: `trashed = false and appProperties has { key='ketologRecipeId' and value='${value}' }`,
    fields: 'files(id)',
    pageSize: '1',
  });
  const res = await fetch(`${GOOGLE_DRIVE_BASE_URL}/files?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (!res.ok) throw await parseApiError(res, 'Find recipe');
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

/** When the Doc last changed, or null if it is gone. */
async function getDocModifiedTime(
  accessToken: string,
  fileId: string
): Promise<string | null> {
  const res = await fetch(
    `${GOOGLE_DRIVE_BASE_URL}/files/${encodeURIComponent(fileId)}?fields=modifiedTime,trashed`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw await parseApiError(res, 'Check recipe');
  const data = (await res.json()) as { modifiedTime?: string; trashed?: boolean };
  return data.trashed ? null : (data.modifiedTime ?? null);
}

export interface SavedDoc {
  driveFileId: string;
  modifiedTime: string;
  /** The Doc had been edited by hand, so a new one was made beside it */
  madeNew: boolean;
}

/**
 * Creates or updates the recipe's Google Doc. A Doc changed in Google Docs
 * since KetoLog last wrote it (`expectedModifiedTime`) is left alone, and a
 * new Doc is made instead.
 */
export async function saveRecipeDoc(
  accessToken: string,
  recipe: Recipe,
  folderId: string | null,
  expectedModifiedTime: string | null
): Promise<SavedDoc> {
  let existingId: string | null = null;
  let madeNew = false;
  if (recipe.driveFileId) {
    const modified = await getDocModifiedTime(accessToken, recipe.driveFileId);
    if (modified !== null) {
      madeNew =
        expectedModifiedTime !== null && modified !== expectedModifiedTime;
      if (!madeNew) existingId = recipe.driveFileId;
    }
  } else {
    // An earlier save may have made it without getting the answer back
    existingId = await findRecipeDoc(accessToken, recipe.id);
  }

  const metadata = existingId
    ? { name: recipe.title }
    : {
        name: recipe.title,
        mimeType: GOOGLE_DOC_MIME,
        parents: [folderId ?? (await ensureRecipesFolder(accessToken)).id],
        appProperties: { ketologRecipeId: recipe.id },
      };

  const boundary = `ketolog_doc_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n${buildRecipeHtml(describeRecipe(recipe))}\r\n` +
    `--${boundary}--`;
  const path = existingId ? `/files/${encodeURIComponent(existingId)}` : '/files';
  const res = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_URL}${path}?uploadType=multipart&fields=id,modifiedTime`,
    {
      method: existingId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
      cache: 'no-store',
    }
  );
  if (!res.ok) throw await parseApiError(res, 'Save recipe');
  const saved = (await res.json()) as { id: string; modifiedTime?: string };
  return {
    driveFileId: saved.id,
    modifiedTime: saved.modifiedTime ?? '',
    madeNew,
  };
}
