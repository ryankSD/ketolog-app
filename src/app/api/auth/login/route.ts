import { NextRequest, NextResponse } from 'next/server';
import {
  buildGoogleAuthUrl,
  getGoogleRedirectUri,
  getRequestOrigin,
  GOOGLE_DRIVE_SCOPES,
  GOOGLE_HEALTH_SCOPES,
  isGoogleOAuthConfigured,
} from '@/lib/google-oauth';
import {
  generateOAuthState,
  setOAuthStateCookie,
  type OAuthTarget,
} from '@/lib/session';

export async function GET(request: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    const redirectUrl = new URL('/', getRequestOrigin(request));
    redirectUrl.searchParams.set('auth_error', 'oauth_not_configured');
    return NextResponse.redirect(redirectUrl);
  }

  const serviceParam = request.nextUrl.searchParams.get('service');
  const target: OAuthTarget = serviceParam === 'drive' ? 'drive' : 'health';
  const scopes =
    target === 'drive' ? GOOGLE_DRIVE_SCOPES : GOOGLE_HEALTH_SCOPES;

  const state = generateOAuthState();
  const redirectUri = getGoogleRedirectUri(request);
  const authUrl = buildGoogleAuthUrl({ redirectUri, state, scopes });

  const response = NextResponse.redirect(authUrl);
  setOAuthStateCookie(response, state, target);
  return response;
}
