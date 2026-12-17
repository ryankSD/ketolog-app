import { rankFoods } from '../food-search';
import type { LabelValues } from '../label';
import type { ChatReply, DraftIngredient } from '../recipe-draft';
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
  food('Onions, raw', 40, 0, 1, 9, 1),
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
          { id: 'i1', name: 'chicken thighs', section: '', line: '4 chicken thighs', grams: 340, food: chicken },
          { id: 'i2', name: 'green cabbage', section: '', line: '¼ small green cabbage, sliced', grams: 227, food: cabbage },
          { id: 'i3', name: 'white mushrooms', section: '', line: '6 white mushrooms, sliced', grams: 113, food: mushrooms },
          { id: 'i4', name: 'heavy cream', section: '', line: '¼ cup heavy cream', grams: 60, food: cream },
          { id: 'i5', name: 'butter', section: '', line: '1 tbsp butter', grams: 14, food: butter },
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

/** What a photo of any label is read as. Invented. */
export const DEMO_LABEL: LabelValues = {
  productName: 'House spice blend',
  brand: 'Sample Brand',
  servingGrams: 10,
  perServing: {
    calories: 30,
    fatGrams: 1,
    proteinGrams: 1,
    totalCarbsGrams: 5,
    fiberGrams: 2,
    sugarAlcoholsGrams: 0,
  },
};

export function findDemoLabel(name: string): FoodMatch | null {
  if (!name.includes('noodle')) return null;
  return {
    ...food('Shirataki noodles (Sample Brand)', 10, 0, 0, 4, 3),
    source: 'label',
    brand: 'Sample Brand',
    sourceUrl: 'https://example.com/sample-label',
  };
}

const item = (
  name: string,
  line: string,
  grams: number | null,
  searchTerm: string,
  id = ''
): DraftIngredient => ({ id, name, section: '', line, grams, searchTerm });

const FIRST: DraftIngredient[] = [
  item('chicken thighs', '4 chicken thighs', 340, 'chicken, thigh, raw'),
  item('green cabbage', '¼ small green cabbage, sliced', 227, 'cabbage, raw'),
  item('onion', '1 medium onion, diced', 113, 'onions, raw'),
  item('garlic', '2 cloves garlic, minced', 6, 'garlic, raw'),
  item('heavy cream', '¼ cup heavy cream', 60, 'cream, heavy'),
  item('butter', '1 tbsp butter', 14, 'butter'),
];

const STEPS = [
  { title: 'Brown the chicken', text: 'Cook in the butter over medium-high heat, about 6 minutes a side. Set aside.' },
  { title: 'Cook the vegetables', text: 'Add the onion and cabbage. Cook until soft, about 8 minutes. Add the garlic for the last minute.' },
  { title: 'Finish', text: 'Stir in the cream, return the chicken and simmer for 3 minutes.' },
];

function suggestLower(current: Recipe): ChatReply {
  const idOf = (name: string) =>
    current.ingredients.find((i) => i.name === name)?.id ?? '';
  const onion = {
    ...item('onion', '½ medium onion, diced', 57, 'onions, raw', idOf('onion')),
    remove: false,
  };
  const napa = {
    ...item('napa cabbage', '¼ small napa cabbage, sliced', 227, 'cabbage, napa, raw', idOf('green cabbage')),
    remove: false,
  };
  return {
    reply:
      'Sample reply: most of it is the onion and the cabbage. Here are ways to cut it without losing much flavor.',
    recipe: null,
    options: [
      { label: 'Use half the onion', changes: [onion], steps: [] },
      { label: 'Swap in napa cabbage', changes: [napa], steps: [] },
      { label: 'Do both', changes: [onion, napa], steps: [] },
    ],
  };
}

/**
 * A sample conversation. The first message starts a recipe. After that,
 * "lower" gets suggestions, a question mark gets an answer, "noodles" adds a
 * packaged food, "spice" adds one with no data, and the rest add mushrooms.
 */
export function answerDemoChat({
  message,
  current,
}: {
  message: string;
  current: Recipe | null;
}): ChatReply {
  const change = (reply: string, added: DraftIngredient[]): ChatReply => ({
    reply: `Sample reply: ${reply}`,
    recipe: {
      title: current?.title ?? 'Creamy chicken and cabbage',
      servings: current?.portionsMade ?? 2,
      ingredients: [
        ...(current?.ingredients.map(({ food: _food, ...i }) => ({
          ...i,
          searchTerm: i.name,
        })) ?? FIRST),
        ...added,
      ],
      steps: current?.steps ?? STEPS,
    },
    options: [],
  });

  const text = message.toLowerCase();
  if (!current) return change('here’s a one-pan dinner from what you have.', []);
  if (text.includes('lower')) return suggestLower(current);
  if (text.includes('?')) {
    return {
      reply: 'Sample reply: a little milder. Browning it longer makes up for it.',
      recipe: null,
      options: [],
    };
  }
  if (text.includes('noodle')) {
    return change('added a packet of shirataki noodles.', [
      item('shirataki noodles', '1 packet shirataki noodles, rinsed', 198, 'shirataki noodles'),
    ]);
  }
  if (text.includes('spice')) {
    return change('added the spice blend.', [
      item('house spice blend', '1 packet house spice blend', 30, 'house spice blend'),
    ]);
  }
  return change('added 4 oz of mushrooms.', [
    item('white mushrooms', '6 white mushrooms, sliced', 113, 'mushrooms, white, raw'),
  ]);
}
