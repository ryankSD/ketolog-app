const AUTH_ERROR_MESSAGES: Record<string, string> = {
  oauth_not_configured:
    'Google OAuth environment variables are not configured in .env.local.',
  invalid_oauth_state:
    'OAuth verification failed (state mismatch). Please try connecting again.',
  token_exchange_failed:
    'Could not complete Google sign-in. Verify your OAuth client credentials and redirect URI.',
  access_denied: 'Google sign-in was cancelled.',
};

export interface AuthRedirectResult {
  errorMessage: string | null;
  driveJustConnected: boolean;
}

/**
 * Reads the result Google sign-in left in the URL, then removes it so a
 * reload doesn't repeat it.
 */
export function consumeAuthRedirect(): AuthRedirectResult {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');
  const driveJustConnected = params.get('drive_connected') === '1';

  if (authError || driveJustConnected) {
    if (authError) params.delete('auth_error');
    if (driveJustConnected) params.delete('drive_connected');
    const qs = params.toString();
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}`
    );
  }

  return {
    errorMessage: authError
      ? AUTH_ERROR_MESSAGES[authError] ||
        `Google authentication error: ${authError}`
      : null,
    driveJustConnected,
  };
}
