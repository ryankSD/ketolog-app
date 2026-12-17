import { NextRequest, NextResponse } from 'next/server';
import { withDriveSession } from '@/lib/drive-route-helper';
import { readRecipe } from '@/lib/recipe-book';
import { saveRecipeDoc } from '@/lib/recipe-doc-drive';

/**
 * Saves a recipe as a Google Doc, in the chosen folder if there is one. A Doc
 * edited by hand since KetoLog wrote it is kept, and a new one is made.
 */
export async function POST(request: NextRequest) {
  let body: {
    recipe?: unknown;
    folderId?: unknown;
    expectedModifiedTime?: unknown;
  } | null;
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const recipe = readRecipe(body?.recipe);
  if (!recipe) {
    return NextResponse.json(
      { error: 'That recipe couldn’t be read.' },
      { status: 400 }
    );
  }
  const folderId =
    typeof body?.folderId === 'string' && body.folderId ? body.folderId : null;
  const expected =
    typeof body?.expectedModifiedTime === 'string' && body.expectedModifiedTime
      ? body.expectedModifiedTime
      : null;
  return withDriveSession((accessToken) =>
    saveRecipeDoc(accessToken, recipe, folderId, expected)
  );
}
