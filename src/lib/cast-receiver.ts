import {
  CAST_NAMESPACE,
  readToDisplay,
  type DisplayStatus,
  type ToDisplay,
} from './cast-recipe';
import { isDemoMode } from './demo/demo-mode';

/** The display's side of casting. */
export interface Receiver {
  /** Tells every connected phone where the display is */
  report: (status: DisplayStatus) => void;
  /** Keeps the display passing taps to the page while a recipe is open */
  keepTouch: (title: string) => void;
  /** Shown by Google Home, and nudges phones that reconnected */
  setStatusText: (text: string) => void;
  /** Closes the page on the display */
  stop: () => void;
}

/** The parts of Google's receiver code used here */
interface MediaRequest {
  requestId: number;
  autoplay: boolean;
  media: {
    contentId: string;
    contentType: string;
    streamType: string;
    metadata: { title: string };
  };
}
interface ReceiverContext {
  addCustomMessageListener: (
    namespace: string,
    listener: (event: { data: unknown }) => void
  ) => void;
  addEventListener: (type: string, listener: () => void) => void;
  sendCustomMessage: (namespace: string, senderId: undefined, data: unknown) => void;
  getSenders: () => unknown[];
  getPlayerManager: () => { load: (request: MediaRequest) => unknown };
  setApplicationState: (text: string) => void;
  start: (options: object) => void;
  stop: () => void;
}
interface ReceiverFramework {
  CastReceiverContext: { getInstance: () => ReceiverContext };
  messages: {
    LoadRequestData: new () => MediaRequest;
    MediaInformation: new () => MediaRequest['media'];
    GenericMediaMetadata: new () => { title: string };
  };
  system: {
    EventType: { READY: string; SENDER_CONNECTED: string };
    MessageType: { JSON: string };
  };
}

/** The display stops passing taps on after 10 minutes of the same media */
const RENEW_TOUCH_MS = 9 * 60 * 1000;

const getFramework = () =>
  (window as { cast?: { framework?: ReceiverFramework } }).cast?.framework;

function startGoogleReceiver(
  framework: ReceiverFramework,
  onMessage: (message: ToDisplay) => void
): Receiver {
  const { CastReceiverContext, messages, system } = framework;
  const context = CastReceiverContext.getInstance();
  let ready = false;
  let statusText = 'KetoLog';
  let hasSpace = false;
  let renew: ReturnType<typeof setTimeout> | undefined;

  /**
   * Touch only works while media plays, so the app icon "plays", unseen, and
   * is started again before it runs out. Google doesn't document this; Home
   * Assistant's receiver does the same.
   */
  const keepTouch = (title: string) => {
    const request = new messages.LoadRequestData();
    request.requestId = 0;
    request.autoplay = true;
    request.media = new messages.MediaInformation();
    request.media.contentId = `${window.location.origin}/icons/icon-512.png`;
    request.media.contentType = 'image/png';
    request.media.streamType = 'NONE';
    request.media.metadata = new messages.GenericMediaMetadata();
    request.media.metadata.title = title;
    Promise.resolve(context.getPlayerManager().load(request)).catch((e) =>
      console.error('Touch may stop working:', e)
    );
    clearTimeout(renew);
    renew = setTimeout(() => keepTouch(title), RENEW_TOUCH_MS);
  };

  const setStatusText = (text: string) => {
    statusText = text;
    hasSpace = false;
    if (ready) context.setApplicationState(text);
  };

  // The hidden player that the media above plays in
  document.body.append(document.createElement('cast-media-player'));

  context.addCustomMessageListener(CAST_NAMESPACE, ({ data }) => {
    const message = readToDisplay(data);
    if (message) onMessage(message);
  });
  context.addEventListener(system.EventType.READY, () => {
    ready = true;
  });
  // Chrome on a phone that reconnected listens for messages again only once
  // the display's state changes. Adding or dropping a space is a change.
  context.addEventListener(system.EventType.SENDER_CONNECTED, () => {
    hasSpace = !hasSpace;
    if (ready) context.setApplicationState(hasSpace ? `${statusText} ` : statusText);
    onMessage({ type: 'status' });
  });
  context.start({
    // Without video, the display would otherwise close the page
    disableIdleTimeout: true,
    statusText,
    customNamespaces: { [CAST_NAMESPACE]: system.MessageType.JSON },
  });

  return {
    report: (status) => {
      if (ready && context.getSenders().length > 0) {
        context.sendCustomMessage(CAST_NAMESPACE, undefined, status);
      }
    },
    keepTouch,
    setStatusText,
    stop: () => {
      clearTimeout(renew);
      context.stop();
    },
  };
}

/** Starts listening for a phone. Null when the page isn't on a display. */
export async function startReceiver(
  onMessage: (message: ToDisplay) => void
): Promise<Receiver | null> {
  if (process.env.NODE_ENV === 'development' && isDemoMode()) {
    const { startDemoReceiver } = await import('./demo/demo-cast');
    return startDemoReceiver(onMessage);
  }
  const framework = getFramework();
  return framework ? startGoogleReceiver(framework, onMessage) : null;
}
