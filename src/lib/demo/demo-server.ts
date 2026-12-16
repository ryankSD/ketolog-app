import { toLocalDateKey } from '../client-utils';
import { calculateNetCarbs } from '../nutrition';
import type {
  AuthStatusResponse,
  DailySummaryRow,
  MealType,
  NutritionLogEntry,
  ParsedFoodItem,
} from '../types';

/**
 * In-memory stand-in for the KetoLog server, used only by `?demo=1` in
 * development. All values are invented. Reloading the page resets them.
 */

type Macros = [
  calories: number,
  fat: number,
  protein: number,
  carbs: number,
  fiber: number,
  sugarAlcohols: number,
];

let nextId = 1;

function makeItem(
  foodDisplayName: string,
  mealType: MealType,
  daysAgo: number,
  hour: number,
  [calories, fat, protein, carbs, fiber, sugarAlcohols]: Macros
): ParsedFoodItem {
  const when = new Date();
  when.setDate(when.getDate() - daysAgo);
  when.setHours(hour, 15, 0, 0);
  return {
    foodDisplayName,
    mealType,
    timestamp: when.toISOString(),
    calories,
    totalFatGrams: fat,
    proteinGrams: protein,
    totalCarbsGrams: carbs,
    dietaryFiberGrams: fiber,
    sugarAlcoholsGrams: sugarAlcohols,
    netCarbsGrams: calculateNetCarbs(carbs, fiber, sugarAlcohols),
  };
}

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
  makeItem('Scrambled eggs in butter with cheddar', 'BREAKFAST', 0, 8, [420, 34, 26, 3, 0, 0]),
  makeItem('Grilled chicken Caesar salad, no croutons, extra parmesan', 'LUNCH', 0, 12, [610, 42, 48, 11, 4, 0]),
  makeItem('Peanut butter keto bar', 'SNACK', 0, 15, [190, 13, 12, 21, 14, 4]),
  makeItem('Bacon and avocado', 'BREAKFAST', 1, 8, [480, 42, 18, 12, 9, 0]),
  makeItem('Ribeye with garlic butter', 'DINNER', 1, 19, [890, 68, 64, 2, 0, 0]),
  makeItem('Beef chili', 'DINNER', 2, 18, [720, 46, 52, 24, 8, 0]),
  makeItem('Salmon with asparagus', 'DINNER', 4, 19, [640, 41, 50, 9, 4, 0]),
].map(toEntry);

function makeHistory(): DailySummaryRow[] {
  return Array.from({ length: 45 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (44 - i));
    const wave = Math.sin(i * 1.3);
    const caloriesIn = Math.round(2200 + wave * 260);
    const caloriesBurned = Math.round(2620 + Math.cos(i * 0.9) * 210);
    return {
      date: toLocalDateKey(day),
      caloriesIn,
      fatGrams: Math.round(165 + wave * 20),
      proteinGrams: Math.round(130 + Math.cos(i) * 18),
      totalCarbsGrams: Math.round(44 + wave * 14),
      fiberGrams: 16,
      sugarAlcoholsGrams: 4,
      netCarbsGrams: Math.round(24 + wave * 14),
      hydrationOz: Math.round(82 + Math.cos(i * 0.7) * 14),
      caloriesBurned,
      calorieDeficit: caloriesBurned - caloriesIn,
      steps: Math.round(8200 + Math.sin(i * 0.8) * 2600),
      // Gaps are deliberate: real history has days without a weigh-in
      weightLb: i % 6 === 4 ? null : Math.round((192 - i * 0.12 + wave * 0.8) * 10) / 10,
      bodyFatPct: i % 3 === 0 ? Math.round((24 - i * 0.03) * 10) / 10 : null,
      sleepHours: Math.round((7 + Math.cos(i * 1.1) * 0.9) * 10) / 10,
      restingHeartRate: Math.round(59 + Math.sin(i * 0.5) * 3),
      notes: i === 30 ? 'Travel day' : '',
    };
  });
}

const auth: AuthStatusResponse = {
  authenticated: true,
  configured: true,
  expired: false,
  driveConnected: true,
  driveExpired: false,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function nutrition(method: string, body: unknown): Response {
  const payload = (body ?? {}) as {
    items?: ParsedFoodItem[];
    item?: ParsedFoodItem;
    name?: string;
  };
  if (method === 'POST') {
    entries = [...entries, ...(payload.items ?? []).map(toEntry)];
  } else if (method === 'PUT' && payload.item) {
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

export async function demoFetch(
  method: string,
  path: string,
  body?: unknown
): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, 250));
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
      return json({
        items: [
          makeItem('Cheeseburger, no bun', 'LUNCH', 0, 13, [520, 38, 36, 5, 1, 0]),
          makeItem('Side salad with ranch', 'LUNCH', 0, 13, [180, 16, 3, 7, 2, 0]),
        ],
        matchedDriveFiles: [{ id: 'demo-doc', name: 'Burger night' }],
      });
    case '/api/drive/backup':
      return json({ backup: null });
    case '/api/drive/photos':
      return json({ ok: true });
    case '/api/drive/files':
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
        ].filter(matches),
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
            : { exists: true, rowCount: 45, spreadsheetUrl: '#', hasBackup: false },
      });
    case '/api/insights/data':
      return json({ exists: true, spreadsheetUrl: '#', rows: makeHistory() });
    case '/api/insights/sync':
      return json({
        synced: true,
        spreadsheetUrl: '#',
        rows: makeHistory(),
        updatedDatesCount: 14,
        warnings: [],
        hasScopeGap: false,
      });
    case '/api/insights/ask':
      return json({
        answer: 'Sample answer: weight moved down slowly over this period.',
        keyFindings: [
          'Average net carbs were about 24 g a day.',
          'Days with less sleep had slightly higher calories.',
        ],
        suggestedOverlay: {
          metrics: ['weightLb', 'netCarbsGrams'],
          days: 30,
          reason: 'Weight against net carbs',
        },
      });
    default:
      return json({ error: `No demo response for ${url.pathname}` }, 404);
  }
}
