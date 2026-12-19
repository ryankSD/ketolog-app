import { NextRequest, NextResponse } from 'next/server';
import {
  GoogleDriveApiError,
  listDriveRecipeFiles,
} from '@/lib/google-drive';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  refreshGoogleSession,
} from '@/lib/google-oauth';
import {
  clearDriveSessionCookie,
  getDriveSessionFromCookies,
  setDriveSessionCookie,
  type AuthSession,
} from '@/lib/session';

export async function GET(request: NextRequest) {
  const existingSession = await getDriveSessionFromCookies();
  const q = request.nextUrl.searchParams.get('q') || '';
  const folderId = request.nextUrl.searchParams.get('folderId') || '';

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
            : 'Google Drive session expired. Please reconnect Google Drive.',
        code: 'DRIVE_AUTH_EXPIRED',
      },
      { status: 401 }
    );
    if (existingSession) {
      clearDriveSessionCookie(response);
    }
    return response;
  }

  const listOpts = {
    searchQuery: q,
    folderId: folderId || undefined,
    includeSubfolders: Boolean(folderId),
    // A chosen folder is listed whole, up to 500 files
    ...(folderId ? { pageSize: 100, maxPages: 5 } : {}),
  };

  try {
    const files = await listDriveRecipeFiles(activeSession.accessToken, listOpts);
    const response = NextResponse.json({ files });
    if (needsCookieUpdate) {
      setDriveSessionCookie(response, activeSession);
    }
    return response;
  } catch (error) {
    if (
      error instanceof GoogleDriveApiError &&
      error.status === 401 &&
      !needsCookieUpdate &&
      activeSession.refreshToken
    ) {
      try {
        const refreshed = await refreshGoogleSession(activeSession);
        const files = await listDriveRecipeFiles(refreshed.accessToken, listOpts);
        const response = NextResponse.json({ files });
        setDriveSessionCookie(response, refreshed);
        return response;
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
            error.status === 401 ? 'DRIVE_AUTH_EXPIRED' : 'GOOGLE_DRIVE_ERROR',
          details: error.details,
        },
        { status: error.status }
      );
      if (error.status === 401) {
        clearDriveSessionCookie(response);
      }
      return response;
    }

    console.error('Google Drive files API error:', error);
    return NextResponse.json(
      { error: 'Unexpected error listing Google Drive files.' },
      { status: 500 }
    );
  }
}
