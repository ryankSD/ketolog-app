import { GoogleGenAI, Type, type Part, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  fetchDriveFileForGemini,
  GoogleDriveApiError,
  listDriveRecipeFiles,
  type DriveFileGeminiPayload,
} from '@/lib/google-drive';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  refreshGoogleSession,
} from '@/lib/google-oauth';
import { sanitizeParsedFoodItem } from '@/lib/nutrition';
import { hasRecipeCue, shouldSearchDrive } from '@/lib/recipe-lookup';
import { requireSignIn } from '@/lib/require-sign-in';
import {
  clearDriveSessionCookie,
  getDriveSessionFromCookies,
  setDriveSessionCookie,
  type AuthSession,
} from '@/lib/session';
import type {
  DriveFileItem,
  MatchedDriveFile,
  NutritionLogEntry,
  ParsedFoodItem,
} from '@/lib/types';

export const maxDuration = 60;

const MAX_IMAGES = 4;
const MAX_DRIVE_FILES = 3;
const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'have',
  'had',
  'ate',
  'eat',
  'some',
  'cup',
  'cups',
  'tbsp',
  'tsp',
  'oz',
  'gram',
  'grams',
  'serving',
  'servings',
  'half',
  'quarter',
  'breakfast',
  'lunch',
  'dinner',
  'snack',
  'today',
  'yesterday',
  'noon',
  'morning',
  'night',
  'keto',
  'low',
  'carb',
  'recipe',
  'pdf',
  'doc',
]);

const RECIPE_MATCH_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    matchedFileIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['matchedFileIds'],
};

const FOOD_PARSER_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          foodDisplayName: { type: Type.STRING },
          timestamp: {
            type: Type.STRING,
            description: 'ISO 8601 timestamp',
          },
          mealType: {
            type: Type.STRING,
            enum: ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'],
          },
          calories: { type: Type.NUMBER },
          totalFatGrams: { type: Type.NUMBER },
          proteinGrams: { type: Type.NUMBER },
          totalCarbsGrams: { type: Type.NUMBER },
          dietaryFiberGrams: { type: Type.NUMBER },
          sugarAlcoholsGrams: { type: Type.NUMBER },
          netCarbsGrams: { type: Type.NUMBER },
          recipeId: { type: Type.STRING, nullable: true },
          servings: { type: Type.NUMBER, nullable: true },
        },
        required: [
          'foodDisplayName',
          'timestamp',
          'mealType',
          'calories',
          'totalFatGrams',
          'proteinGrams',
          'totalCarbsGrams',
          'dietaryFiberGrams',
          'sugarAlcoholsGrams',
          'netCarbsGrams',
        ],
      },
    },
  },
  required: ['items'],
};

const SYSTEM_INSTRUCTION = `You are a keto-accurate multimodal nutrition parser. Follow these rules strictly:
1. Always estimate or extract Total Carbs, Dietary Fiber, and Sugar Alcohols (erythritol, allulose, xylitol, monk fruit blends) accurately.
2. Calculate netCarbsGrams = max(0, totalCarbsGrams - dietaryFiberGrams - sugarAlcoholsGrams).
3. You will receive currentLocalTime and recentLogs (last 48 hours of Google Health entries). Use currentLocalTime (including its timezone offset) as the reference clock when resolving relative times like "now", "this morning", "at noon", "at 8am", or "yesterday", and output valid ISO 8601 timestamps with timezone offset or Z. If no time is mentioned, use currentLocalTime.
4. If the user references a previous meal (e.g., "1/3 of yesterday's chili for lunch at noon"), find the matching item in recentLogs, scale all macros by the requested fraction, and set the requested timestamp.
5. If the user pastes, attaches, or automatically matches a full recipe (text, photo, Google Doc in attachedDocuments, or attached PDF), use that recipe as the exact source of truth for ingredients and macros. Calculate the total recipe macros first, then scale to the user's requested fraction/portion (e.g., "1/4 of this", "2 tbsp", "2 servings"). If no portion is specified and the recipe states a serving yield (e.g., "Serves 6"), return 1 serving and note the portion in foodDisplayName (e.g., "Keto Pizza Sauce (1/6 recipe)").
6. If the user lists multiple meals with different times ("eggs at 8am, almonds at 2pm"), return multiple objects in the items array with their respective timestamps and mealType.
7. Do NOT include any [SA:Xg] suffix in foodDisplayName; put sugar alcohols only in sugarAlcoholsGrams.
8. NUTRITION LABEL PHOTOS: If an attached image shows a Nutrition Facts label, read the exact numbers directly from the label (Calories, Total Fat, Protein, Total Carbohydrate, Dietary Fiber, Sugar Alcohols). Do NOT override visible label numbers with search estimates. Scale by the user's requested servings/fraction if mentioned.
9. PLATE / MEAL PHOTOS: If an attached image shows plated or prepared food, identify each visible food item, estimate realistic portion sizes and keto macros, and return them cleanly.
10. TEXT-ONLY BRANDED / PACKAGED / RESTAURANT FOODS: For any branded, packaged, or restaurant food item mentioned in text (when no Nutrition Facts label photo, attached recipe document, or nutrition details were provided and it's not from recentLogs), ALWAYS use Google Search to look up the exact official Nutrition Facts label instead of guessing from memory.
11. SAVED RECIPES: savedRecipes lists the user's own recipes in KetoLog, each with how many servings it makes. When a food clearly is one of them ("a serving of turkey chili", "1/4 of my pizza sauce"), set recipeId to its id and servings to the servings eaten: "a serving" or "a bowl" is 1, and a fraction of the recipe is that fraction times the servings it makes (1/4 of a recipe that makes 4 is 1). The app then uses that recipe's own numbers, so give your best macros but don't search for them. For every other food, set recipeId and servings to null.`;

interface ImageInput {
  mimeType?: string;
  data?: string;
  name?: string;
}

interface DriveFileInput {
  id?: string;
  name?: string;
  mimeType?: string;
}

interface ParseFoodRequestBody {
  input?: string;
  currentLocalTime?: string;
  timeZone?: string;
  recentLogs?: NutritionLogEntry[];
  images?: ImageInput[];
  driveFiles?: DriveFileInput[];
  recipesFolderId?: string;
  savedRecipes?: unknown;
}

interface SavedRecipeRef {
  id: string;
  title: string;
  servings: number;
}

function readSavedRecipes(value: unknown): SavedRecipeRef[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 200).flatMap((r: Partial<SavedRecipeRef> | null) =>
    typeof r?.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.servings === 'number' &&
    r.servings > 0
      ? [{ id: r.id.slice(0, 100), title: r.title.slice(0, 120), servings: r.servings }]
      : []
  );
}

/**
 * Keeps the link to a saved recipe only if it names one that was sent. With
 * no amount it is 1 serving, which the review form can change; the recipe's
 * own numbers are used either way.
 */
function readRecipeLink(
  raw: { recipeId?: unknown; servings?: unknown },
  saved: SavedRecipeRef[]
): { recipeId: string; recipeServings: number } | Record<string, never> {
  if (typeof raw.recipeId !== 'string' || !saved.some((r) => r.id === raw.recipeId)) {
    return {};
  }
  const servings = Number(raw.servings);
  return {
    recipeId: raw.recipeId,
    recipeServings: Number.isFinite(servings) && servings > 0 ? Math.min(servings, 100) : 1,
  };
}

/** Every word of a saved recipe's name is in the message: "my turkey chili" */
function namesSavedRecipe(input: string, saved: SavedRecipeRef[]): boolean {
  const said = new Set(tokenizeMeaningfulWords(input));
  return saved.some((r) => {
    const words = tokenizeMeaningfulWords(r.title);
    return words.length > 0 && words.every((w) => said.has(w));
  });
}

function tokenizeMeaningfulWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function hasFilenameOverlap(input: string, files: DriveFileItem[]): boolean {
  const inputTokens = new Set(tokenizeMeaningfulWords(input));
  if (inputTokens.size === 0) return false;
  for (const file of files) {
    const fileTokens = tokenizeMeaningfulWords(file.name);
    for (const token of fileTokens) {
      if (inputTokens.has(token)) {
        return true;
      }
    }
  }
  return false;
}

async function selectMatchingDriveRecipes(
  ai: GoogleGenAI,
  model: string,
  userMessage: string,
  candidates: DriveFileItem[]
): Promise<DriveFileItem[]> {
  if (candidates.length === 0) return [];

  const compactCandidates = candidates.slice(0, 80).map((f) => ({
    id: f.id,
    name: f.name,
  }));

  const res = await ai.models.generateContent({
    model,
    contents: JSON.stringify(
      {
        userMessage,
        availableRecipes: compactCandidates,
      },
      null,
      2
    ),
    config: {
      systemInstruction:
        'You match a user food-logging message to saved recipe files in their Google Drive. Return matchedFileIds containing ONLY the file ID(s) (at most 2) that the user is clearly referencing (e.g., "my pizza sauce recipe", "1/3 of my chili", "pizza sauce" matching "Keto Pizza Sauce"). If the user is talking about a generic or store-bought food not clearly referencing any file in availableRecipes, return an empty array [].',
      responseMimeType: 'application/json',
      responseSchema: RECIPE_MATCH_SCHEMA,
      temperature: 0,
    },
  });

  if (!res.text) return [];
  const parsed = JSON.parse(res.text) as { matchedFileIds?: string[] };
  if (!Array.isArray(parsed.matchedFileIds) || parsed.matchedFileIds.length === 0) {
    return [];
  }

  const byId = new Map(candidates.map((f) => [f.id, f]));
  const matched: DriveFileItem[] = [];
  for (const id of parsed.matchedFileIds.slice(0, 2)) {
    const found = byId.get(id);
    if (found) matched.push(found);
  }
  return matched;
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

  let body: ParseFoodRequestBody;
  try {
    body = (await request.json()) as ParseFoodRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const input = typeof body.input === 'string' ? body.input.trim() : '';
  const savedRecipes = readSavedRecipes(body.savedRecipes);
  const recipesFolderId =
    typeof body.recipesFolderId === 'string' ? body.recipesFolderId.trim() : '';

  const rawImages = Array.isArray(body.images)
    ? body.images.slice(0, MAX_IMAGES)
    : [];
  const rawDriveFiles = Array.isArray(body.driveFiles)
    ? body.driveFiles.slice(0, MAX_DRIVE_FILES)
    : [];

  const validImages = rawImages.filter(
    (img): img is { mimeType: string; data: string; name?: string } =>
      typeof img?.data === 'string' &&
      img.data.length > 0 &&
      typeof img?.mimeType === 'string' &&
      ALLOWED_IMAGE_MIMES.has(img.mimeType.toLowerCase())
  );

  const validDriveFiles = rawDriveFiles.filter(
    (f): f is { id: string; name: string; mimeType: string } =>
      typeof f?.id === 'string' &&
      f.id.length > 0 &&
      typeof f?.mimeType === 'string' &&
      f.mimeType.length > 0 &&
      typeof f?.name === 'string'
  );

  if (!input && validImages.length === 0 && validDriveFiles.length === 0) {
    return NextResponse.json(
      {
        error:
          'Please enter a meal, attach a photo, or select a Google Drive Doc/PDF.',
      },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const ai = new GoogleGenAI({ apiKey });

  // Fetch explicitly attached Drive files OR auto-discover matching recipes from Drive
  const drivePayloads: DriveFileGeminiPayload[] = [];
  const matchedDriveFiles: MatchedDriveFile[] = [];
  let refreshedDriveSession: AuthSession | null = null;

  if (validDriveFiles.length > 0) {
    const existingDrive = await getDriveSessionFromCookies();
    let activeDrive: AuthSession;
    let alreadyRefreshed = false;

    try {
      const valid = await ensureValidSession(existingDrive);
      activeDrive = valid.session;
      alreadyRefreshed = valid.refreshed;
      if (valid.refreshed) refreshedDriveSession = valid.session;
    } catch (error) {
      const response = NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : 'Google Drive session expired. Please reconnect Google Drive.',
          code: 'DRIVE_AUTH_EXPIRED',
        },
        { status: 401 }
      );
      if (existingDrive) clearDriveSessionCookie(response);
      return response;
    }

    for (const df of validDriveFiles) {
      try {
        const payload = await fetchDriveFileForGemini(activeDrive.accessToken, df);
        drivePayloads.push(payload);
      } catch (error) {
        if (
          error instanceof GoogleDriveApiError &&
          error.status === 401 &&
          !alreadyRefreshed &&
          activeDrive.refreshToken
        ) {
          try {
            const refreshed = await refreshGoogleSession(activeDrive);
            activeDrive = refreshed;
            alreadyRefreshed = true;
            refreshedDriveSession = refreshed;
            const payload = await fetchDriveFileForGemini(
              activeDrive.accessToken,
              df
            );
            drivePayloads.push(payload);
            continue;
          } catch (refreshError) {
            const response = NextResponse.json(
              {
                error:
                  refreshError instanceof GoogleAuthExpiredError
                    ? refreshError.message
                    : 'Google Drive session expired. Please reconnect.',
                code: 'DRIVE_AUTH_EXPIRED',
              },
              { status: 401 }
            );
            clearDriveSessionCookie(response);
            return response;
          }
        }

        if (error instanceof GoogleDriveApiError) {
          const response = NextResponse.json(
            {
              error: error.message,
              code:
                error.status === 401
                  ? 'DRIVE_AUTH_EXPIRED'
                  : 'GOOGLE_DRIVE_ERROR',
            },
            { status: error.status }
          );
          if (error.status === 401) clearDriveSessionCookie(response);
          return response;
        }

        throw error;
      }
    }
  } else if (
    // KetoLog's own recipes are checked by name before Drive is searched
    !namesSavedRecipe(input, savedRecipes) &&
    shouldSearchDrive({
      input,
      photoCount: validImages.length,
      attachedFileCount: validDriveFiles.length,
      hasRecipesFolder: Boolean(recipesFolderId),
    })
  ) {
    // Auto-match recipe from Google Drive if user has Drive connected
    const existingDrive = await getDriveSessionFromCookies();

    if (existingDrive) {
      try {
        const valid = await ensureValidSession(existingDrive);
        let activeDrive = valid.session;
        if (valid.refreshed) refreshedDriveSession = valid.session;

        let candidates: DriveFileItem[] = [];
        try {
          if (recipesFolderId) {
            candidates = await listDriveRecipeFiles(activeDrive.accessToken, {
              folderId: recipesFolderId,
              includeSubfolders: true,
              pageSize: 80,
            });
          } else {
            // No recipes folder configured: search across Drive using meaningful words or recent Docs/PDFs
            const tokens = tokenizeMeaningfulWords(input);
            if (tokens.length > 0) {
              const seen = new Map<string, DriveFileItem>();
              for (const token of tokens.slice(0, 3)) {
                const found = await listDriveRecipeFiles(activeDrive.accessToken, {
                  searchQuery: token,
                  pageSize: 20,
                });
                for (const f of found) seen.set(f.id, f);
              }
              candidates = Array.from(seen.values());
            }
            if (candidates.length === 0) {
              candidates = await listDriveRecipeFiles(activeDrive.accessToken, {
                pageSize: 40,
              });
            }
          }
        } catch (listErr) {
          if (
            listErr instanceof GoogleDriveApiError &&
            listErr.status === 401 &&
            !valid.refreshed &&
            activeDrive.refreshToken
          ) {
            activeDrive = await refreshGoogleSession(activeDrive);
            refreshedDriveSession = activeDrive;
            candidates = await listDriveRecipeFiles(activeDrive.accessToken, {
              folderId: recipesFolderId || undefined,
              includeSubfolders: Boolean(recipesFolderId),
              pageSize: recipesFolderId ? 80 : 40,
            });
          } else {
            throw listErr;
          }
        }

        const shouldRunMatcher =
          candidates.length > 0 &&
          (hasRecipeCue(input) || hasFilenameOverlap(input, candidates));

        if (shouldRunMatcher) {
          const matchedFiles = await selectMatchingDriveRecipes(
            ai,
            model,
            input,
            candidates
          );

          for (const mf of matchedFiles) {
            try {
              const payload = await fetchDriveFileForGemini(
                activeDrive.accessToken,
                mf
              );
              drivePayloads.push(payload);
              matchedDriveFiles.push({ id: mf.id, name: mf.name });
            } catch (fetchErr) {
              console.warn('Auto-matched Drive recipe fetch skipped:', fetchErr);
            }
          }
        }
      } catch (autoErr) {
        // Never fail normal text parsing if optional Drive auto-discovery fails
        console.warn('Optional Drive recipe auto-discovery skipped:', autoErr);
      }
    }
  }

  const currentLocalTime =
    typeof body.currentLocalTime === 'string' && body.currentLocalTime.trim()
      ? body.currentLocalTime.trim()
      : new Date().toISOString();
  const timeZone =
    typeof body.timeZone === 'string' && body.timeZone.trim()
      ? body.timeZone.trim()
      : 'UTC';
  const recentLogs = Array.isArray(body.recentLogs) ? body.recentLogs : [];

  const compactRecentLogs = recentLogs.slice(0, 50).map((entry) => ({
    foodDisplayName: entry.foodDisplayName,
    timestamp: entry.timestamp,
    mealType: entry.mealType,
    calories: entry.calories,
    totalFatGrams: entry.totalFatGrams,
    proteinGrams: entry.proteinGrams,
    totalCarbsGrams: entry.totalCarbsGrams,
    dietaryFiberGrams: entry.dietaryFiberGrams,
    sugarAlcoholsGrams: entry.sugarAlcoholsGrams,
    netCarbsGrams: entry.netCarbsGrams,
  }));

  const attachedDocuments = drivePayloads
    .filter((p): p is { kind: 'text'; name: string; text: string } => p.kind === 'text')
    .map((p) => ({ fileName: p.name, content: p.text }));

  try {
    const userPrompt = JSON.stringify(
      {
        currentLocalTime,
        timeZone,
        recentLogs: compactRecentLogs,
        userMessage:
          input ||
          'Analyze the attached photo(s) and/or recipe document(s) and extract the food item(s) and keto macros to log.',
        ...(attachedDocuments.length > 0 ? { attachedDocuments } : {}),
        ...(savedRecipes.length > 0 ? { savedRecipes } : {}),
      },
      null,
      2
    );

    const parts: Part[] = [{ text: userPrompt }];

    for (const img of validImages) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType.toLowerCase(),
          data: img.data,
        },
      });
    }

    for (const dp of drivePayloads) {
      if (dp.kind === 'inlineData') {
        parts.push({
          inlineData: {
            mimeType: dp.mimeType,
            data: dp.data,
          },
        });
      }
    }

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        tools: [{ googleSearch: {} }],
        responseMimeType: 'application/json',
        responseSchema: FOOD_PARSER_RESPONSE_SCHEMA,
        temperature: 0.2,
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return NextResponse.json(
        { error: 'Gemini returned an empty response.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      items?: Array<Partial<ParsedFoodItem> & { servings?: unknown }>;
    };
    if (!parsed || !Array.isArray(parsed.items)) {
      return NextResponse.json(
        { error: 'Gemini response did not match expected items schema.' },
        { status: 502 }
      );
    }

    const items = parsed.items.map((item) => ({
      ...sanitizeParsedFoodItem(item),
      ...readRecipeLink(item, savedRecipes),
    }));

    const nextRes = NextResponse.json({
      items,
      model,
      ...(matchedDriveFiles.length > 0 ? { matchedDriveFiles } : {}),
    });
    if (refreshedDriveSession) {
      setDriveSessionCookie(nextRes, refreshedDriveSession);
    }
    return nextRes;
  } catch (error) {
    console.error('Gemini parse-food error:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to parse food with Gemini.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
