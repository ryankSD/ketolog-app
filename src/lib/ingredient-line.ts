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
