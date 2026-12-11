import { NextResponse } from 'next/server';
import { GoogleDriveApiError } from './google-drive';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  refreshGoogleSession,
} from './google-oauth';
import {
  clearDriveSessionCookie,
  getDriveSessionFromCookies,
  setDriveSessionCookie,
  type AuthSession,
} from './session';

export async function withDriveSession<T>(
  operation: (accessToken: string) => Promise<T>
): Promise<NextResponse> {
  const existingSession = await getDriveSessionFromCookies();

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
    const result = await operation(activeSession.accessToken);
    const response = NextResponse.json(result);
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
        const retryResult = await operation(refreshed.accessToken);
        const response = NextResponse.json(retryResult);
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

    console.error('Drive workspace route error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Unexpected Google Drive error.',
      },
      { status: 500 }
    );
  }
}
