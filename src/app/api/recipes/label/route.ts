import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  getOpenedPages,
  readLabel,
  readLabelValues,
  UNNAMED_LABEL,
} from '@/lib/label';
import { requireSignIn } from '@/lib/require-sign-in';

export const maxDuration = 60;

/** Leaves time to answer before the server's own limit */
const SEARCH_TIMEOUT_MS = 50_000;

const amount: Schema = { type: Type.NUMBER, nullable: true };

const LABEL_FIELDS: Record<string, Schema> = {
  found: { type: Type.BOOLEAN },
  productName: { type: Type.STRING },
  brand: { type: Type.STRING },
  servingGrams: amount,
  calories: amount,
  fatGrams: amount,
  proteinGrams: amount,
  totalCarbsGrams: amount,
  fiberGrams: amount,
  sugarAlcoholsGrams: amount,
  sourceUrl: { type: Type.STRING },
};

const LABEL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: LABEL_FIELDS,
  required: Object.keys(LABEL_FIELDS),
};

const SYSTEM_INSTRUCTION = `You find the Nutrition Facts label of one food product. Follow these rules strictly:
1. ALWAYS use Google Search, then open the page you copy from. Prefer the maker's own page, then a large grocery store. Open at most 3 pages.
2. Copy the numbers for one serving exactly as the page shows them. NEVER estimate, calculate or recall a number. Use null for any number the page does not show.
3. servingGrams is the serving's weight in grams as printed on the label.
4. If no brand is named, choose the most widely sold US brand of that food and give its name in brand.
5. Use 0 for fiber or sugar alcohols only if the label shows 0, or the whole label is shown and does not list them. Copy "less than 1g" as 0 for fiber and 1 for carbohydrate.
6. If you can't find a real label, set found to false.
7. sourceUrl is the page you copied from.`;

const PHOTO_INSTRUCTION = `You copy the Nutrition Facts label in a photo. Follow these rules strictly:
1. Copy the numbers for one serving exactly as printed. NEVER estimate or recall a number. Use null for any you can't read.
2. servingGrams is the serving's weight in grams as printed.
3. Use 0 for fiber or sugar alcohols if the label doesn't list them. Copy "less than 1g" as 0 for fiber and 1 for carbohydrate.
4. productName and brand are from the package if they show. Otherwise productName is "${UNNAMED_LABEL}" and brand is empty.
5. If there is no readable label, set found to false. Leave sourceUrl empty.`;

/** Gemini records Google's redirect links. This finds where one leads. */
async function followRedirect(link: string): Promise<string> {
  if (!link.startsWith('https://vertexaisearch.cloud.google.com/')) return link;
  try {
    const res = await fetch(link, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    const target = res.headers.get('location');
    return target?.startsWith('https://') ? target : link;
  } catch {
    return link;
  }
}

/** Finds a packaged food's label on the web. `food` is null if there is none. */
export async function GET(request: NextRequest) {
  const refusal = await requireSignIn();
  if (refusal) return refusal;

  const name = (request.nextUrl.searchParams.get('q') ?? '')
    .trim()
    .slice(0, 100);
  if (!name) return NextResponse.json({ food: null });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      contents: `Find the Nutrition Facts label for: ${name}`,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        // Opening pages is what leaves a record that a page was really read
        tools: [{ googleSearch: {} }, { urlContext: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        httpOptions: { timeout: SEARCH_TIMEOUT_MS },
        responseMimeType: 'application/json',
        responseSchema: LABEL_SCHEMA,
        temperature: 0,
      },
    });
    const opened = getOpenedPages(
      response.candidates?.[0]?.urlContextMetadata?.urlMetadata
    );
    const pages = await Promise.all(opened.map(followRedirect));
    return NextResponse.json({
      food: readLabel(JSON.parse(response.text ?? 'null'), pages),
    });
  } catch (error) {
    console.error('Label search error:', error);
    return NextResponse.json(
      { error: 'The label search didn’t work. Try again.' },
      { status: 502 }
    );
  }
}

/** Reads a photographed label. `label` is null if it can't be read. */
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

  let body: { mimeType?: unknown; data?: unknown } | null;
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }
  const { mimeType, data } = body ?? {};
  if (
    typeof data !== 'string' ||
    typeof mimeType !== 'string' ||
    !mimeType.startsWith('image/')
  ) {
    return NextResponse.json({ error: 'Choose a photo.' }, { status: 400 });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      contents: [{ inlineData: { mimeType, data } }],
      config: {
        systemInstruction: PHOTO_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: LABEL_SCHEMA,
        temperature: 0,
      },
    });
    return NextResponse.json({
      label: readLabelValues(JSON.parse(response.text ?? 'null')),
    });
  } catch (error) {
    console.error('Label photo error:', error);
    return NextResponse.json(
      { error: 'The photo couldn’t be read. Try again.' },
      { status: 502 }
    );
  }
}
