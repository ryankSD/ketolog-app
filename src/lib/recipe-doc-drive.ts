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

/** Creates or updates the recipe's Google Doc and returns its id. */
export async function saveRecipeDoc(
  accessToken: string,
  recipe: Recipe,
  folderId: string | null
): Promise<string> {
  const existingId = await findRecipeDoc(accessToken, recipe.id);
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
    `${GOOGLE_DRIVE_UPLOAD_URL}${path}?uploadType=multipart&fields=id`,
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
  return ((await res.json()) as { id: string }).id;
}
