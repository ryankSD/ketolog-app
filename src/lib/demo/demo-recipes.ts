import { rankFoods } from '../food-search';
import type { DraftIngredient, RecipeDraft } from '../recipe-draft';
import type { FoodMatch, Recipe, RecipeBook } from '../recipe-types';

/** Invented values, not USDA's. */
function food(
  name: string,
  calories: number,
  fatGrams: number,
  proteinGrams: number,
  totalCarbsGrams: number,
  fiberGrams: number
): FoodMatch {
  return {
    source: 'usda',
    sourceId: `sample-${name}`,
    name,
    per100g: {
      calories,
      fatGrams,
      proteinGrams,
      totalCarbsGrams,
      fiberGrams,
      sugarAlcoholsGrams: 0,
    },
  };
}

export const DEMO_FOODS: FoodMatch[] = [
  food('Chicken, thigh, raw', 120, 4, 20, 0, 0),
  food('Cabbage, raw', 25, 0, 1, 6, 2),
  food('Cabbage, napa, raw', 15, 0, 1, 3, 1),
  food('Mushrooms, white, raw', 22, 0, 3, 3, 1),
  food('Cream, heavy', 340, 36, 3, 3, 0),
  food('Butter', 717, 81, 1, 0, 0),
  food('Garlic, raw', 145, 0, 6, 30, 2),
];

/** One batch that made two portions, with half of one eaten. */
export function makeDemoRecipeBook(
  dateKeyDaysAgo: (days: number) => string
): RecipeBook {
  const [chicken, cabbage, , mushrooms, cream, butter] = DEMO_FOODS;
  return {
    version: 1,
    updatedAt: 1,
    recipes: [
      {
        id: 'demo-recipe',
        title: 'Creamy chicken and cabbage',
        portionsMade: 2,
        cookedOn: dateKeyDaysAgo(1),
        updatedAt: 1,
        ingredients: [
          { id: 'i1', name: 'Chicken thighs', section: 'Main', amountText: '12 oz', grams: 340, food: chicken },
          { id: 'i2', name: 'Green cabbage', section: 'Main', amountText: '8 oz', grams: 227, food: cabbage },
          { id: 'i3', name: 'White mushrooms', section: 'Main', amountText: '4 oz', grams: 113, food: mushrooms },
          { id: 'i4', name: 'Heavy cream', section: 'Sauce', amountText: '¼ cup', grams: 60, food: cream },
          { id: 'i5', name: 'Butter', section: 'Sauce', amountText: '1 tbsp', grams: 14, food: butter },
        ],
        steps: [
          { title: 'Brown the chicken', text: 'Cook in the butter over medium-high heat, about 6 minutes a side. Set aside.' },
          { title: 'Cook the vegetables', text: 'Add the cabbage and mushrooms. Cook until soft, about 8 minutes.' },
          { title: 'Finish', text: 'Stir in the cream, return the chicken and simmer for 3 minutes.' },
        ],
      },
    ],
    portions: [
      { id: 'demo-p1', recipeId: 'demo-recipe', amount: 0.5, plannedDate: null, status: 'eaten', updatedAt: 1 },
      { id: 'demo-p2', recipeId: 'demo-recipe', amount: 0.5, plannedDate: null, status: 'left', updatedAt: 1 },
      { id: 'demo-p3', recipeId: 'demo-recipe', amount: 1, plannedDate: dateKeyDaysAgo(0), status: 'left', updatedAt: 1 },
    ],
    foodMatches: {},
  };
}

export function searchDemoFoods(query: string): FoodMatch[] {
  return rankFoods(query, DEMO_FOODS).slice(0, 8);
}

/** The noodles have no match and no weight, to show how "no data" looks. */
const DRAFT_INGREDIENTS: DraftIngredient[] = [
  { id: '', name: 'Chicken thighs', section: 'Main', amountText: '12 oz', grams: 340, searchTerm: 'chicken, thigh, raw' },
  { id: '', name: 'Green cabbage', section: 'Main', amountText: '8 oz', grams: 227, searchTerm: 'cabbage, raw' },
  { id: '', name: 'Shirataki noodles', section: 'Main', amountText: '1 packet', grams: null, searchTerm: 'shirataki noodles' },
  { id: '', name: 'Heavy cream', section: 'Sauce', amountText: '¼ cup', grams: 60, searchTerm: 'cream, heavy' },
  { id: '', name: 'Butter', section: 'Sauce', amountText: '1 tbsp', grams: 14, searchTerm: 'butter' },
];

const ADDED: DraftIngredient = {
  id: '', name: 'White mushrooms', section: 'Main', amountText: '4 oz', grams: 113, searchTerm: 'mushrooms, white, raw',
};

/** Writes the sample recipe, then adds mushrooms whatever is asked next. */
export function makeDemoDraft(current: Recipe | null): RecipeDraft {
  const ingredients = current
    ? [
        ...current.ingredients.map(({ food: _food, ...i }) => ({
          ...i,
          searchTerm: i.name,
        })),
        ...(current.ingredients.some((i) => i.name === ADDED.name) ? [] : [ADDED]),
      ]
    : DRAFT_INGREDIENTS;
  return {
    title: 'Creamy chicken and cabbage noodles',
    portionsMade: current?.portionsMade ?? 2,
    ingredients,
    steps: [
      { title: 'Brown the chicken', text: 'Cook in the butter over medium-high heat, about 6 minutes a side. Set aside.' },
      { title: 'Cook the vegetables', text: 'Add the cabbage and any mushrooms. Cook until soft, about 8 minutes.' },
      { title: 'Finish', text: 'Stir in the cream and rinsed noodles, return the chicken and simmer for 3 minutes.' },
    ],
    reply: current
      ? 'Sample reply: added 4 oz of white mushrooms.'
      : 'Sample reply: a one-pan dinner from what you have.',
  };
}
