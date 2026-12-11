import { NextRequest, NextResponse } from 'next/server';
import {
  clearDriveSessionCookie,
  clearOAuthStateCookie,
  clearSessionCookie,
} from '@/lib/session';

export async function POST(request: NextRequest) {
  const service = request.nextUrl.searchParams.get('service');
  const response = NextResponse.json({ ok: true });

  if (service === 'drive') {
    clearDriveSessionCookie(response);
  } else if (service === 'health') {
    clearSessionCookie(response);
  } else {
    clearSessionCookie(response);
    clearDriveSessionCookie(response);
  }

  clearOAuthStateCookie(response);
  return response;
}
