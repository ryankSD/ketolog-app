import { withDriveSession } from '@/lib/drive-route-helper';
import {
  deleteHistorySpreadsheet,
  ensureHistorySpreadsheet,
  getDriveWorkspaceStatus,
} from '@/lib/google-sheets';

export async function GET() {
  return withDriveSession(async (accessToken) => {
    const status = await getDriveWorkspaceStatus(accessToken);
    return { status };
  });
}

export async function POST() {
  return withDriveSession(async (accessToken) => {
    const sheet = await ensureHistorySpreadsheet(accessToken);
    const status = await getDriveWorkspaceStatus(accessToken);
    return { sheet, status };
  });
}

export async function DELETE() {
  return withDriveSession(async (accessToken) => {
    const result = await deleteHistorySpreadsheet(accessToken);
    const status = await getDriveWorkspaceStatus(accessToken);
    return { ...result, status };
  });
}
