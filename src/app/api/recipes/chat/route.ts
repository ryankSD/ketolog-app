import { GoogleGenAI, Type, type Part, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { readFoodPreferences } from '@/lib/food-preferences';
import {
  fetchDriveFileForGemini,
  type DriveFileGeminiPayload,
} from '@/lib/google-drive';
import { ensureValidSession } from '@/lib/google-oauth';
import { readRecipe } from '@/lib/recipe-book';
import { readChatReply } from '@/lib/recipe-draft';
import {
  getIngredientNutrition,
  getNetCarbs,
  getRecipeTotals,
} from '@/lib/recipe-math';
import type { Recipe } from '@/lib/recipe-types';
import { requireSignIn } from '@/lib/require-sign-in';
import {
  clearDriveSessionCookie,
  getDriveSessionFromCookies,
  setDriveSessionCookie,
  type AuthSession,
} from '@/lib/session';

export const maxDuration = 60;

const MAX_HISTORY = 12;

/** Leaves time to answer before the server's own limit */
const CHAT_TIMEOUT_MS = 50_000;

const INGREDIENT_FIELDS: Record<string, Schema> = {
  id: { type: Type.STRING },
  name: { type: Type.STRING },
  section: { type: Type.STRING },
  line: { type: Type.STRING },
  grams: { type: Type.NUMBER, nullable: true },
  searchTerm: { type: Type.STRING },
};

const STEPS: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING },
      text: { type: Type.STRING },
    },
    required: ['title', 'text'],
  },
};

const RECIPE: Schema = {
  type: Type.OBJECT,
  nullable: true,
  properties: {
    title: { type: Type.STRING },
    servings: { type: Type.NUMBER },
    totalMinutes: { type: Type.NUMBER, nullable: true },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: INGREDIENT_FIELDS,
        required: Object.keys(INGREDIENT_FIELDS),
      },
    },
    steps: STEPS,
  },
  required: ['title', 'servings', 'ingredients', 'steps'],
};

const OPTION: Schema = {
  type: Type.OBJECT,
  properties: {
    label: { type: Type.STRING },
    changes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { ...INGREDIENT_FIELDS, remove: { type: Type.BOOLEAN } },
        required: [...Object.keys(INGREDIENT_FIELDS), 'remove'],
      },
    },
    steps: STEPS,
  },
  required: ['label', 'changes', 'steps'],
};

const CHAT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: { type: Type.STRING },
    changesRecipe: { type: Type.BOOLEAN },
    recipe: RECIPE,
    options: { type: Type.ARRAY, items: OPTION },
    rememberPreference: { type: Type.STRING },
  },
  required: ['reply', 'changesRecipe', 'recipe', 'options', 'rememberPreference'],
};

const SYSTEM_INSTRUCTION = `You help one home cook on a keto diet create a dinner recipe by talking it through, starting from what they have on hand.

WHEN TO CHANGE THE RECIPE
1. Set changesRecipe to true only when there is no currentRecipe yet and the cook says what they have or want, or when the cook tells you to make a change ("add mushrooms", "use 6 oz", "do that", "yes"). Then return the whole recipe.
2. When the cook asks a question or wonders about something ("how can I make this lower?", "would it be bland?"), answer it in reply, set changesRecipe to false and recipe to null. Never change the recipe on your own.
3. If it isn't clear which they mean, answer and ask.

OPTIONS
4. When your answer suggests specific changes, list up to 3 in options so the cook can pick one. label is a short instruction such as "Use half the onion". changes holds only the ingredients that differ: keep the id of an existing one, use an empty id for a new one, and set remove to true to leave one out. steps is the full list of steps only if the steps change, otherwise empty. Leave options empty when changesRecipe is true or nothing specific is suggested.

NUTRITION
5. NEVER state calories, carbs, fat, protein or any other nutrition number anywhere. The app works them out and shows them beside the recipe and each option. netCarbsGrams in currentRecipe is from a food database: use it to see which ingredients matter most, and name those ingredients, but don't repeat the numbers.

INGREDIENTS
6. Keep the id, name, line and grams of every ingredient the cook did not ask to change. Use an empty id for a new ingredient.
7. Use the amounts the cook gives. Don't add main ingredients they did not mention unless they ask for ideas; basic seasonings, oil and aromatics are fine.
8. name is the food alone, with the brand if the cook gave one: "onion", "Kikkoman soy sauce". line is how a recipe says it, with the amount and preparation: "1 medium onion, diced", "4 chicken thighs", "1½ tbsp avocado oil". Don't add the weight in parentheses; the app does.
9. grams is the weight of that amount of the raw, edible food. Convert ounces, spoons, cups, cloves and pieces to grams. Use null only when it can't be known.
10. searchTerm finds the food in USDA FoodData Central, in its style: main food, then kind, then state. Examples: "broccoli, raw", "mushrooms, crimini, raw", "peppers, sweet, red, raw", "beef, flank steak, raw", "oil, avocado", "cream, heavy whipping". For a packaged or branded food use the brand and product name.
11. section groups ingredients under short headings such as "Main" and "Sauce", only when the recipe has separate parts. Otherwise leave it empty.

FOOD PREFERENCES
12. foodPreferences are the cook's lasting rules, such as "No spinach". Every recipe and option you write follows them, without saying so.
13. When the cook states a new lasting preference ("I don't like cilantro", "we never cook with pork"), put it in rememberPreference as a short rule like "No cilantro" and follow it. A one-off change ("leave out the onion this time") is not a preference. Leave rememberPreference empty unless the cook said one, and never guess one.

FROM A FILE
14. When the cook brings in their own recipe (fromFile, or an attached document or photo), write it down exactly as it is: its title, servings, ingredients with their amounts, and steps, in its order and wording. Don't change, improve or adapt it, even to follow foodPreferences, and set changesRecipe to true. If it breaks a food preference, say so in reply and offer the swap as an option.

THE REST
15. servings is 2 unless the cook says otherwise, or the file states it. totalMinutes is the time from start to finish: the file's total time when it states one, otherwise your honest estimate from the steps, or null if you can't tell.
16. steps are in cooking order, each with a short title and one to three sentences, including heat, time and how to tell it is done.
17. reply is plain and short, like a friend who cooks. When you changed the recipe, say what changed in one sentence.`;

function describeRecipe(recipe: Recipe) {
  return {
    title: recipe.title,
    servings: recipe.portionsMade,
    totalMinutes: recipe.totalMinutes ?? null,
    netCarbsGramsPerServing: getNetCarbs(getRecipeTotals(recipe).perPortion),
    ingredients: recipe.ingredients.map((ingredient) => {
      const nutrition = getIngredientNutrition(ingredient);
      const { food: _food, ...rest } = ingredient;
      return {
        ...rest,
        netCarbsGrams: nutrition ? getNetCarbs(nutrition) : null,
      };
    }),
    steps: recipe.steps,
  };
}

function readHistory(value: unknown): Array<{ from: string; text: string }> {
  if (!Array.isArray(value)) return [];
  return (value as Array<{ from?: unknown; text?: unknown } | null>)
    .slice(-MAX_HISTORY)
    .flatMap((m) =>
      typeof m?.text === 'string'
        ? [
            {
              from: m.from === 'you' ? 'cook' : 'assistant',
              text: m.text.slice(0, 2000),
            },
          ]
        : []
    );
}

interface ChatBody {
  message?: unknown;
  history?: unknown;
  current?: unknown;
  preferences?: unknown;
  file?: unknown;
}

interface FileRef {
  id: string;
  name: string;
  mimeType: string;
}

function readFile(value: unknown): FileRef | null {
  const f = value as Partial<FileRef> | null;
  return typeof f?.id === 'string' &&
    typeof f.name === 'string' &&
    typeof f.mimeType === 'string' &&
    f.id
    ? { id: f.id, name: f.name.slice(0, 200), mimeType: f.mimeType }
    : null;
}

/** Reads the cook's own recipe file from Drive, refreshing the sign-in if needed. */
async function readDriveFile(
  file: FileRef
): Promise<
  | { ok: true; payload: DriveFileGeminiPayload; refreshed: AuthSession | null }
  | { ok: false; response: NextResponse }
> {
  const existing = await getDriveSessionFromCookies();
  try {
    const { session, refreshed } = await ensureValidSession(existing);
    const payload = await fetchDriveFileForGemini(session.accessToken, file);
    return { ok: true, payload, refreshed: refreshed ? session : null };
  } catch (error) {
    const expired = !existing || (error as { status?: number }).status === 401;
    const response = NextResponse.json(
      expired
        ? {
            error: 'Google Drive sign-in expired. Reconnect Google Drive.',
            code: 'DRIVE_AUTH_EXPIRED',
          }
        : {
            error:
              error instanceof Error
                ? error.message
                : `Couldn’t read ${file.name}.`,
          },
      { status: expired ? 401 : 502 }
    );
    if (expired && existing) clearDriveSessionCookie(response);
    return { ok: false, response };
  }
}

export async function POST(request: NextRequest) {
  const refusal = await requireSignIn();
  if (refusal) return refusal;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  let body: ChatBody;
  try {
    body = ((await request.json()) ?? {}) as ChatBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const message =
    typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
  if (!message) {
    return NextResponse.json(
      { error: 'Say what you have or what to change.' },
      { status: 400 }
    );
  }
  const current = readRecipe(body.current);
  const foodPreferences = readFoodPreferences(body.preferences) ?? [];
  const fileRef = readFile(body.file);

  let file: DriveFileGeminiPayload | null = null;
  let refreshedDrive: AuthSession | null = null;
  if (fileRef) {
    const read = await readDriveFile(fileRef);
    if (!read.ok) return read.response;
    file = read.payload;
    refreshedDrive = read.refreshed;
  }

  const parts: Part[] = [
    {
      text: JSON.stringify({
        conversationSoFar: readHistory(body.history),
        currentRecipe: current ? describeRecipe(current) : null,
        foodPreferences,
        ...(file?.kind === 'text'
          ? { fromFile: { name: file.name, content: file.text } }
          : {}),
        cookSays: message,
      }),
    },
  ];
  if (file?.kind === 'inlineData') {
    parts.push({ inlineData: { mimeType: file.mimeType, data: file.data } });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: CHAT_SCHEMA,
        temperature: 0.4,
        httpOptions: { timeout: CHAT_TIMEOUT_MS },
      },
    });
    const reply = readChatReply(JSON.parse(response.text ?? 'null'));
    if (!reply) {
      return NextResponse.json(
        {
          error:
            'Gemini’s answer couldn’t be used. Try saying it another way.',
        },
        { status: 502 }
      );
    }
    const result = NextResponse.json(reply);
    if (refreshedDrive) setDriveSessionCookie(result, refreshedDrive);
    return result;
  } catch (error) {
    console.error('Recipe chat error:', error);
    return NextResponse.json(
      { error: 'Gemini didn’t answer. Try again.' },
      { status: 502 }
    );
  }
}
