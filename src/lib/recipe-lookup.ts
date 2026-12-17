const RECIPE_CUE_REGEX =
  /\b(recipe|my|our|homemade|home-made|batch|from drive|google doc|drive)\b/i;

export function hasRecipeCue(input: string): boolean {
  return RECIPE_CUE_REGEX.test(input);
}

/**
 * Whether to look for a saved recipe the message might mean. The search sees
 * only the typed words and file names, so with a photo it would guess blind:
 * "this recipe" means the photo, not something in Drive.
 */
export function shouldSearchDrive(request: {
  input: string;
  photoCount: number;
  attachedFileCount: number;
  hasRecipesFolder: boolean;
}): boolean {
  if (!request.input) return false;
  if (request.photoCount > 0 || request.attachedFileCount > 0) return false;
  return request.hasRecipesFolder || hasRecipeCue(request.input);
}
