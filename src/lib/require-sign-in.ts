import { NextResponse } from 'next/server';
import { ensureValidSession, GoogleAuthExpiredError } from './google-oauth';
import {
  getDriveSessionFromCookies,
  getSessionFromCookies,
  saveSessionCookie,
} from './session';

const SIGN_INS = [
  { target: 'health', read: getSessionFromCookies },
  { target: 'drive', read: getDriveSessionFromCookies },
] as const;

/**
 * Keeps strangers from using the owner's AI and food database keys: the site
 * is public. Either Google sign-in will do, and Google lets only the app's
 * test users sign in. Returns the refusal to send, or null to go ahead.
 */
export async function requireSignIn(): Promise<NextResponse | null> {
  let isGoogleDown = false;
  for (const { target, read } of SIGN_INS) {
    const existing = await read();
    if (!existing) continue;
    try {
      const { session, refreshed } = await ensureValidSession(existing);
      if (refreshed) await saveSessionCookie(target, session);
      return null;
    } catch (error) {
      if (!(error instanceof GoogleAuthExpiredError)) isGoogleDown = true;
    }
  }
  return isGoogleDown
    ? NextResponse.json(
        { error: 'Couldn’t check your Google sign-in. Try again.' },
        { status: 503 }
      )
    : NextResponse.json(
        { error: 'Connect your Google account to use this.', code: 'SIGN_IN_REQUIRED' },
        { status: 401 }
      );
}
