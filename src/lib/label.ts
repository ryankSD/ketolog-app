import type { FoodMatch, Nutrition } from './recipe-types';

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

/** The numbers printed on a label, for one serving. */
export interface LabelValues {
  productName: string;
  brand: string;
  servingGrams: number;
  perServing: Nutrition;
}

/** Null unless every number is there and they could be a real label. */
export function readLabelValues(raw: unknown): LabelValues | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const data = raw as Record<string, unknown>;
  const productName = toText(data.productName);
  const servingGrams = toAmount(data.servingGrams);
  const calories = toAmount(data.calories);
  const fatGrams = toAmount(data.fatGrams);
  const proteinGrams = toAmount(data.proteinGrams);
  const totalCarbsGrams = toAmount(data.totalCarbsGrams);
  const fiberGrams = toAmount(data.fiberGrams);
  if (
    data.found !== true ||
    !productName ||
    !servingGrams ||
    calories === null ||
    fatGrams === null ||
    proteinGrams === null ||
    totalCarbsGrams === null ||
    fiberGrams === null ||
    // Labels are rounded, so allow a little over
    fatGrams + proteinGrams + totalCarbsGrams > servingGrams + 2
  ) {
    return null;
  }
  return {
    productName,
    brand: toText(data.brand),
    servingGrams,
    perServing: {
      calories,
      fatGrams,
      proteinGrams,
      totalCarbsGrams,
      fiberGrams,
      sugarAlcoholsGrams: toAmount(data.sugarAlcoholsGrams) ?? 0,
    },
  };
}

export function labelToFood(
  { productName, brand, servingGrams, perServing }: LabelValues,
  sourceUrl?: string
): FoodMatch {
  const per100 = (value: number) => (value / servingGrams) * 100;
  const name = brand ? `${productName} (${brand})` : productName;
  return {
    source: 'label',
    sourceId: sourceUrl ?? name,
    name,
    per100g: {
      calories: per100(perServing.calories),
      fatGrams: per100(perServing.fatGrams),
      proteinGrams: per100(perServing.proteinGrams),
      totalCarbsGrams: per100(perServing.totalCarbsGrams),
      fiberGrams: per100(perServing.fiberGrams),
      sugarAlcoholsGrams: per100(perServing.sugarAlcoholsGrams),
    },
    ...(brand ? { brand } : {}),
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

/**
 * Reads a label AI copied from a web page. Null unless a search really found
 * pages, so the numbers aren't a guess.
 */
export function readLabel(raw: unknown, pages: SearchPage[]): FoodMatch | null {
  const label = readLabelValues(raw);
  if (!label || pages.length === 0) return null;
  const claimed = toText((raw as Record<string, unknown>).sourceUrl);
  return labelToFood(label, pickSource(claimed, pages));
}
