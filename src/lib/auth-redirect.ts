import { readStorage, removeStorage, writeStorage } from './storage';

/** Set while signing in to Drive from the Recipes page, to go back there */
const RETURN_KEY = 'ketolog_return_to_recipes_v1';
/** Longer than this and the sign-in was abandoned */
const RETURN_WITHIN_MS = 10 * 60 * 1000;

export const returnToRecipes = () =>
  writeStorage(RETURN_KEY, String(Date.now()));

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
  /** Signing in was started on the Recipes page, which is open again */
  isBackOnRecipes: boolean;
}

/**
 * Reads the result Google sign-in left in the URL, then removes it so a
 * reload doesn't repeat it. Must run before the screen showing is read from
 * the history, which this changes to go back to the Recipes page.
 */
export function consumeAuthRedirect(): AuthRedirectResult {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');
  const driveJustConnected = params.get('drive_connected') === '1';
  const startedAt = Number(readStorage(RETURN_KEY) ?? 0);
  const isBackOnRecipes =
    (Boolean(authError) || driveJustConnected) &&
    Date.now() - startedAt < RETURN_WITHIN_MS;
  removeStorage(RETURN_KEY);

  if (authError || driveJustConnected) {
    if (authError) params.delete('auth_error');
    if (driveJustConnected) params.delete('drive_connected');
    const qs = params.toString();
    // Keeps what Next.js has there. Without it, Back to here reloads the page
    const { view: _view, ...state } = (window.history.state ?? {}) as {
      view?: unknown;
    };
    window.history.replaceState(
      state,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}`
    );
    if (isBackOnRecipes) window.history.pushState({ ...state, view: 'recipes' }, '');
  }

  return {
    errorMessage: authError
      ? AUTH_ERROR_MESSAGES[authError] ||
        `Google authentication error: ${authError}`
      : null,
    driveJustConnected,
    isBackOnRecipes,
  };
}
