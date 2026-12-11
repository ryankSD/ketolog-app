import { withDriveSession } from '@/lib/drive-route-helper';
import {
  findHistorySpreadsheet,
  readDailyHistoryRows,
} from '@/lib/google-sheets';

export async function GET() {
  return withDriveSession(async (accessToken) => {
    const sheet = await findHistorySpreadsheet(accessToken);
    if (!sheet) {
      return {
        exists: false,
        rows: [],
      };
    }

    const rows = await readDailyHistoryRows(accessToken, sheet.id);
    return {
      exists: true,
      spreadsheetId: sheet.id,
      spreadsheetUrl:
        sheet.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${sheet.id}/edit`,
      rows,
    };
  });
}
