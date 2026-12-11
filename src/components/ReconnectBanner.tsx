'use client';

import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ReconnectBannerProps {
  message?: string | null;
}

export function ReconnectBanner({ message }: ReconnectBannerProps) {
  return (
    <div
      role="alert"
      className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-100"
    >
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="text-xs leading-relaxed">
            <p className="font-semibold text-amber-200">
              Google Health session expired
            </p>
            <p className="text-amber-200/80">
              {message ||
                'Testing-mode tokens refresh every 7 days. Tap to reconnect and sync your logs.'}
            </p>
          </div>
        </div>
        <a
          href="/api/auth/login"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 active:scale-[0.98]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reconnect Google
        </a>
      </div>
    </div>
  );
}
