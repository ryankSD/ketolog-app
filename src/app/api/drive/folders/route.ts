import { NextRequest, NextResponse } from 'next/server';
import { GoogleDriveApiError, listDriveFolders } from '@/lib/google-drive';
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

  try {
    const folders = await listDriveFolders(activeSession.accessToken, q);
    const response = NextResponse.json({ folders });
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
        const folders = await listDriveFolders(refreshed.accessToken, q);
        const response = NextResponse.json({ folders });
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

    console.error('Google Drive folders API error:', error);
    return NextResponse.json(
      { error: 'Unexpected error listing Google Drive folders.' },
      { status: 500 }
    );
  }
}
