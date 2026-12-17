import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { readLabel } from '@/lib/label';

export const maxDuration = 60;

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
1. ALWAYS use Google Search. Prefer the maker's own page, then a large grocery store.
2. Copy the numbers for one serving exactly as the page shows them. NEVER estimate, calculate or recall a number. Use null for any number the page does not show.
3. servingGrams is the serving's weight in grams as printed on the label.
4. If no brand is named, choose the most widely sold US brand of that food and give its name in brand.
5. Use 0 for fiber or sugar alcohols only if the label shows 0, or the whole label is shown and does not list them.
6. If you can't find a real label, set found to false.
7. sourceUrl is the page you copied from.`;

/** Finds a packaged food's label on the web. `food` is null if there is none. */
export async function GET(request: NextRequest) {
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
        tools: [{ googleSearch: {} }],
        responseMimeType: 'application/json',
        responseSchema: LABEL_SCHEMA,
        temperature: 0,
      },
    });
    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const pages = chunks.flatMap(({ web }) =>
      web?.uri ? [{ uri: web.uri, title: web.title ?? '' }] : []
    );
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
