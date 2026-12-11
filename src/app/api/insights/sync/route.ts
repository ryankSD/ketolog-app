import { NextRequest, NextResponse } from 'next/server';
import { GoogleDriveApiError } from '@/lib/google-drive';
import { GoogleHealthApiError } from '@/lib/google-health';
import { collectHealthDailySummaries } from '@/lib/google-health-metrics';
import {
  ensureValidSession,
  GoogleAuthExpiredError,
  refreshGoogleSession,
} from '@/lib/google-oauth';
import {
  ensureHistorySpreadsheet,
  findHistorySpreadsheet,
  upsertDailySummaryRows,
  type DailySummaryPatch,
} from '@/lib/google-sheets';
import {
  clearDriveSessionCookie,
  clearSessionCookie,
  getDriveSessionFromCookies,
  getSessionFromCookies,
  setDriveSessionCookie,
  setSessionCookie,
  type AuthSession,
} from '@/lib/session';

export const maxDuration = 60;

interface SyncRequestBody {
  days?: number;
  timeZone?: string;
  /** Optional lightweight nutrition-only daily patch from Log tab mutations */
  nutritionPatch?: DailySummaryPatch;
  /** If true, skip creating the spreadsheet if it doesn't exist yet */
  onlyIfExists?: boolean;
}

export async function POST(request: NextRequest) {
  let body: SyncRequestBody = {};
  try {
    body = (await request.json()) as SyncRequestBody;
  } catch {
    body = {};
  }

  // 1. Validate Drive session (required to write to KetoLog History sheet)
  const existingDrive = await getDriveSessionFromCookies();
  let driveSession: AuthSession;
  let driveRefreshed = false;

  try {
    const valid = await ensureValidSession(existingDrive);
    driveSession = valid.session;
    driveRefreshed = valid.refreshed;
  } catch (err) {
    const res = NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Google Drive session expired. Please reconnect Google Drive.',
        code: 'DRIVE_AUTH_EXPIRED',
      },
      { status: 401 }
    );
    if (existingDrive) clearDriveSessionCookie(res);
    return res;
  }

  // Fast path: lightweight nutrition-only upsert after meal log/edit/delete
  if (body.nutritionPatch && body.nutritionPatch.date) {
    try {
      const sheet = body.onlyIfExists
        ? await findHistorySpreadsheet(driveSession.accessToken)
        : await ensureHistorySpreadsheet(driveSession.accessToken);

      if (!sheet) {
        const res = NextResponse.json({ skipped: true, exists: false });
        if (driveRefreshed) setDriveSessionCookie(res, driveSession);
        return res;
      }

      const rows = await upsertDailySummaryRows(
        driveSession.accessToken,
        sheet.id,
        [body.nutritionPatch]
      );
      const res = NextResponse.json({
        synced: true,
        spreadsheetId: sheet.id,
        spreadsheetUrl:
          sheet.webViewLink ||
          `https://docs.google.com/spreadsheets/d/${sheet.id}/edit`,
        rows,
      });
      if (driveRefreshed) setDriveSessionCookie(res, driveSession);
      return res;
    } catch (error) {
      if (error instanceof GoogleDriveApiError) {
        const res = NextResponse.json(
          {
            error: error.message,
            code:
              error.status === 401 ? 'DRIVE_AUTH_EXPIRED' : 'GOOGLE_DRIVE_ERROR',
          },
          { status: error.status }
        );
        if (error.status === 401) clearDriveSessionCookie(res);
        return res;
      }
      return NextResponse.json(
        { error: 'Failed to update nutrition summary in Google Sheet.' },
        { status: 500 }
      );
    }
  }

  // 2. Full sync path: validate Google Health session as well
  const existingHealth = await getSessionFromCookies();
  let healthSession: AuthSession;
  let healthRefreshed = false;

  try {
    const valid = await ensureValidSession(existingHealth);
    healthSession = valid.session;
    healthRefreshed = valid.refreshed;
  } catch (err) {
    const res = NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Google Health session expired. Please reconnect Google Health.',
        code: 'GOOGLE_AUTH_EXPIRED',
      },
      { status: 401 }
    );
    if (existingHealth) clearSessionCookie(res);
    return res;
  }

  const days = typeof body.days === 'number' ? Math.min(30, Math.max(1, body.days)) : 14;
  const timeZone =
    typeof body.timeZone === 'string' && body.timeZone.trim()
      ? body.timeZone.trim()
      : 'UTC';

  // Collect metrics from Google Health API v4 (with one silent refresh retry on 401)
  let collected;
  try {
    collected = await collectHealthDailySummaries(
      healthSession.accessToken,
      days,
      timeZone
    );
  } catch (err) {
    if (
      err instanceof GoogleHealthApiError &&
      err.status === 401 &&
      !healthRefreshed &&
      healthSession.refreshToken
    ) {
      try {
        healthSession = await refreshGoogleSession(healthSession);
        healthRefreshed = true;
        collected = await collectHealthDailySummaries(
          healthSession.accessToken,
          days,
          timeZone
        );
      } catch (refreshErr) {
        const res = NextResponse.json(
          {
            error:
              refreshErr instanceof GoogleAuthExpiredError
                ? refreshErr.message
                : 'Google Health session expired. Please reconnect.',
            code: 'GOOGLE_AUTH_EXPIRED',
          },
          { status: 401 }
        );
        clearSessionCookie(res);
        return res;
      }
    } else if (err instanceof GoogleHealthApiError && err.status === 401) {
      const res = NextResponse.json(
        { error: err.message, code: 'GOOGLE_AUTH_EXPIRED' },
        { status: 401 }
      );
      clearSessionCookie(res);
      return res;
    } else {
      console.error('Insights Health sync error:', err);
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Failed to collect metrics from Google Health.',
        },
        { status: 500 }
      );
    }
  }

  // Upsert into app-governed KetoLog History Google Sheet (with one silent refresh retry on 401)
  try {
    const runSheetSync = async (token: string) => {
      const sheet = await ensureHistorySpreadsheet(token);
      const rows = await upsertDailySummaryRows(token, sheet.id, collected.patches);
      return { sheet, rows };
    };

    let sheetResult;
    try {
      sheetResult = await runSheetSync(driveSession.accessToken);
    } catch (driveErr) {
      if (
        driveErr instanceof GoogleDriveApiError &&
        driveErr.status === 401 &&
        !driveRefreshed &&
        driveSession.refreshToken
      ) {
        driveSession = await refreshGoogleSession(driveSession);
        driveRefreshed = true;
        sheetResult = await runSheetSync(driveSession.accessToken);
      } else {
        throw driveErr;
      }
    }

    const res = NextResponse.json({
      synced: true,
      spreadsheetId: sheetResult.sheet.id,
      spreadsheetUrl:
        sheetResult.sheet.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${sheetResult.sheet.id}/edit`,
      rows: sheetResult.rows,
      updatedDatesCount: collected.patches.length,
      warnings: collected.warnings,
      hasScopeGap: collected.hasScopeGap,
    });

    if (healthRefreshed) setSessionCookie(res, healthSession);
    if (driveRefreshed) setDriveSessionCookie(res, driveSession);
    return res;
  } catch (error) {
    if (error instanceof GoogleDriveApiError) {
      const res = NextResponse.json(
        {
          error: error.message,
          code:
            error.status === 401 ? 'DRIVE_AUTH_EXPIRED' : 'GOOGLE_DRIVE_ERROR',
          details: error.details,
        },
        { status: error.status }
      );
      if (error.status === 401) clearDriveSessionCookie(res);
      return res;
    }

    console.error('Insights Sheets write error:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to sync KetoLog History spreadsheet.',
      },
      { status: 500 }
    );
  }
}
