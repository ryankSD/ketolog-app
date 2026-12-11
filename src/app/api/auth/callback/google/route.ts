import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import {
  exchangeCodeForTokens,
  getGoogleRedirectUri,
  getRequestOrigin,
} from '@/lib/google-oauth';
import {
  clearOAuthStateCookie,
  OAUTH_STATE_COOKIE_NAME,
  parseOAuthStateCookie,
  setDriveSessionCookie,
  setSessionCookie,
} from '@/lib/session';

export async function GET(request: NextRequest) {
  const origin = getRequestOrigin(request);
  const homeUrl = new URL('/', origin);

  const searchParams = request.nextUrl.searchParams;
  const errorParam = searchParams.get('error');
  if (errorParam) {
    homeUrl.searchParams.set('auth_error', errorParam);
    const res = NextResponse.redirect(homeUrl);
    clearOAuthStateCookie(res);
    return res;
  }

  const code = searchParams.get('code');
  const returnedState = searchParams.get('state');
  const cookieStore = await cookies();
  const parsedState = parseOAuthStateCookie(
    cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value
  );

  if (
    !code ||
    !returnedState ||
    !parsedState ||
    returnedState !== parsedState.state
  ) {
    homeUrl.searchParams.set('auth_error', 'invalid_oauth_state');
    const res = NextResponse.redirect(homeUrl);
    clearOAuthStateCookie(res);
    return res;
  }

  try {
    const redirectUri = getGoogleRedirectUri(request);
    const session = await exchangeCodeForTokens({ code, redirectUri });

    if (parsedState.target === 'drive') {
      homeUrl.searchParams.set('drive_connected', '1');
      const response = NextResponse.redirect(homeUrl);
      setDriveSessionCookie(response, session);
      clearOAuthStateCookie(response);
      return response;
    }

    const response = NextResponse.redirect(homeUrl);
    setSessionCookie(response, session);
    clearOAuthStateCookie(response);
    return response;
  } catch (error) {
    console.error('Google OAuth callback error:', error);
    homeUrl.searchParams.set('auth_error', 'token_exchange_failed');
    const response = NextResponse.redirect(homeUrl);
    clearOAuthStateCookie(response);
    return response;
  }
}
