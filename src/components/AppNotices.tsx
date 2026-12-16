import { X } from 'lucide-react';
import type { UnsavedChange } from '@/hooks/use-food-log';
import { LOGIN_URLS } from '@/lib/api-client';
import { ButtonLink, IconButton } from './ui/button';
import { Notice } from './ui/notice';

interface AppNoticesProps {
  expiredMessage: string | null;
  error: string | null;
  onDismissError: () => void;
  unsaved: UnsavedChange[];
  onDismissUnsaved: () => void;
  className?: string;
}

/** The weekly Google reconnect, and anything that went wrong. */
export function AppNotices({
  expiredMessage,
  error,
  onDismissError,
  unsaved,
  onDismissUnsaved,
  className = '',
}: AppNoticesProps) {
  const unsavedReason = unsaved.findLast((change) => change.reason)?.reason;

  if (!expiredMessage && !error && unsaved.length === 0) return null;
  return (
    <div className={`grid gap-2 ${className}`}>
      {expiredMessage && (
        <Notice
          tone="info"
          action={
            <ButtonLink href={LOGIN_URLS.health} size="sm">
              Reconnect
            </ButtonLink>
          }
        >
          {expiredMessage}
        </Notice>
      )}
      {error && (
        <Notice
          action={
            <IconButton aria-label="Dismiss error" onClick={onDismissError}>
              <X className="h-5 w-5" />
            </IconButton>
          }
        >
          {error}
        </Notice>
      )}
      {unsaved.length > 0 && (
        <Notice
          action={
            <IconButton
              aria-label="Dismiss unsaved changes"
              onClick={onDismissUnsaved}
            >
              <X className="h-5 w-5" />
            </IconButton>
          }
        >
          <span className="block max-h-40 overflow-y-auto overscroll-contain">
            {unsaved.map((change, i) => (
              <span key={i} className="block">
                {change.problem}
              </span>
            ))}
            {unsavedReason}
          </span>
        </Notice>
      )}
    </div>
  );
}
