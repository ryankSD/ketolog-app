const GRAMS_PER_OUNCE = 28.3495;
/** Lighter than this, a weight says nothing useful */
const MIN_OUNCES = 0.1;

/** A weight or measuring spoon, so adding the weight would be noise. */
const HAS_MEASURE =
  /(?<![a-z])(oz|ounces?|lbs?|pounds?|g|grams?|kg|tbsp|tablespoons?|tsp|teaspoons?|cups?|cloves?|pinch|dash|ml)(?![a-z])/i;

export function gramsToOunces(grams: number): number {
  return Math.round((grams / GRAMS_PER_OUNCE) * 10) / 10;
}

export function ouncesToGrams(ounces: number): number {
  return ounces * GRAMS_PER_OUNCE;
}

export function formatWeight(grams: number): string {
  return `${gramsToOunces(grams)} oz`;
}

/** "1 medium onion, diced (4 oz)" */
export function formatIngredient(line: string, grams: number | null): string {
  if (
    grams === null ||
    gramsToOunces(grams) < MIN_OUNCES ||
    HAS_MEASURE.test(line)
  ) {
    return line;
  }
  return `${line} (${formatWeight(grams)})`;
}

/** Ounces of weight, not fluid ounces */
const HAS_OUNCES = /(?<!fl\.?\s*|fluid\s+)(?<![a-z])(oz|ounces?)(?![a-z])/i;

/**
 * "1 tbsp butter (0.5 oz)", for weighing. Unlike formatIngredient, spoons,
 * cups and pounds get their weight in ounces too.
 */
export function formatForScale(line: string, grams: number | null): string {
  if (
    grams === null ||
    gramsToOunces(grams) < MIN_OUNCES ||
    HAS_OUNCES.test(line)
  ) {
    return line;
  }
  return `${line} (${formatWeight(grams)})`;
}

/** A weight such as "9 oz", but not "1½ oz", which can't be read as a number */
const OUNCES = /(?<![\d.½¼¾⅓⅔])(\d+(?:\.\d+)?)(?=\s*(?:oz|ounces?)(?![a-z]))/i;

/** The weight a line gives in ounces, or null if it gives none. */
export function readOunces(line: string): number | null {
  const match = OUNCES.exec(line);
  return match ? Number(match[1]) : null;
}

export function replaceOunces(line: string, ounces: number): string {
  return line.replace(OUNCES, String(ounces));
}

/** Keeps the order in which sections and items first appear. */
export function groupBySection<T extends { section: string }>(
  items: T[]
): Array<{ section: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    groups.set(item.section, [...(groups.get(item.section) ?? []), item]);
  }
  return [...groups].map(([section, grouped]) => ({ section, items: grouped }));
}
