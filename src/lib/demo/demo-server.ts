import { toLocalDateKey } from '../client-utils';
import { DEFAULT_FAVORITE_TAPS } from '../favorite-taps';
import { calculateNetCarbs } from '../nutrition';
import {
  answerDemoChat,
  DEMO_LABEL,
  findDemoLabel,
  linkDemoSteps,
  makeDemoRecipeBook,
  searchDemoFoods,
} from './demo-recipes';
import { mergeBooks } from '../recipe-book';
import type { Recipe, RecipeBook } from '../recipe-types';
import type {
  DayNutritionTotals,
  ParseFoodRequest,
  RecipeMessageRequest,
} from '../api-client';
import {
  DEFAULT_DAILY_TARGETS,
  type AppBackupPayload,
  type AuthStatusResponse,
  type DailySummaryRow,
  type MealType,
  type NutritionLogEntry,
  type ParsedFoodItem,
} from '../types';

/**
 * In-memory stand-in for the KetoLog server, used only by `?demo=1` in
 * development. All values are invented. Reloading the page resets the log.
 *
 * Add to the address to see other situations:
 * - `&day=morning|afternoon|over|decimals` for what today holds
 * - `&auth=out|expired` for the sign-in states
 * - `&fail=load|save` to make the food log fail
 * - `&fail=recipes` to make saving recipes to Drive fail
 * - `&fail=steps` to make matching ingredients to steps fail
 * - `&fail=files` to make listing Drive files fail, `&fail=read` reading one
 * - `&drive=out|expired` for the Drive sign-in states, `&drive=nofolder` for no
 *   recipes folder, `&drive=edited` for files edited in Drive just now
 */
const options = new URLSearchParams(
  typeof window === 'undefined' ? '' : window.location.search
);

type Food = Omit<ParsedFoodItem, 'timestamp' | 'utcOffsetSeconds'> & {
  /** 24-hour clock, e.g. 18:30 */
  time: string;
};

function food(
  foodDisplayName: string,
  mealType: MealType,
  time: string,
  calories: number,
  totalFatGrams: number,
  proteinGrams: number,
  netCarbsGrams: number,
  dietaryFiberGrams = 0,
  sugarAlcoholsGrams = 0
): Food {
  const totalCarbsGrams =
    Math.round((netCarbsGrams + dietaryFiberGrams + sugarAlcoholsGrams) * 10) /
    10;
  return {
    foodDisplayName,
    mealType,
    time,
    calories,
    totalFatGrams,
    proteinGrams,
    totalCarbsGrams,
    dietaryFiberGrams,
    sugarAlcoholsGrams,
    netCarbsGrams: calculateNetCarbs(
      totalCarbsGrams,
      dietaryFiberGrams,
      sugarAlcoholsGrams
    ),
  };
}

const eggs: Food = {
  ...food('Scrambled eggs in butter with cheddar', 'BREAKFAST', '08:15', 420, 34, 26, 3),
  // As if logged by another app: editing or restoring it must keep these
  otherNutrients: [
    { nutrient: 'SODIUM', grams: 0.712, unit: 'MILLIGRAM' },
    { nutrient: 'SATURATED_FAT', grams: 17.5 },
  ],
};
const salad = food('Grilled chicken Caesar salad, no croutons, extra parmesan', 'LUNCH', '12:15', 610, 42, 48, 7, 4);
const bar = food('Peanut butter keto bar', 'SNACK', '15:15', 190, 13, 12, 3, 14, 4);
const ribeye = food('Ribeye with garlic butter', 'DINNER', '19:15', 890, 68, 64, 2);

const TODAY: Record<string, Food[]> = {
  morning: [],
  afternoon: [
    eggs,
    food('Coffee with heavy cream', 'BREAKFAST', '08:20', 100, 11, 1, 1),
    salad,
    bar,
  ],
  over: [
    eggs,
    salad,
    bar,
    food('Cheeseburger, half the bun', 'DINNER', '18:50', 610, 42, 42, 15, 1),
    food('Onion rings', 'DINNER', '18:50', 320, 20, 6, 26, 2),
    food('Side salad with ranch', 'DINNER', '18:50', 160, 14, 3, 4, 2),
    food('Keto cheesecake', 'DINNER', '19:40', 290, 26, 7, 4, 2, 8),
  ],
  // The widest amounts the screen has to fit
  decimals: [
    food('Homemade cauliflower-crust pizza with sausage, peppers and extra cheese', 'LUNCH', '11:45', 1284, 98.4, 77.6, 138.8, 11.5),
    food('Smoothie', 'LUNCH', '12:20', 1218, 101.7, 64.9, 112.6, 8.2),
    food('Almonds', 'SNACK', '16:05', 164, 14.2, 6.1, 2.7, 3.5),
    food('Short ribs with mashed cauliflower', 'DINNER', '18:40', 1284, 102.3, 78.4, 24.6, 6.2),
  ],
};

/** Six days ago to yesterday */
const PAST: Food[][] = [
  [
    food('Bacon and avocado', 'BREAKFAST', '08:05', 480, 42, 18, 3, 9),
    food('Macadamia nuts, small handful', 'SNACK', '16:00', 200, 21, 2, 2, 2),
    food('Beef chili', 'DINNER', '18:30', 720, 46, 52, 16, 8),
  ],
  [
    food('Greek yogurt with walnuts', 'BREAKFAST', '09:00', 290, 22, 16, 8, 2),
    food('Cobb salad', 'LUNCH', '12:40', 690, 52, 46, 9, 5),
    food('Salmon with asparagus', 'DINNER', '19:10', 640, 41, 50, 5, 4),
  ],
  [
    food('Cheese omelet', 'BREAKFAST', '09:30', 450, 35, 30, 4),
    food('Two slices of pizza', 'LUNCH', '13:15', 620, 26, 28, 64, 4),
    food('Chicken thighs with green beans', 'DINNER', '19:00', 560, 36, 48, 6, 4),
  ],
  [],
  [
    food('Bacon and avocado', 'BREAKFAST', '08:10', 480, 42, 18, 3, 9),
    food('Tuna salad lettuce wraps', 'LUNCH', '12:30', 430, 31, 34, 4, 2),
    food('Pork chops with broccoli', 'DINNER', '18:45', 680, 44, 58, 7, 5),
    food('Dark chocolate, two squares', 'SNACK', '20:30', 120, 10, 2, 5, 3),
  ],
  [
    food('Scrambled eggs with sausage', 'BREAKFAST', '08:00', 520, 41, 33, 2),
    food('Turkey and swiss roll-ups', 'LUNCH', '12:10', 340, 20, 38, 3),
    ribeye,
    food('Creamed spinach', 'DINNER', '19:15', 210, 18, 6, 5, 3),
  ],
];

const FAVORITES: Food[] = [
  TODAY.afternoon[1],
  PAST[0][0],
  bar,
  ribeye,
  food('Keto tortilla, turkey and swiss', 'LUNCH', '', 340, 20, 32, 6, 11),
  PAST[1][0],
  PAST[0][2],
  PAST[0][1],
  PAST[1][2],
  food('Cottage cheese and berries', 'SNACK', '', 210, 9, 24, 9, 3),
  food('Sweet potato, half', 'DINNER', '', 110, 0, 2, 22, 3),
];

function toItem({ time, ...item }: Food, dateKey: string): ParsedFoodItem {
  return { ...item, timestamp: new Date(`${dateKey}T${time}:00`).toISOString() };
}

function dateKeyDaysAgo(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() - days);
  return toLocalDateKey(day);
}

let nextId = 1;

function toEntry(item: ParsedFoodItem): NutritionLogEntry {
  const id = `demo-${nextId++}`;
  return {
    ...item,
    id,
    name: `users/me/dataTypes/nutrition-log/dataPoints/${id}`,
    rawFoodDisplayName: item.foodDisplayName,
  };
}

let entries: NutritionLogEntry[] = [
  ...PAST,
  TODAY[options.get('day') ?? ''] ?? TODAY.afternoon,
].flatMap((foods, i) =>
  foods.map((f) => toEntry(toItem(f, dateKeyDaysAgo(6 - i))))
);

/** Older than anything on the device, so it only fills in a fresh one */
let backup: AppBackupPayload = {
  version: 1,
  updatedAt: 1,
  targets: DEFAULT_DAILY_TARGETS,
  recipesFolder:
    options.get('drive') === 'nofolder'
      ? null
      : { id: 'demo-folder', name: 'Keto recipes' },
  saveMealPhotos: false,
  favoriteTaps: DEFAULT_FAVORITE_TAPS,
  favorites: FAVORITES.map(({ time: _time, ...item }, i) => ({
    ...item,
    id: `demo-fav-${i}`,
    createdAt: 1,
  })),
};

let recipeBook: RecipeBook = makeDemoRecipeBook(dateKeyDaysAgo);

function recipes(method: string, body: unknown): Response {
  if (options.get('fail') === 'recipes') {
    return json({ error: 'Google Drive is not responding.' }, 500);
  }
  if (method === 'PUT') recipeBook = mergeBooks(body as RecipeBook, recipeBook);
  return json({ book: recipeBook });
}

/** Day totals the app has sent to the history sheet */
const historyPatches = new Map<string, DayNutritionTotals>();

/** Days ago with no food logged: a few misses and one whole week */
const UNLOGGED_DAYS_AGO = new Set([3, 8, 9, 13, 24, 25, 26, 27, 28, 29, 30, 31]);

function makeHistory(): DailySummaryRow[] {
  return Array.from({ length: 45 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (44 - i));
    const wave = Math.sin(i * 1.3);
    const date = toLocalDateKey(day);
    const patch = historyPatches.get(date);
    const caloriesIn = patch?.caloriesIn ?? Math.round(2200 + wave * 260);
    const caloriesBurned = Math.round(2620 + Math.cos(i * 0.9) * 210);
    const food = {
      caloriesIn,
      fatGrams: Math.round(165 + wave * 20),
      proteinGrams: Math.round(130 + Math.cos(i) * 18),
      totalCarbsGrams: Math.round(44 + wave * 14),
      fiberGrams: 16,
      sugarAlcoholsGrams: 4,
      netCarbsGrams: Math.round((i < 12 ? 52 : 24) + wave * 14),
    };
    const noFood = {
      caloriesIn: null,
      fatGrams: null,
      proteinGrams: null,
      totalCarbsGrams: null,
      fiberGrams: null,
      sugarAlcoholsGrams: null,
      netCarbsGrams: null,
    };
    const isLogged = patch !== undefined || !UNLOGGED_DAYS_AGO.has(44 - i);
    return {
      date,
      ...(isLogged ? food : noFood),
      hydrationOz: Math.round(82 + Math.cos(i * 0.7) * 14),
      caloriesBurned,
      calorieDeficit: isLogged ? caloriesBurned - caloriesIn : null,
      steps: Math.round(8200 + Math.sin(i * 0.8) * 2600),
      // Gaps are deliberate: real history has days without a weigh-in
      weightLb: i % 6 === 4 ? null : Math.round((192 - i * 0.12 + wave * 0.8) * 10) / 10,
      bodyFatPct: i % 3 === 0 ? Math.round((24 - i * 0.03) * 10) / 10 : null,
      sleepHours: Math.round((7 + Math.cos(i * 1.1) * 0.9) * 10) / 10,
      restingHeartRate: Math.round(59 + Math.sin(i * 0.5) * 3),
      exerciseCalories: i % 3 === 1 ? Math.round(310 + wave * 90) : null,
      notes: i === 30 ? 'Travel day' : '',
      ...patch,
    };
  });
}

const auth: AuthStatusResponse = {
  authenticated: !options.has('auth'),
  configured: true,
  expired: options.get('auth') === 'expired',
  driveConnected: !['out', 'expired'].includes(options.get('drive') ?? ''),
  driveExpired: options.get('drive') === 'expired',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function nutrition(method: string, body: unknown): Response {
  if (options.get('fail') === (method === 'GET' ? 'load' : 'save')) {
    return json({ error: 'Google Health is not responding. Try again.' }, 500);
  }
  const payload = (body ?? {}) as {
    items?: ParsedFoodItem[];
    item?: ParsedFoodItem;
    name?: string;
  };
  if (method === 'POST') {
    const created = (payload.items ?? []).map(toEntry);
    entries = [...entries, ...created];
    // Google Health doesn't reliably name what it created, so neither does this
    return json({ entries: created.map((e) => ({ ...e, name: '', id: '' })) });
  }
  if (method === 'PUT' && payload.item) {
    entries = [
      ...entries.filter((e) => e.name !== payload.name),
      toEntry(payload.item),
    ];
  } else if (method === 'DELETE') {
    entries = entries.filter((e) => e.name !== payload.name);
  }
  return json({
    entries: [...entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
  });
}

function parseFood(body: unknown): Response {
  // currentLocalTime names the day being viewed
  const { currentLocalTime, input, savedRecipes = [] } = body as ParseFoodRequest;
  const dateKey = toLocalDateKey(new Date(currentLocalTime));
  // A saved recipe named in the message: KetoLog fills in its own numbers
  const text = input.toLowerCase();
  const saved = savedRecipes.find((r) => text.includes(r.title.toLowerCase()));
  if (saved) {
    const item = toItem(food(saved.title, 'LUNCH', '12:30', 0, 0, 0, 0, 0), dateKey);
    return json({
      items: [
        { ...item, recipeId: saved.id, recipeServings: /\bhalf\b|1\/2/.test(text) ? 0.5 : 1 },
      ],
    });
  }
  return json({
    items: [
      food('Cheeseburger, no bun', 'LUNCH', '13:15', 520, 38, 36, 4, 1),
      food('Side salad with ranch', 'LUNCH', '13:15', 180, 16, 3, 5, 2),
    ].map((f) => toItem(f, dateKey)),
    matchedDriveFiles: [{ id: 'demo-doc', name: 'Burger night' }],
  });
}

export async function demoFetch(
  method: string,
  path: string,
  body?: unknown
): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (method !== 'GET') console.debug('[demo]', method, path, body);
  const url = new URL(path, 'http://demo.invalid');
  const query = (url.searchParams.get('q') ?? '').toLowerCase();
  const matches = (item: { name: string }) =>
    item.name.toLowerCase().includes(query);

  switch (url.pathname) {
    case '/api/auth/status':
      return json(auth);
    case '/api/auth/logout':
      auth.driveConnected = false;
      if (url.searchParams.get('service') !== 'drive') auth.authenticated = false;
      return json({ ok: true });
    case '/api/health/nutrition':
      return nutrition(method, body);
    case '/api/parse-food':
      return parseFood(body);
    case '/api/drive/backup':
      if (method === 'PUT') backup = body as AppBackupPayload;
      return json({ backup });
    case '/api/recipes/book':
      return recipes(method, body);
    case '/api/recipes/chat':
      if ((body as RecipeMessageRequest).file) {
        // Long enough to see it being read, and to leave meanwhile
        await new Promise((resolve) => setTimeout(resolve, 2000));
        if (options.get('fail') === 'read') {
          return json({ error: 'Sample error: the file couldn’t be read.' }, 502);
        }
      }
      return json(answerDemoChat(body as RecipeMessageRequest));
    case '/api/recipes/steps':
      return options.get('fail') === 'steps'
        ? json({ error: 'Sample error: Gemini didn’t answer.' }, 502)
        : json({ uses: linkDemoSteps((body as { recipe: Recipe }).recipe) });
    case '/api/recipes/label':
      return method === 'POST'
        ? json({ label: DEMO_LABEL })
        : json({ food: findDemoLabel(query) });
    case '/api/recipes/doc':
      return options.get('fail') === 'recipes'
        ? json({ error: 'Sample error: Drive is unavailable.' }, 503)
        : json({
            driveFileId:
              (body as { recipe?: { driveFileId?: string } } | null)?.recipe
                ?.driveFileId ?? `demo-doc-${Date.now()}`,
            modifiedTime: new Date().toISOString(),
            madeNew: false,
          });
    case '/api/recipes/foods':
      return json({ foods: searchDemoFoods(query) });
    case '/api/drive/photos':
      return json({ ok: true });
    case '/api/drive/files':
      if (options.get('fail') === 'files') {
        return json({ error: 'Sample error: Drive is unavailable.' }, 503);
      }
      return json({
        files: [
          {
            id: 'demo-doc',
            name: 'Burger night',
            mimeType: 'application/vnd.google-apps.document',
            modifiedTime: '2026-11-02T12:00:00Z',
          },
          {
            id: 'demo-pdf',
            name: 'Low-carb pizza sauce',
            mimeType: 'application/pdf',
            modifiedTime: '2026-10-11T12:00:00Z',
          },
          {
            id: 'demo-docx',
            name: 'Sample meatloaf.docx',
            mimeType:
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            modifiedTime: '2026-09-20T12:00:00Z',
          },
          {
            id: 'demo-photo',
            name: 'Sample meatloaf card.jpg',
            mimeType: 'image/jpeg',
            modifiedTime: '2026-09-01T12:00:00Z',
          },
        ]
          .filter(matches)
          .map((file) =>
            options.get('drive') === 'edited'
              ? { ...file, modifiedTime: new Date().toISOString() }
              : file
          ),
      });
    case '/api/drive/folders':
      return json({
        folders: [
          { id: 'demo-folder', name: 'Keto recipes', shared: false },
          { id: 'demo-shared', name: 'Family recipes', shared: true, ownerName: 'Sample Owner' },
        ].filter(matches),
      });
    case '/api/drive/workspace':
      return json({
        status:
          method === 'DELETE'
            ? { exists: false }
            : {
                exists: true,
                rowCount: 45,
                spreadsheetUrl: '#',
                hasBackup: backup.updatedAt > 1,
                backupUpdatedAt: backup.updatedAt,
              },
      });
    case '/api/insights/data':
      return json({ exists: true, spreadsheetUrl: '#', rows: makeHistory() });
    case '/api/insights/sync': {
      const { nutritionPatch } = (body ?? {}) as {
        nutritionPatch?: DayNutritionTotals & { date: string };
      };
      if (nutritionPatch) {
        const { date, ...totals } = nutritionPatch;
        historyPatches.set(date, totals);
      }
      return json({
        synced: true,
        spreadsheetUrl: '#',
        rows: makeHistory(),
        updatedDatesCount: 14,
        warnings: [],
        hasScopeGap: false,
      });
    }
    case '/api/insights/ask':
      return json({
        answer: 'Sample answer: weight moved down slowly over this period.',
        keyFindings: [
          'Average net carbs were about 24 g a day.',
          'Days with less sleep had slightly higher calories.',
        ],
      });
    default:
      return json({ error: `No demo response for ${url.pathname}` }, 404);
  }
}
