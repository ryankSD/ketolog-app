import { NextResponse } from 'next/server';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  isGoogleOAuthConfigured,
} from '@/lib/google-oauth';
import {
  clearDriveSessionCookie,
  clearSessionCookie,
  getDriveSessionFromCookies,
  getSessionFromCookies,
  setDriveSessionCookie,
  setSessionCookie,
  type AuthSession,
} from '@/lib/session';
import type { AuthStatusResponse } from '@/lib/types';

export async function GET() {
  const configured = isGoogleOAuthConfigured();

  if (!configured) {
    const body: AuthStatusResponse = {
      authenticated: false,
      configured: false,
      expired: false,
      driveConnected: false,
      driveExpired: false,
    };
    return NextResponse.json(body);
  }

  const [existingHealth, existingDrive] = await Promise.all([
    getSessionFromCookies(),
    getDriveSessionFromCookies(),
  ]);

  let authenticated = false;
  let expired = false;
  let expiresAt: number | undefined;
  let updatedHealth: AuthSession | null = null;
  let shouldClearHealth = false;

  if (existingHealth) {
    try {
      const { session, refreshed } = await ensureValidSession(existingHealth);
      authenticated = true;
      expiresAt = session.expiresAt;
      if (refreshed) updatedHealth = session;
    } catch (error) {
      if (error instanceof GoogleAuthExpiredError) {
        expired = true;
        shouldClearHealth = true;
      }
    }
  }

  let driveConnected = false;
  let driveExpired = false;
  let updatedDrive: AuthSession | null = null;
  let shouldClearDrive = false;

  if (existingDrive) {
    try {
      const { session, refreshed } = await ensureValidSession(existingDrive);
      driveConnected = true;
      if (refreshed) updatedDrive = session;
    } catch (error) {
      if (error instanceof GoogleAuthExpiredError) {
        driveExpired = true;
        shouldClearDrive = true;
      }
    }
  }

  const body: AuthStatusResponse = {
    authenticated,
    configured: true,
    expired,
    ...(expiresAt ? { expiresAt } : {}),
    driveConnected,
    driveExpired,
  };

  const response = NextResponse.json(body);
  if (updatedHealth) setSessionCookie(response, updatedHealth);
  if (shouldClearHealth) clearSessionCookie(response);
  if (updatedDrive) setDriveSessionCookie(response, updatedDrive);
  if (shouldClearDrive) clearDriveSessionCookie(response);

  return response;
}
