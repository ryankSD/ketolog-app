import { LogIn } from 'lucide-react';
import { LOGIN_URLS } from '@/lib/api-client';
import { ButtonLink } from './ui/button';

/** Shown in place of the log until Google Health is connected. */
export function ConnectPrompt({ configured }: { configured: boolean }) {
  return (
    <section className="rounded-panel bg-surface p-5">
      <h2 className="text-balance text-title font-bold leading-tight">
        Connect Google Health to see your log
      </h2>
      <p className="mt-2 max-w-prose text-meta text-ink-muted">
        KetoLog keeps your food log in your own Google Health account, with no
        separate database. Sign in to load the last 7 days and start logging.
      </p>
      {configured ? (
        <ButtonLink href={LOGIN_URLS.health} className="mt-4 w-full">
          <LogIn />
          Connect Google
        </ButtonLink>
      ) : (
        <p className="mt-4 text-meta">
          Add <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code>{' '}
          and <code>SESSION_SECRET</code> to <code>.env.local</code> to turn on
          Google sign-in.
        </p>
      )}
    </section>
  );
}
