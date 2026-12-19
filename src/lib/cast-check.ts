/** Live: the display answered. Lost: it stopped answering this phone. */
export type CheckState = 'live' | 'checking' | 'lost';

const ANSWER_MS = 3000;
const TRIES = 3;

/**
 * Finds out whether the display really hears this phone. Android can drop the
 * connection while the phone is locked, and Chrome still calls it connected.
 */
export function createCheck({
  ask,
  onChange,
}: {
  ask: () => void;
  onChange: (state: CheckState) => void;
}) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const tryAgain = (tries: number) => {
    ask();
    timer = setTimeout(() => {
      timer = null;
      if (tries >= TRIES) {
        onChange('lost');
        return;
      }
      if (tries === 1) onChange('checking');
      tryAgain(tries + 1);
    }, ANSWER_MS);
  };

  return {
    /** Does nothing while already waiting, so more taps don't put off the result */
    start() {
      if (timer === null) tryAgain(1);
    },
    answered() {
      stop();
      onChange('live');
    },
    stop,
  };
}
