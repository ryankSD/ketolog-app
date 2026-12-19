import type { Receiver } from '../cast-receiver';
import { readToDisplay, type ToDisplay } from '../cast-recipe';
import type { CastEvents, CastSender } from '../cast-sender';

/**
 * Casting without Google, used only by `?demo=1` in development. Open
 * `/cast?demo=1` in another tab of the same browser: it is the display. With
 * no such tab, the phone finds that nothing answers.
 */
const CHANNEL = 'ketolog-demo-cast';
const STOPPED = 'stopped';

export function startDemoReceiver(
  onMessage: (message: ToDisplay) => void
): Receiver {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }) => {
    const message = readToDisplay(data);
    if (message) onMessage(message);
  };
  return {
    report: (status) => channel.postMessage(status),
    keepTouch: () => undefined,
    setStatusText: (text) => {
      document.title = text;
    },
    stop: () => channel.postMessage(STOPPED),
  };
}

export function startDemoSender(events: CastEvents): CastSender {
  const channel = new BroadcastChannel(CHANNEL);
  let connected = false;
  channel.onmessage = ({ data }) => {
    if (!connected) return;
    if (data === STOPPED) {
      connected = false;
      events.onEnd();
    } else {
      events.onMessage(data);
    }
  };
  return {
    getDevice: () => (connected ? 'Sample display' : null),
    request: async () => {
      connected = true;
      events.onConnect();
      return 'connected';
    },
    send: (message) => {
      if (connected) channel.postMessage(message);
    },
    end: async () => {
      connected = false;
      events.onEnd();
    },
  };
}
