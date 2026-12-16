import type { ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

/** An error the user needs to see, with an optional dismiss button. */
export function ErrorNotice({
  children,
  action,
  className = '',
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-danger-ink ${className}`}
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-danger-bright" />
      <span className="min-w-0 flex-1 break-words">{children}</span>
      {action}
    </div>
  );
}
