/** Followed in every recipe the chat writes, and never shared. */
export const DEFAULT_FOOD_PREFERENCES = [
  'No spinach',
  'Mexican crema, not sour cream',
];

const MAX = 30;
const MAX_LENGTH = 120;

/** The saved list, or undefined if there isn't one to read. */
export function readFoodPreferences(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .flatMap((p) => (typeof p === 'string' && p.trim() ? [p.trim().slice(0, MAX_LENGTH)] : []))
    .slice(0, MAX);
}
