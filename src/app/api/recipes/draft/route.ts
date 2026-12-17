import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { readRecipe } from '@/lib/recipe-book';
import { readDraft } from '@/lib/recipe-draft';
import {
  getIngredientNutrition,
  getNetCarbs,
  getRecipeTotals,
} from '@/lib/recipe-math';
import type { Recipe } from '@/lib/recipe-types';

export const maxDuration = 60;

const DRAFT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    portionsMade: { type: Type.NUMBER },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          name: { type: Type.STRING },
          section: { type: Type.STRING },
          amountText: { type: Type.STRING },
          grams: { type: Type.NUMBER, nullable: true },
          searchTerm: { type: Type.STRING },
        },
        required: ['id', 'name', 'section', 'amountText', 'grams', 'searchTerm'],
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          text: { type: Type.STRING },
        },
        required: ['title', 'text'],
      },
    },
    reply: { type: Type.STRING },
  },
  required: ['title', 'portionsMade', 'ingredients', 'steps', 'reply'],
};

const SYSTEM_INSTRUCTION = `You write keto dinner recipes with one home cook, starting from what they have on hand, and change the recipe as they ask. Follow these rules strictly:
1. Always return the whole recipe, not only what changed.
2. NEVER state calories, carbs, fat, protein or any other nutrition number, in any field. The app works those out from ingredient weights and a food database. netCarbsGrams in currentRecipe comes from that database: use it to decide what to change when asked for fewer carbs, but do not repeat it or predict a new total.
3. When currentRecipe is given, keep the id of every ingredient that stays, and keep its name, amount and grams exactly as they are unless the cook asks for a change that affects them. Use an empty id for a new ingredient.
4. Use the amounts the cook gives. Do not add main ingredients they did not mention unless they ask for ideas; basic seasonings, oil and aromatics are fine.
5. amountText is how a cook would read it, such as "6 oz" or "1½ tbsp". grams is the weight of that amount of the raw, edible food. Convert ounces, spoons, cups, cloves and pieces to grams. Use null only when the amount can't be known.
6. searchTerm finds the plain food in USDA FoodData Central, in its style: main food first, then kind, then state. Examples: "broccoli, raw", "mushrooms, crimini, raw", "peppers, sweet, red, raw", "beef, flank steak, raw", "oil, avocado", "cream, heavy whipping". Use the product name for packaged foods.
7. section groups ingredients under short headings, such as "Main" and "Sauce".
8. steps are in cooking order, each with a short title and one to three sentences, including heat, time and how to tell it is done.
9. portionsMade is how many portions the batch makes. Use 2 unless the cook says otherwise.
10. reply is one or two plain sentences saying what you made or changed.`;

function describeRecipe(recipe: Recipe) {
  return {
    title: recipe.title,
    portionsMade: recipe.portionsMade,
    netCarbsGramsPerPortion: getNetCarbs(getRecipeTotals(recipe).perPortion),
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

interface DraftBody {
  message?: unknown;
  current?: unknown;
  remaining?: { netCarbsGrams?: unknown };
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  let body: DraftBody;
  try {
    body = (await request.json()) as DraftBody;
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

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      contents: JSON.stringify({
        cookSays: message,
        netCarbsGramsLeftToday: body.remaining?.netCarbsGrams ?? null,
        currentRecipe: current ? describeRecipe(current) : null,
      }),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: DRAFT_SCHEMA,
        temperature: 0.4,
      },
    });
    const draft = readDraft(JSON.parse(response.text ?? 'null'));
    if (!draft) {
      return NextResponse.json(
        { error: 'No recipe came back. Try saying it another way.' },
        { status: 502 }
      );
    }
    return NextResponse.json(draft);
  } catch (error) {
    console.error('Recipe draft error:', error);
    return NextResponse.json(
      { error: 'Gemini could not write the recipe. Try again.' },
      { status: 502 }
    );
  }
}
