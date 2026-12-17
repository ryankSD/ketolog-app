import type { FoodMatch, Nutrition } from './recipe-types';

const toAmount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null;
const toText = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

function getSite(link: string): string | null {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** The opened page on the site AI named. AI's own link may not exist. */
function pickSource(claimed: string, pages: string[]): string {
  const site = getSite(claimed);
  return pages.find((page) => site && getSite(page) === site) ?? pages[0];
}

/** Gemini's record of the pages it opened, without those that failed. */
export function getOpenedPages(
  records:
    | Array<{ retrievedUrl?: string; urlRetrievalStatus?: string }>
    | undefined
): string[] {
  return (records ?? []).flatMap(({ retrievedUrl, urlRetrievalStatus }) =>
    retrievedUrl && urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS'
      ? [retrievedUrl]
      : []
  );
}

/** What AI calls a photographed label that doesn't name the product. */
export const UNNAMED_LABEL = 'Label';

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
 * Reads a label AI copied from a web page. Null unless it really opened a
 * page: without one, AI gives believable numbers that are wrong.
 */
export function readLabel(raw: unknown, pages: string[]): FoodMatch | null {
  const label = readLabelValues(raw);
  if (!label || pages.length === 0) return null;
  const claimed = toText((raw as Record<string, unknown>).sourceUrl);
  return labelToFood(label, pickSource(claimed, pages));
}
