import { normalizeFoodQuery, rankFoods, toFoodMatch } from './food-search';
import type { FoodMatch } from './recipe-types';

const SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
/** Lab-measured foods, then packaged ones, whose labels are rounded */
const GENERIC = ['Foundation', 'SR Legacy'];
const PACKAGED = ['Branded'];
const GENERIC_LIMIT = 5;
const TOTAL_LIMIT = 8;

export class UsdaError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'UsdaError';
    this.status = status;
  }
}

async function search(
  apiKey: string,
  query: string,
  dataType: string[]
): Promise<FoodMatch[]> {
  const res = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Api-Key': apiKey },
    body: JSON.stringify({
      query: normalizeFoodQuery(query),
      dataType,
      pageSize: 25,
    }),
    cache: 'no-store',
  });
  if (res.status === 429) {
    throw new UsdaError(
      'The USDA food database has had too many searches. Try again in an hour.',
      429
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new UsdaError('USDA did not accept USDA_API_KEY.', 502);
  }
  if (!res.ok) {
    throw new UsdaError('The USDA food database is not responding.', 502);
  }
  const data = (await res.json()) as { foods?: unknown[] };
  const foods = (data.foods ?? []).flatMap((raw) => toFoodMatch(raw) ?? []);
  return rankFoods(query, foods);
}

/** At most 8 foods, best first, with lab-measured ones ahead of packaged. */
export async function searchFoods(
  apiKey: string,
  query: string
): Promise<FoodMatch[]> {
  const [generic, packaged] = await Promise.all([
    search(apiKey, query, GENERIC),
    // Extra choices only, so the main results don't depend on them
    search(apiKey, query, PACKAGED).catch(() => []),
  ]);
  return [...generic.slice(0, GENERIC_LIMIT), ...packaged].slice(0, TOTAL_LIMIT);
}
