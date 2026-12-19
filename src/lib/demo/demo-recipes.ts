import { rankFoods } from '../food-search';
import type { LabelValues } from '../label';
import type { ChatReply, DraftIngredient } from '../recipe-draft';
import type { FoodMatch, Recipe, RecipeBook, StepUse } from '../recipe-types';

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

/** Invented values for the sample recipes only, not USDA's. */
const MORE = {
  turkey: food('Turkey, ground, raw', 150, 8, 19, 0, 0),
  tomato: food('Tomatoes, canned, crushed', 32, 0.3, 1.6, 7, 2),
  pepper: food('Peppers, sweet, red, raw', 31, 0.3, 1, 6, 2),
  oil: food('Oil, olive', 884, 100, 0, 0, 0),
  pork: food('Pork, ground, raw', 260, 21, 17, 0, 0),
  soy: food('Soy sauce', 53, 0.6, 8, 5, 0.8),
  mozzarella: food('Cheese, mozzarella', 300, 22, 22, 2.2, 0),
  almond: food('Almond flour', 600, 50, 21, 20, 11),
  egg: food('Egg, whole, raw', 143, 9.5, 12.6, 0.7, 0),
  creamCheese: food('Cheese, cream', 350, 34, 6, 5.5, 0),
};

/** Sample recipes: two with leftovers and a day, one to make, two favorites. */
export function makeDemoRecipeBook(
  dateKeyDaysAgo: (days: number) => string
): RecipeBook {
  const [chicken, cabbage, , mushrooms, cream, butter, garlic, onion] =
    DEMO_FOODS;
  const F = MORE;
  let n = 0;
  const line = (text: string, name: string, grams: number, f: FoodMatch) => ({
    id: `demo-i${n++}`,
    name,
    section: '',
    line: text,
    grams,
    food: f,
  });
  const steps = (...list: string[]) =>
    list.map((s) => {
      const [title, text] = s.split('|');
      return { title, text };
    });
  const dough = (flour: number) => [
    line('1½ cups shredded mozzarella', 'mozzarella', 170, F.mozzarella),
    line('¾ cup almond flour', 'almond flour', flour, F.almond),
    line('2 tbsp cream cheese', 'cream cheese', 29, F.creamCheese),
    line('1 large egg', 'egg', 50, F.egg),
  ];
  const doughSteps = steps(
    'Melt the cheeses|Microwave the mozzarella and cream cheese for 60 seconds, then stir.',
    'Make the dough|Mix in the almond flour and egg until smooth.',
    'Bake|Roll thin and bake at 425°F until golden, about 12 minutes.'
  );
  return {
    version: 2,
    updatedAt: 1,
    recipes: [
      {
        id: 'demo-chicken',
        title: 'Creamy chicken and cabbage',
        portionsMade: 2,
        totalMinutes: 35,
        cookedOn: dateKeyDaysAgo(1),
        made: 1,
        driveFileId: 'demo-doc-chicken',
        updatedAt: 1,
        ingredients: [
          line('4 chicken thighs', 'chicken thighs', 340, chicken),
          line('¼ small green cabbage, sliced', 'green cabbage', 227, cabbage),
          line('6 white mushrooms, sliced', 'white mushrooms', 113, mushrooms),
          line('¼ cup heavy cream', 'heavy cream', 60, cream),
          line('1 tbsp butter', 'butter', 14, butter),
        ],
        steps: steps(
          'Brown the chicken|Cook in the butter over medium-high heat, about 6 minutes a side. Set aside.',
          'Cook the vegetables|Add the cabbage and mushrooms. Cook until soft, about 8 minutes.',
          'Finish|Stir in the cream, return the chicken and simmer for 3 minutes.'
        ),
      },
      {
        id: 'demo-chili',
        title: 'Turkey chili',
        portionsMade: 4,
        totalMinutes: 50,
        cookedOn: dateKeyDaysAgo(2),
        made: 2,
        original: { id: 'demo-file-chili', name: 'Turkey chili.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
        updatedAt: 1,
        ingredients: [
          line('1½ lb ground turkey', 'ground turkey', 680, F.turkey),
          line('1 cup crushed tomatoes', 'crushed tomatoes', 240, F.tomato),
          line('1 red bell pepper, diced', 'red bell pepper', 120, F.pepper),
          line('½ medium onion, diced', 'onion', 57, onion),
          line('2 cloves garlic, minced', 'garlic', 6, garlic),
          line('1 tbsp olive oil', 'olive oil', 14, F.oil),
        ],
        steps: steps(
          'Brown the turkey|Cook in the oil over medium-high heat until no pink is left.',
          'Simmer|Add everything else and simmer for 30 minutes.'
        ),
      },
      {
        id: 'demo-eggroll',
        title: 'Egg roll bowl',
        portionsMade: 3,
        totalMinutes: 25,
        cookedOn: dateKeyDaysAgo(12),
        made: 5,
        driveFileId: 'demo-doc-eggroll',
        updatedAt: 1,
        ingredients: [
          line('1 lb ground pork', 'ground pork', 454, F.pork),
          line('½ small green cabbage, shredded', 'green cabbage', 400, cabbage),
          line('2 tbsp soy sauce', 'soy sauce', 32, F.soy),
          line('3 cloves garlic, minced', 'garlic', 9, garlic),
        ],
        steps: steps(
          'Brown the pork|Cook over medium-high heat until browned.',
          'Add the cabbage|Stir in the rest and cook until the cabbage is tender.'
        ),
      },
      {
        id: 'demo-dough',
        title: 'Keto pizza dough',
        portionsMade: 4,
        totalMinutes: 30,
        cookedOn: dateKeyDaysAgo(16),
        made: 8,
        starred: true,
        original: { id: 'demo-file-dough', name: 'Pizza dough recipe card.jpg', mimeType: 'image/jpeg' },
        updatedAt: 1,
        ingredients: dough(84),
        steps: doughSteps,
      },
      {
        id: 'demo-thin',
        title: 'Thin crust pizza dough',
        portionsMade: 4,
        cookedOn: dateKeyDaysAgo(33),
        made: 1,
        variationOf: 'demo-dough',
        driveFileId: 'demo-doc-thin',
        updatedAt: 1,
        ingredients: dough(56),
        steps: doughSteps,
      },
    ],
    batches: [
      { id: 'demo-b1', recipeId: 'demo-chili', servingsLeft: 2.5, madeOn: dateKeyDaysAgo(2), updatedAt: 1 },
      { id: 'demo-b2', recipeId: 'demo-chicken', servingsLeft: 1, madeOn: dateKeyDaysAgo(1), updatedAt: 1 },
    ],
    plans: [
      { id: 'demo-p1', recipeId: 'demo-chili', batchId: 'demo-b1', servings: 1, day: dateKeyDaysAgo(1), meal: 'LUNCH', updatedAt: 1 },
      { id: 'demo-p2', recipeId: 'demo-chicken', batchId: 'demo-b2', servings: 1, day: dateKeyDaysAgo(0), meal: 'LUNCH', updatedAt: 1 },
      { id: 'demo-p4', recipeId: 'demo-dough', batchId: null, servings: 2, day: dateKeyDaysAgo(0), meal: 'DINNER', updatedAt: 1 },
      { id: 'demo-p3', recipeId: 'demo-eggroll', batchId: null, servings: 2, day: dateKeyDaysAgo(-3), meal: 'DINNER', updatedAt: 1 },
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

/** Stands in for Gemini: matches words, and gives "the rest" what is left. */
export function linkDemoSteps({ ingredients, steps }: Recipe): StepUse[][] {
  const used = new Set<string>();
  return steps.map(({ title, text }) => {
    const said = `${title} ${text}`.toLowerCase();
    const takesRest = /everything else|the rest/.test(said);
    const mine = ingredients.filter(
      ({ id, name }) =>
        (takesRest && !used.has(id)) ||
        name.toLowerCase().split(' ').some((word) => said.includes(word))
    );
    mine.forEach(({ id }) => used.add(id));
    return mine.map(({ id }) => ({ ingredientId: id }));
  });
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
    rememberPreference: '',
  };
}

/**
 * A sample conversation. The first message starts a recipe. After that,
 * "lower" gets suggestions, "I don't like X" offers to remember it, a
 * question mark gets an answer, "noodles" adds a
 * packaged food, "spice" adds one with no data, and the rest add mushrooms.
 */
export function answerDemoChat({
  message,
  current,
  file,
}: {
  message: string;
  current: Recipe | null;
  file?: { name: string };
}): ChatReply {
  const change = (reply: string, added: DraftIngredient[]): ChatReply => ({
    reply: `Sample reply: ${reply}`,
    recipe: {
      title: current?.title ?? 'Creamy chicken and cabbage',
      servings: current?.portionsMade ?? 2,
      totalMinutes: current?.totalMinutes ?? 35,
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
    rememberPreference: '',
  });

  const text = message.toLowerCase();
  if (file) {
    const copied = change('I wrote this down as your file has it.', []);
    const title = file.name.replace(/\.[^.]+$/, '').replace(/ card$/i, '');
    return { ...copied, recipe: copied.recipe && { ...copied.recipe, title } };
  }
  if (!current) return change('here’s a one-pan dinner from what you have.', []);
  if (text.includes('lower')) return suggestLower(current);
  const dislike = /\b(?:don.?t like|no more|hate) (\w+)/.exec(text);
  if (dislike) {
    return {
      reply: `Sample reply: got it, I’ll leave out the ${dislike[1]}.`,
      recipe: null,
      options: [],
      rememberPreference: `No ${dislike[1]}`,
    };
  }
  if (text.includes('?')) {
    return {
      reply: 'Sample reply: a little milder. Browning it longer makes up for it.',
      recipe: null,
      options: [],
      rememberPreference: '',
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
