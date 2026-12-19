import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { readRecipe } from '@/lib/recipe-book';
import { requireSignIn } from '@/lib/require-sign-in';
import { readStepUses } from '@/lib/step-links';

export const maxDuration = 60;

/** Leaves time to answer before the server's own limit */
const TIMEOUT_MS = 50_000;

const STEPS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          step: { type: Type.INTEGER },
          uses: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                ingredient: { type: Type.INTEGER },
                amount: { type: Type.STRING },
              },
              required: ['ingredient', 'amount'],
            },
          },
        },
        required: ['step', 'uses'],
      },
    },
  },
  required: ['steps'],
};

const SYSTEM_INSTRUCTION = `You match a recipe's ingredients to its steps, for a kitchen display that shows one step at a time with what the cook has to reach for.
1. Return every step once, by its number, with the numbers of the ingredients the cook adds or uses in that step.
2. Work out what is meant. "The vegetables", "the sauce ingredients", "everything else" and "the rest" mean the ingredients they stand for.
3. List an ingredient in the step where it goes in. Don't list it again in later steps that only cook, return or stir what is already in the pan or set aside.
4. An ingredient used in several steps, such as butter or salt, is listed in each.
5. amount is empty unless the recipe says that the step uses only part of the ingredient. Then it is that part in the recipe's words with the ingredient's name, such as "half the butter" or "1 tbsp olive oil". NEVER work out or guess an amount.
6. A step that uses no ingredient has an empty list.
7. NEVER use a number that isn't in the lists.`;

/** Works out which ingredients each step uses. Changes nothing in the recipe. */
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

  let body: { recipe?: unknown } | null;
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const recipe = readRecipe(body?.recipe);
  if (!recipe || recipe.steps.length === 0 || recipe.ingredients.length === 0) {
    return NextResponse.json(
      { error: 'This recipe has no steps or ingredients to match.' },
      { status: 400 }
    );
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      contents: JSON.stringify({
        title: recipe.title,
        ingredients: recipe.ingredients.map(({ section, line }, i) => ({
          ingredient: i + 1,
          section,
          line,
        })),
        steps: recipe.steps.map(({ title, text }, i) => ({
          step: i + 1,
          title,
          text,
        })),
      }),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: STEPS_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        temperature: 0,
        httpOptions: { timeout: TIMEOUT_MS },
      },
    });
    const uses = readStepUses(JSON.parse(response.text ?? 'null'), recipe);
    if (!uses) {
      return NextResponse.json(
        { error: 'Gemini’s answer couldn’t be used. Try again.' },
        { status: 502 }
      );
    }
    return NextResponse.json({ uses });
  } catch (error) {
    console.error('Step matching error:', error);
    return NextResponse.json(
      { error: 'Gemini didn’t answer. Try again.' },
      { status: 502 }
    );
  }
}
