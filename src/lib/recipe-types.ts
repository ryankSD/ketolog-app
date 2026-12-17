export interface Nutrition {
  calories: number;
  fatGrams: number;
  proteinGrams: number;
  totalCarbsGrams: number;
  fiberGrams: number;
  sugarAlcoholsGrams: number;
}

export interface FoodMatch {
  source: 'usda' | 'label';
  sourceId: string;
  name: string;
  per100g: Nutrition;
  /** Set when the numbers are from a packaged product */
  brand?: string;
  /** The page a label was read from */
  sourceUrl?: string;
}

export interface Ingredient {
  id: string;
  /** The food alone, such as "onion" */
  name: string;
  /** Heading it is listed under, such as "Sauce" */
  section: string;
  /** As a recipe would say it, such as "1 medium onion, diced" */
  line: string;
  /** Null when the weight isn't known */
  grams: number | null;
  /** Null when no nutrition data has been found */
  food: FoodMatch | null;
}

export interface RecipeStep {
  title: string;
  text: string;
}

export interface Recipe {
  id: string;
  title: string;
  portionsMade: number;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  /** Local YYYY-MM-DD */
  cookedOn: string;
  driveFileId?: string;
  /** When it last changed, so two devices' copies can be merged */
  updatedAt?: number;
}

export interface Portion {
  id: string;
  recipeId: string;
  /** In portions: 0.5 is half of one */
  amount: number;
  /** Local YYYY-MM-DD, or null for no plan */
  plannedDate: string | null;
  status: 'left' | 'eaten' | 'tossed';
  /** The Google Health entry made when it was eaten */
  logEntryName?: string;
  /** Local day "Not yet" was last tapped */
  snoozedOn?: string;
  stillHaveAsked?: boolean;
  /** When it last changed, so two devices' copies can be merged */
  updatedAt?: number;
}

export interface RecipeBook {
  version: 1;
  updatedAt: number;
  recipes: Recipe[];
  portions: Portion[];
  /** Foods the owner chose or confirmed, by lowercased ingredient name */
  foodMatches: Record<string, FoodMatch>;
}
