import { NextRequest, NextResponse } from 'next/server';
import {
  batchDeleteNutritionLogs,
  createNutritionLog,
  GoogleHealthApiError,
  listRecentNutritionLogs,
} from '@/lib/google-health';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  refreshGoogleSession,
} from '@/lib/google-oauth';
import { sanitizeParsedFoodItem } from '@/lib/nutrition';
import {
  clearSessionCookie,
  getSessionFromCookies,
  setSessionCookie,
  type AuthSession,
} from '@/lib/session';
import type { ParsedFoodItem } from '@/lib/types';

async function withGoogleSession<T>(
  operation: (accessToken: string) => Promise<T>
): Promise<NextResponse> {
  const existingSession = await getSessionFromCookies();

  let activeSession: AuthSession;
  let needsCookieUpdate = false;

  try {
    const valid = await ensureValidSession(existingSession);
    activeSession = valid.session;
    needsCookieUpdate = valid.refreshed;
  } catch (error) {
    const response = NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Google session expired. Please reconnect.',
        code: 'GOOGLE_AUTH_EXPIRED',
      },
      { status: 401 }
    );
    if (existingSession) {
      clearSessionCookie(response);
    }
    return response;
  }

  try {
    const result = await operation(activeSession.accessToken);
    const response = NextResponse.json(result);
    if (needsCookieUpdate) {
      setSessionCookie(response, activeSession);
    }
    return response;
  } catch (error) {
    // If Google Health returns 401 on a non-refreshed token, attempt one silent refresh
    if (
      error instanceof GoogleHealthApiError &&
      error.status === 401 &&
      !needsCookieUpdate &&
      activeSession.refreshToken
    ) {
      try {
        const refreshed = await refreshGoogleSession(activeSession);
        const retryResult = await operation(refreshed.accessToken);
        const response = NextResponse.json(retryResult);
        setSessionCookie(response, refreshed);
        return response;
      } catch (refreshError) {
        const response = NextResponse.json(
          {
            error:
              refreshError instanceof GoogleAuthExpiredError
                ? refreshError.message
                : 'Google session expired. Please reconnect.',
            code: 'GOOGLE_AUTH_EXPIRED',
          },
          { status: 401 }
        );
        clearSessionCookie(response);
        return response;
      }
    }

    if (error instanceof GoogleHealthApiError) {
      const response = NextResponse.json(
        {
          error: error.message,
          code: error.status === 401 ? 'GOOGLE_AUTH_EXPIRED' : 'GOOGLE_HEALTH_ERROR',
          details: error.details,
        },
        { status: error.status }
      );
      if (error.status === 401) {
        clearSessionCookie(response);
      }
      return response;
    }

    console.error('Nutrition API unexpected error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unexpected error communicating with Google Health API.',
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return withGoogleSession(async (accessToken) => {
    const entries = await listRecentNutritionLogs(accessToken);
    return { entries };
  });
}

interface PostNutritionBody {
  item?: Partial<ParsedFoodItem>;
  items?: Partial<ParsedFoodItem>[];
}

export async function POST(request: NextRequest) {
  let body: PostNutritionBody;
  try {
    body = (await request.json()) as PostNutritionBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawItems = Array.isArray(body.items)
    ? body.items
    : body.item
      ? [body.item]
      : [];

  if (rawItems.length === 0) {
    return NextResponse.json(
      { error: 'Request must provide `item` or a non-empty `items` array.' },
      { status: 400 }
    );
  }

  const sanitizedItems = rawItems.map((raw) => sanitizeParsedFoodItem(raw));

  return withGoogleSession(async (accessToken) => {
    const created = [];
    for (const item of sanitizedItems) {
      const entry = await createNutritionLog(accessToken, item);
      created.push(entry);
    }
    return { entries: created, entry: created[0] };
  });
}

interface PutNutritionBody {
  name?: string;
  item?: Partial<ParsedFoodItem>;
}

/**
 * Edit an anonymous nutrition log entry.
 * Per GOOGLE_HEALTH_API_SPEC.md:
 * Anonymous food logs cannot be edited in place; implement as `batchDelete`
 * on the old entry followed by `POST` with the updated payload.
 */
export async function PUT(request: NextRequest) {
  let body: PutNutritionBody;
  try {
    body = (await request.json()) as PutNutritionBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const oldName = typeof body.name === 'string' ? body.name.trim() : '';
  if (!oldName || !body.item) {
    return NextResponse.json(
      { error: 'PUT requires `name` (existing dataPoint resource name) and `item`.' },
      { status: 400 }
    );
  }

  const sanitized = sanitizeParsedFoodItem(body.item);

  return withGoogleSession(async (accessToken) => {
    await batchDeleteNutritionLogs(accessToken, [oldName]);
    const entry = await createNutritionLog(accessToken, sanitized);
    return { entry, deletedName: oldName };
  });
}

interface DeleteNutritionBody {
  name?: string;
  names?: string[];
}

export async function DELETE(request: NextRequest) {
  const queryName = request.nextUrl.searchParams.get('name');
  let names: string[] = [];

  if (queryName) {
    names = [queryName];
  } else {
    try {
      const body = (await request.json()) as DeleteNutritionBody;
      if (Array.isArray(body.names)) {
        names = body.names.filter((n): n is string => typeof n === 'string');
      } else if (typeof body.name === 'string') {
        names = [body.name];
      }
    } catch {
      return NextResponse.json(
        { error: 'DELETE requires `name` query param or JSON body `{ name }` / `{ names }`.' },
        { status: 400 }
      );
    }
  }

  if (names.length === 0) {
    return NextResponse.json(
      { error: 'At least one dataPoint resource `name` is required.' },
      { status: 400 }
    );
  }

  return withGoogleSession(async (accessToken) => {
    const operation = await batchDeleteNutritionLogs(accessToken, names);
    return { deletedNames: names, operation };
  });
}
