import { useCallback, useEffect, useState } from 'react';
import * as api from '@/lib/api-client';
import type { DriveWorkspaceStatus } from '@/lib/types';

interface DriveWorkspaceOptions {
  /** Checks the workspace each time this becomes true. */
  enabled: boolean;
  onBackUp: () => Promise<boolean>;
  onRestore: () => Promise<boolean>;
  onExpired: () => void;
}

/** The KetoLog folder in Drive: settings backup and the history spreadsheet. */
export function useDriveWorkspace({
  enabled,
  onBackUp,
  onRestore,
  onExpired,
}: DriveWorkspaceOptions) {
  const [status, setStatus] = useState<DriveWorkspaceStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<'backup' | 'restore' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await api.getDriveWorkspace();
    setLoading(false);
    if (result.ok) {
      if (result.data) setStatus(result.data);
    } else if (api.isDriveAuthExpired(result)) {
      onExpired();
    }
  }, [onExpired]);

  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const begin = (action: 'backup' | 'restore' | 'delete') => {
    setBusy(action);
    setError(null);
    setNotice(null);
  };

  const backUp = async () => {
    begin('backup');
    const ok = await onBackUp();
    setBusy(null);
    if (ok) {
      setNotice('Settings & favorites backed up to KetoLog/ketolog-config.json.');
      void load();
    } else {
      setError(
        'Could not write backup. Reconnect Google Drive if you recently added the drive.file scope.'
      );
    }
  };

  const restore = async () => {
    begin('restore');
    const ok = await onRestore();
    setBusy(null);
    if (ok) {
      setNotice('Restored settings & favorites from Google Drive backup.');
    } else {
      setError('No KetoLog backup file found in Google Drive yet.');
    }
  };

  /** Moves the history sheet to Drive's trash. Resolves true when it worked. */
  const deleteSheet = async (): Promise<boolean> => {
    begin('delete');
    const result = await api.deleteHistorySheet();
    setBusy(null);

    if (!result.ok) {
      if (result.status === 401) {
        onExpired();
      } else {
        setError(
          api.describeFailure(
            result,
            'Could not delete spreadsheet',
            'Network error while deleting KetoLog History.'
          )
        );
      }
      return false;
    }

    if (result.data) setStatus(result.data);
    setNotice(
      'KetoLog History moved to Google Drive Trash. A fresh sheet will be created automatically on your next sync.'
    );
    return true;
  };

  return { status, loading, busy, notice, error, backUp, restore, deleteSheet };
}
