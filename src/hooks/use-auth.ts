import { useCallback, useState } from 'react';
import * as api from '@/lib/api-client';
import type { AuthStatusResponse } from '@/lib/types';

const INITIAL_STATUS: AuthStatusResponse = {
  authenticated: false,
  configured: true,
  expired: false,
  driveConnected: false,
  driveExpired: false,
};

const HEALTH_EXPIRED_MESSAGE =
  'Your Google Health connection expired (7-day Testing-mode refresh limit). Tap to reconnect.';

/** Google Health and Google Drive connection state. */
export function useAuth() {
  const [status, setStatus] = useState<AuthStatusResponse>(INITIAL_STATUS);
  const [checked, setChecked] = useState(false);
  const [expiredMessage, setExpiredMessage] = useState<string | null>(null);

  /** Records the first status check. `null` means the check itself failed. */
  const finishCheck = useCallback((next: AuthStatusResponse | null) => {
    if (next) setStatus(next);
    setChecked(true);
  }, []);

  const markHealthExpired = useCallback((message?: string) => {
    setStatus((prev) => ({ ...prev, authenticated: false, expired: true }));
    setExpiredMessage(message || HEALTH_EXPIRED_MESSAGE);
  }, []);

  const clearHealthExpired = useCallback(() => setExpiredMessage(null), []);

  const markDriveExpired = useCallback(() => {
    setStatus((prev) => ({
      ...prev,
      driveConnected: false,
      driveExpired: true,
    }));
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    setStatus((prev) => ({
      ...prev,
      authenticated: false,
      expired: false,
      driveConnected: false,
      driveExpired: false,
    }));
    setExpiredMessage(null);
  }, []);

  const signOutDrive = useCallback(async () => {
    await api.disconnectDrive();
    setStatus((prev) => ({
      ...prev,
      driveConnected: false,
      driveExpired: false,
    }));
  }, []);

  return {
    status,
    checked,
    expiredMessage,
    finishCheck,
    markHealthExpired,
    clearHealthExpired,
    markDriveExpired,
    signOut,
    signOutDrive,
  };
}

export type Auth = ReturnType<typeof useAuth>;
