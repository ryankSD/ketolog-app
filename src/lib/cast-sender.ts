import { CAST_APP_ID, CAST_NAMESPACE, type ToDisplay } from './cast-recipe.ts';
import { isDemoMode } from './demo/demo-mode.ts';

/** What the list of displays led to */
export type CastResult = 'connected' | 'closed' | 'failed';

export interface CastEvents {
  /** Casting started, or was picked up again after KetoLog was reopened */
  onConnect: () => void;
  onEnd: () => void;
  onMessage: (raw: unknown) => void;
}

/** The phone's side of casting. */
export interface CastSender {
  /** The connected display's name. Doesn't prove that it still answers. */
  getDevice: () => string | null;
  /** Opens the list of displays. Must follow a tap. */
  request: () => Promise<CastResult>;
  send: (message: ToDisplay) => void;
  /** Disconnects and closes the recipe on the display. */
  end: () => Promise<void>;
}

/** The parts of Google's sender code used here */
interface Session {
  getCastDevice: () => { friendlyName?: string };
  sendMessage: (namespace: string, message: unknown) => Promise<unknown>;
  addMessageListener: (
    namespace: string,
    listener: (namespace: string, message: string) => void
  ) => void;
}
interface SenderContext {
  setOptions: (options: object) => void;
  getCurrentSession: () => Session | null;
  requestSession: () => Promise<unknown>;
  endCurrentSession: (stopCasting: boolean) => void;
  addEventListener: (
    type: string,
    listener: (event: { sessionState: string }) => void
  ) => void;
}
interface SenderFramework {
  CastContext: { getInstance: () => SenderContext };
  CastContextEventType: { SESSION_STATE_CHANGED: string };
  SessionState: {
    SESSION_STARTED: string;
    SESSION_RESUMED: string;
    SESSION_ENDED: string;
  };
}
type CastWindow = Window & {
  cast?: { framework?: SenderFramework };
  chrome?: { cast?: { AutoJoinPolicy: { ORIGIN_SCOPED: string } } };
  __onGCastApiAvailable?: (available: boolean) => void;
};

const SCRIPT =
  'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
/** Opening the list needs a recent tap, so this can't take long */
const END_WAIT_MS = 2000;

/**
 * Fails when Google's code can't be reached, such as offline. Never finishes
 * where it says nothing, such as in Firefox.
 */
function loadFramework(): Promise<SenderFramework | null> {
  const w = window as CastWindow;
  return new Promise((resolve, reject) => {
    w.__onGCastApiAvailable = (available) =>
      resolve((available && w.cast?.framework) || null);
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.onerror = () => reject(new Error('Casting didn’t load.'));
    document.head.append(script);
  });
}

/** Exported for its tests. */
export function startGoogleSender(
  { CastContext, CastContextEventType, SessionState }: SenderFramework,
  events: CastEvents
): CastSender {
  const context = CastContext.getInstance();
  /** The session whose messages are listened to */
  let attached: Session | null = null;
  /**
   * Ended here. Chrome can lose a session without saying so, and Google's code
   * then keeps it as the current one, so it has to be remembered as over.
   */
  let over: Session | null = null;
  let onEnded: (() => void) | null = null;

  const getSession = () => {
    const session = context.getCurrentSession();
    return session === over ? null : session;
  };

  /**
   * Runs for each new session exactly once. Google's code says nothing when a
   * session replaces one that never ended, so asking for one has to check too.
   */
  const attach = () => {
    const session = getSession();
    if (!session || session === attached) return;
    attached = session;
    session.addMessageListener(CAST_NAMESPACE, (_, raw) => events.onMessage(raw));
    events.onConnect();
  };

  context.addEventListener(
    CastContextEventType.SESSION_STATE_CHANGED,
    ({ sessionState }) => {
      if (
        sessionState === SessionState.SESSION_STARTED ||
        sessionState === SessionState.SESSION_RESUMED
      ) {
        attach();
      } else if (sessionState === SessionState.SESSION_ENDED) {
        attached = null;
        events.onEnd();
        onEnded?.();
      }
    }
  );
  context.setOptions({
    receiverApplicationId: CAST_APP_ID,
    autoJoinPolicy: (window as CastWindow).chrome?.cast?.AutoJoinPolicy.ORIGIN_SCOPED,
    resumeSavedSession: true,
  });

  return {
    getDevice: () => {
      const session = getSession();
      return session && (session.getCastDevice().friendlyName || 'your display');
    },
    request: async () => {
      try {
        await context.requestSession();
      } catch (code) {
        return code === 'cancel' ? 'closed' : 'failed';
      }
      attach();
      return 'connected';
    },
    send: (message) => {
      // A lost message shows up as a missing answer, which the app checks for.
      // A closed connection throws instead of rejecting.
      try {
        getSession()
          ?.sendMessage(CAST_NAMESPACE, message)
          .catch(() => undefined);
      } catch (e) {
        console.warn('The display is out of reach:', e);
      }
    },
    end: () =>
      new Promise((resolve) => {
        const session = getSession();
        if (!session) return resolve();
        const finish = () => {
          clearTimeout(timer);
          onEnded = null;
          resolve();
        };
        const timer = setTimeout(finish, END_WAIT_MS);
        onEnded = finish;
        over = session;
        try {
          context.endCurrentSession(true);
        } catch (e) {
          console.warn('The display is out of reach:', e);
          finish();
        }
      }),
  };
}

/** Gets casting ready. Null, or never, where this browser can't cast. */
export async function loadCastSender(
  events: CastEvents
): Promise<CastSender | null> {
  if (process.env.NODE_ENV === 'development' && isDemoMode()) {
    const { startDemoSender } = await import('./demo/demo-cast');
    return startDemoSender(events);
  }
  const framework = await loadFramework();
  return framework && startGoogleSender(framework, events);
}
