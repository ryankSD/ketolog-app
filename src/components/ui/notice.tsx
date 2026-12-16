import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';

/** Something the user needs to see, with an optional button. */
export function Notice({
  tone = 'error',
  children,
  action,
  className = '',
}: {
  /** info is for expected events, such as the weekly Google reconnect */
  tone?: 'error' | 'info';
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-center gap-3 rounded-control bg-surface py-1.5 pl-3.5 pr-1.5 text-meta text-ink ${className}`}
    >
      {tone === 'error' && (
        <CircleAlert className="h-5 w-5 text-danger" aria-hidden="true" />
      )}
      <span className="min-w-0 flex-1 break-words py-1.5">{children}</span>
      {action}
    </div>
  );
}
