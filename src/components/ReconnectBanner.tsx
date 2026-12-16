'use client';

import { RefreshCw, ShieldAlert } from 'lucide-react';
import { LOGIN_URLS } from '@/lib/api-client';

interface ReconnectBannerProps {
  message?: string | null;
}

export function ReconnectBanner({ message }: ReconnectBannerProps) {
  return (
    <div
      role="alert"
      className="border-b border-warning/30 bg-warning/10 px-4 py-3 text-warning-ink"
    >
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-bright" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-warning-ink">
              Google Health session expired
            </p>
            <p className="text-warning-ink/80">
              {message ||
                'Testing-mode tokens refresh every 7 days. Tap to reconnect and sync your logs.'}
            </p>
          </div>
        </div>
        <a
          href={LOGIN_URLS.health}
          className="inline-flex shrink-0 items-center gap-1.5 min-h-11 rounded-lg bg-warning-bright px-3 text-xs font-semibold text-on-accent transition hover:bg-warning-bright active:scale-[0.98]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reconnect Google
        </a>
      </div>
    </div>
  );
}
