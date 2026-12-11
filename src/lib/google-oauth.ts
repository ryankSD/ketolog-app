import type { NextRequest } from 'next/server';
import type { AuthSession } from './session';

export const GOOGLE_HEALTH_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.nutrition.readonly',
  'https://www.googleapis.com/auth/googlehealth.nutrition.writeonly',
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
] as const;

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
] as const;

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const EXPIRY_BUFFER_MS = 60 * 1000;

export class GoogleAuthExpiredError extends Error {
  readonly code = 'GOOGLE_AUTH_EXPIRED';

  constructor(message = 'Google session expired. Please reconnect your Google account.') {
    super(message);
    this.name = 'GoogleAuthExpiredError';
  }
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.SESSION_SECRET
  );
}

export function getRequestOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedHost) {
    const proto = forwardedProto || 'https';
    return `${proto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export function getGoogleRedirectUri(request: NextRequest): string {
  return `${getRequestOrigin(request)}/api/auth/callback/google`;
}

/**
 * Builds the Google OAuth 2.0 authorization URL.
 * Per GOOGLE_HEALTH_API_SPEC.md:
 * NEVER include `include_granted_scopes=true` (mixing legacy Google Fit scopes
 * causes 403 errors on the Health API v4 data plane).
 */
export function buildGoogleAuthUrl(params: {
  redirectUri: string;
  state: string;
  scopes?: readonly string[];
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID environment variable is not configured.');
  }

  const scopes = params.scopes ?? GOOGLE_HEALTH_SCOPES;
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', scopes.join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', params.state);

  return url.toString();
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

export async function exchangeCodeForTokens(params: {
  code: string;
  redirectUri: string;
}): Promise<AuthSession> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth client credentials are not configured.');
  }

  const body = new URLSearchParams({
    code: params.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });

  const data = (await res.json()) as GoogleTokenResponse;

  if (!res.ok || !data.access_token) {
    const detail = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Failed to exchange OAuth code: ${detail}`);
  }

  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + expiresInSec * 1000,
    scope: data.scope,
  };
}

export async function refreshGoogleSession(
  session: AuthSession
): Promise<AuthSession> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth client credentials are not configured.');
  }

  if (!session.refreshToken) {
    throw new GoogleAuthExpiredError(
      'Missing refresh token. Please reconnect your Google account.'
    );
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: session.refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });

  const data = (await res.json()) as GoogleTokenResponse;

  if (!res.ok || !data.access_token) {
    const detail = data.error_description || data.error || `HTTP ${res.status}`;
    throw new GoogleAuthExpiredError(`Token refresh failed: ${detail}`);
  }

  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || session.refreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    scope: data.scope || session.scope,
  };
}

export async function ensureValidSession(
  session: AuthSession | null
): Promise<{ session: AuthSession; refreshed: boolean }> {
  if (!session) {
    throw new GoogleAuthExpiredError('Not connected to Google Health.');
  }

  if (session.expiresAt - Date.now() > EXPIRY_BUFFER_MS) {
    return { session, refreshed: false };
  }

  const updated = await refreshGoogleSession(session);
  return { session: updated, refreshed: true };
}
