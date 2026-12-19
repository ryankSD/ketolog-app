import { Cast } from 'lucide-react';
import type { CastControls } from '@/hooks/use-cast';
import { Button } from '../ui/button';

/** What is under the place: the display's name, or what is going on. */
function getNote({ device, link, matching }: CastControls): string {
  if (link === 'checking') return 'Reconnecting…';
  return matching === 'working' ? 'Matching ingredients to steps…' : `On ${device}`;
}

/** Follows the recipe on the kitchen display, and moves it from the phone. */
export function CastBar({ controls }: { controls: CastControls }) {
  const { place, link, matching, canBack, canNext, back, next, stop, reconnect, retryMatching } = controls;
  const isLost = link === 'lost';

  return (
    <section aria-label="Casting" className="mx-auto mb-2.5 max-w-3xl border-b border-line px-3 pb-2.5">
      <div className="flex items-center gap-2">
        <Cast aria-hidden className="h-5 w-5 text-accent" />
        <p role="status" className="min-w-0 flex-1 leading-snug">
          {isLost ? (
            <span className="block text-note">Your phone lost its connection. The display still works.</span>
          ) : (
            <>
              <b className="block truncate text-meta font-semibold">{place}</b>
              <span className="block truncate text-note text-ink-muted">{getNote(controls)}</span>
            </>
          )}
        </p>
        {isLost ? (
          <Button size="sm" onClick={reconnect}>
            Reconnect
          </Button>
        ) : (
          <>
            <Button size="sm" variant="secondary" disabled={!canBack} onClick={back}>
              Back
            </Button>
            <Button size="sm" variant="secondary" disabled={!canNext} onClick={next}>
              Next
            </Button>
          </>
        )}
        <Button size="sm" variant="secondary" onClick={stop}>
          Stop
        </Button>
      </div>
      {matching === 'failed' && !isLost && (
        <p className="flex items-center gap-3 text-note text-ink-muted">
          <span className="min-w-0 flex-1">Couldn’t match ingredients to steps. The steps show without them.</span>
          <button type="button" onClick={retryMatching} className="-mr-2 min-h-12 shrink-0 rounded-control px-2 font-semibold text-accent">
            Try again
          </button>
        </p>
      )}
    </section>
  );
}
