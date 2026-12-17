import type { FoodMatch } from './recipe-types';

/** A page Google returned for the search. */
export interface SearchPage {
  uri: string;
  /** Usually the site, such as "miraclenoodle.com" */
  title: string;
}

const toAmount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;
const toText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/** The link AI gave, if Google really returned that site; otherwise one it did. */
function pickSource(claimed: string, pages: SearchPage[]): string {
  try {
    const { protocol, hostname } = new URL(claimed);
    const site = hostname.replace(/^www\./, '');
    if (
      protocol === 'https:' &&
      pages.some(({ title }) => title.toLowerCase().includes(site))
    ) {
      return claimed;
    }
  } catch {
    // Not a link
  }
  return pages[0].uri;
}

/**
 * Reads a nutrition label AI copied from a web page. Null unless a search
 * really found pages and every number is there, so nothing is a guess.
 */
export function readLabel(raw: unknown, pages: SearchPage[]): FoodMatch | null {
  if (typeof raw !== 'object' || raw === null || pages.length === 0) return null;
  const data = raw as Record<string, unknown>;
  const productName = toText(data.productName);
  if (data.found !== true || !productName) return null;

  const serving = toAmount(data.servingGrams);
  const calories = toAmount(data.calories);
  const fatGrams = toAmount(data.fatGrams);
  const proteinGrams = toAmount(data.proteinGrams);
  const totalCarbsGrams = toAmount(data.totalCarbsGrams);
  const fiberGrams = toAmount(data.fiberGrams);
  if (
    !serving ||
    calories === null ||
    fatGrams === null ||
    proteinGrams === null ||
    totalCarbsGrams === null ||
    fiberGrams === null ||
    // Labels are rounded, so allow a little over
    fatGrams + proteinGrams + totalCarbsGrams > serving + 2
  ) {
    return null;
  }

  const per100 = (value: number) => (value / serving) * 100;
  const brand = toText(data.brand);
  const sourceUrl = pickSource(toText(data.sourceUrl), pages);
  return {
    source: 'label',
    sourceId: sourceUrl,
    name: brand ? `${productName} (${brand})` : productName,
    per100g: {
      calories: per100(calories),
      fatGrams: per100(fatGrams),
      proteinGrams: per100(proteinGrams),
      totalCarbsGrams: per100(totalCarbsGrams),
      fiberGrams: per100(fiberGrams),
      sugarAlcoholsGrams: per100(toAmount(data.sugarAlcoholsGrams) ?? 0),
    },
    ...(brand ? { brand } : {}),
    sourceUrl,
  };
}
