import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'ketolog_session';
export const DRIVE_SESSION_COOKIE_NAME = 'ketolog_drive_session';
export const OAUTH_STATE_COOKIE_NAME = 'ketolog_oauth_state';

export type OAuthTarget = 'health' | 'drive';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const STATE_MAX_AGE_SECONDS = 60 * 10; // 10 minutes

export interface AuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // Unix timestamp in milliseconds
  scope?: string;
}

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error('SESSION_SECRET environment variable is not configured.');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSession(session: AuthSession): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = Buffer.from(JSON.stringify(session), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([iv, authTag, encrypted]).toString('base64url');
}

export function decryptSession(token: string): AuthSession | null {
  try {
    const key = getEncryptionKey();
    const raw = Buffer.from(token, 'base64url');
    if (raw.length <= IV_LENGTH + AUTH_TAG_LENGTH) {
      return null;
    }

    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');

    const parsed = JSON.parse(decrypted) as Partial<AuthSession>;
    if (
      typeof parsed.accessToken !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }

    return {
      accessToken: parsed.accessToken,
      refreshToken:
        typeof parsed.refreshToken === 'string' ? parsed.refreshToken : undefined,
      expiresAt: parsed.expiresAt,
      scope: typeof parsed.scope === 'string' ? parsed.scope : undefined,
    };
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  return decryptSession(raw);
}

export async function getDriveSessionFromCookies(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(DRIVE_SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  return decryptSession(raw);
}

export function setSessionCookie(
  response: NextResponse,
  session: AuthSession
): void {
  const encrypted = encryptSession(session);
  response.cookies.set(SESSION_COOKIE_NAME, encrypted, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function setDriveSessionCookie(
  response: NextResponse,
  session: AuthSession
): void {
  const encrypted = encryptSession(session);
  response.cookies.set(DRIVE_SESSION_COOKIE_NAME, encrypted, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

/** Keeps a refreshed sign-in, whatever response the route goes on to send. */
export async function saveSessionCookie(
  target: OAuthTarget,
  session: AuthSession
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    target === 'drive' ? DRIVE_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME,
    encryptSession(session),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
    }
  );
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function clearDriveSessionCookie(response: NextResponse): void {
  response.cookies.set(DRIVE_SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function setOAuthStateCookie(
  response: NextResponse,
  state: string,
  target: OAuthTarget = 'health'
): void {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, `${target}:${state}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: STATE_MAX_AGE_SECONDS,
  });
}

export function parseOAuthStateCookie(
  raw: string | undefined
): { target: OAuthTarget; state: string } | null {
  if (!raw) return null;
  const idx = raw.indexOf(':');
  if (idx === -1) {
    return { target: 'health', state: raw };
  }
  const target = raw.slice(0, idx);
  const state = raw.slice(idx + 1);
  if ((target !== 'health' && target !== 'drive') || !state) {
    return null;
  }
  return { target, state };
}

export function clearOAuthStateCookie(response: NextResponse): void {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function generateOAuthState(): string {
  return crypto.randomBytes(24).toString('base64url');
}
