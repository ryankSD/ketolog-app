import { GoogleGenAI, Type, type Schema } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import type {
  DailySummaryRow,
  DailyTargets,
  InsightMetricKey,
  InsightsAskResponse,
} from '@/lib/types';

export const maxDuration = 60;

const VALID_METRICS: InsightMetricKey[] = [
  'weightLb',
  'bodyFatPct',
  'netCarbsGrams',
  'caloriesIn',
  'caloriesBurned',
  'calorieDeficit',
  'fatGrams',
  'proteinGrams',
  'hydrationOz',
  'steps',
  'sleepHours',
  'restingHeartRate',
];

const INSIGHTS_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description:
        'Clear, grounded plain-text/concise analysis citing exact dates and numbers from the dataset.',
    },
    keyFindings: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 crisp bullet takeaways backed by numbers.',
    },
    suggestedOverlay: {
      type: Type.OBJECT,
      properties: {
        metrics: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
            enum: VALID_METRICS,
          },
        },
        days: { type: Type.NUMBER },
        reason: { type: Type.STRING },
      },
      required: ['metrics', 'days', 'reason'],
    },
  },
  required: ['answer', 'keyFindings'],
};

interface AskRequestBody {
  question?: string;
  rows?: DailySummaryRow[];
  targets?: DailyTargets;
}

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  let body: AskRequestBody;
  try {
    body = (await request.json()) as AskRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  const rows = Array.isArray(body.rows) ? body.rows.slice(-180) : [];

  if (!question) {
    return NextResponse.json(
      { error: 'Please enter a question about your trends.' },
      { status: 400 }
    );
  }

  if (rows.length === 0) {
    return NextResponse.json(
      {
        error:
          'No synced history rows yet. Click "Sync Health Data" first to populate your sheet.',
      },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model,
      contents: JSON.stringify(
        {
          userTargets: body.targets || null,
          rowCount: rows.length,
          dailyHistory: rows,
          userQuestion: question,
        },
        null,
        2
      ),
      config: {
        systemInstruction: `You are a keto nutrition & health data analyst inside KetoLog.
Analyze ONLY the provided dailyHistory dataset (which includes exact Net Carbs, Calories In/Burned/Deficit, Weight in lb, Body Fat %, Hydration in oz, Steps, Sleep hours, Resting HR, and any user Notes).
Rules:
1. Cite specific dates, averages, and real numbers from dailyHistory. Never fabricate values for missing/null days.
2. Distinguish between short-term water-weight fluctuations (common on keto after higher-carb or high-sodium/poor-sleep days) and multi-day fat-loss trends.
3. If data is sparse or a requested metric is mostly null (e.g., sleep or body fat hasn't synced yet), say so clearly and still share what the available metrics show.
4. Keep the answer concise, practical, and easy to read on a phone.
5. Whenever a visual comparison helps illustrate your answer, include suggestedOverlay with 2-4 relevant metrics from the enum (that actually have non-null data in dailyHistory) and an appropriate days window (7, 14, 30, or 90).`,
        responseMimeType: 'application/json',
        responseSchema: INSIGHTS_RESPONSE_SCHEMA,
        temperature: 0.3,
      },
    });

    if (!response.text) {
      return NextResponse.json(
        { error: 'Gemini returned an empty response.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(response.text) as InsightsAskResponse;
    return NextResponse.json({
      answer: parsed.answer || '',
      keyFindings: Array.isArray(parsed.keyFindings) ? parsed.keyFindings : [],
      ...(parsed.suggestedOverlay
        ? { suggestedOverlay: parsed.suggestedOverlay }
        : {}),
      model,
    });
  } catch (error) {
    console.error('Insights ask error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to generate insights with Gemini.',
      },
      { status: 502 }
    );
  }
}
