import { NextRequest, NextResponse } from 'next/server';
import { requireSignIn } from '@/lib/require-sign-in';
import { searchFoods, UsdaError } from '@/lib/usda';

export async function GET(request: NextRequest) {
  const refusal = await requireSignIn();
  if (refusal) return refusal;

  const query = (request.nextUrl.searchParams.get('q') ?? '')
    .trim()
    .slice(0, 100);
  if (!query) return NextResponse.json({ foods: [] });

  const apiKey = process.env.USDA_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'USDA_API_KEY is not configured on the server.' },
      { status: 500 }
    );
  }

  try {
    return NextResponse.json({ foods: await searchFoods(apiKey, query) });
  } catch (error) {
    const isKnown = error instanceof UsdaError;
    if (!isKnown) console.error('USDA search error:', error);
    return NextResponse.json(
      {
        error: isKnown
          ? error.message
          : 'The USDA food database could not be reached.',
      },
      { status: isKnown ? error.status : 502 }
    );
  }
}
