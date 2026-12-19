import type { MealType } from './types';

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
  /** What to look for in the food data, kept until it is found */
  searchTerm?: string;
}

export interface RecipeStep {
  title: string;
  text: string;
}

/** An ingredient as one step uses it */
export interface StepUse {
  ingredientId: string;
  /** Only when the step uses part of it, such as "half the butter" */
  amount?: string;
}

/** Which ingredients each step uses, for showing one step at a time */
export interface StepLinks {
  /** The steps and ingredients they were worked out for */
  key: string;
  /** One list per step, in order */
  uses: StepUse[][];
}

/** A file in the owner's Drive that a recipe was brought in from */
export interface OriginalFile {
  id: string;
  name: string;
  mimeType: string;
  /** When it was last changed in Drive as of being read, to notice later edits */
  modifiedTime?: string;
}

export interface Recipe {
  id: string;
  title: string;
  portionsMade: number;
  /** Start to finish, from the recipe or AI's estimate */
  totalMinutes?: number;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  stepLinks?: StepLinks;
  /** Local YYYY-MM-DD it was last made, or saved if never made */
  cookedOn: string;
  /** The Google Doc KetoLog saved it as */
  driveFileId?: string;
  /** When KetoLog last wrote that Doc, to notice edits made by hand */
  docModifiedTime?: string;
  /** How many batches were logged */
  made?: number;
  /** In the food favorites, as 1 serving */
  starred?: boolean;
  /** The recipe this one was made from */
  variationOf?: string;
  /** Brought in from this file, which KetoLog never changes */
  original?: OriginalFile;
  /** Changed in KetoLog since it was brought in */
  edited?: boolean;
  /** Kept so that another device's copy can't bring it back */
  deleted?: boolean;
  /** When it last changed, so two devices' copies can be merged */
  updatedAt?: number;
}

/** What is left of one cooking of a recipe */
export interface Batch {
  id: string;
  recipeId: string;
  /** Any amount: 2.5 is two and a half servings */
  servingsLeft: number;
  /** Local YYYY-MM-DD */
  madeOn: string;
  /** "Still have this?" was answered */
  stillHaveAsked?: boolean;
  /** Eaten up or tossed */
  deleted?: boolean;
  updatedAt?: number;
}

/** Food scheduled for a day and meal. Nothing is logged until it is eaten. */
export interface Plan {
  id: string;
  recipeId: string;
  /** The leftovers it comes from, or null if it isn't made yet */
  batchId: string | null;
  servings: number;
  /** Local YYYY-MM-DD */
  day: string;
  meal: MealType;
  /** Eaten, not eaten, or taken off the schedule */
  deleted?: boolean;
  updatedAt?: number;
}

export interface RecipeBook {
  version: 2;
  updatedAt: number;
  recipes: Recipe[];
  batches: Batch[];
  plans: Plan[];
  /** Foods the owner chose or confirmed, by lowercased ingredient name */
  foodMatches: Record<string, FoodMatch>;
}
