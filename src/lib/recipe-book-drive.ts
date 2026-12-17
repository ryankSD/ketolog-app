import { readManagedJson, writeManagedJson } from './google-sheets';
import { mergeBooks, sanitizeRecipeBook } from './recipe-book';
import type { RecipeBook } from './recipe-types';

const FILE_NAME = 'ketolog-recipes.json';

/** Null when nothing has been saved yet. */
export async function readRecipeBookFromDrive(
  accessToken: string
): Promise<RecipeBook | null> {
  const raw = await readManagedJson(accessToken, 'recipe_book');
  return raw === null ? null : sanitizeRecipeBook(raw);
}

/** Merges a device's copy into the one in Drive and returns the result. */
export async function saveRecipeBookToDrive(
  accessToken: string,
  book: RecipeBook
): Promise<RecipeBook> {
  const merged = mergeBooks(book, await readRecipeBookFromDrive(accessToken));
  await writeManagedJson(accessToken, 'recipe_book', FILE_NAME, merged);
  return merged;
}
