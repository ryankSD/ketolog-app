import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { startGoogleSender } from '../src/lib/cast-sender.ts';

type Listener = (event: { sessionState: string }) => void;

/**
 * Google's sender code as it really behaves: it says nothing when the state
 * stays the same, and keeps a session that never told it that it ended.
 */
function fakeFramework() {
  let listener: Listener = () => undefined;
  let state = 'NO_SESSION';
  const google = {
    session: null as ReturnType<typeof newSession> | null,
    answersStop: true,
    throws: false,
  };
  const setState = (next: string) => {
    if (next === state) return;
    state = next;
    listener({ sessionState: next });
  };
  const newSession = () => ({
    listeners: 0,
    sent: [] as unknown[],
    getCastDevice: () => ({ friendlyName: 'Kitchen' }),
    addMessageListener() {
      this.listeners++;
    },
    sendMessage(_: string, message: unknown) {
      if (google.throws) throw new Error('closed');
      this.sent.push(message);
      return Promise.resolve();
    },
  });
  const context = {
    setOptions: () => undefined,
    getCurrentSession: () => google.session,
    requestSession: async () => {
      const next = google.session || state === 'SESSION_RESUMED' ? 'SESSION_RESUMED' : 'SESSION_STARTED';
      google.session = newSession();
      setState(next);
    },
    endCurrentSession: () => {
      if (google.throws) throw new Error('closed');
      if (!google.answersStop) return;
      setState('SESSION_ENDED');
      google.session = null;
    },
    addEventListener: (_: string, l: Listener) => {
      listener = l;
    },
  };
  const framework = {
    CastContext: { getInstance: () => context },
    CastContextEventType: { SESSION_STATE_CHANGED: 'sessionstatechanged' },
    SessionState: {
      SESSION_STARTED: 'SESSION_STARTED',
      SESSION_RESUMED: 'SESSION_RESUMED',
      SESSION_ENDED: 'SESSION_ENDED',
    },
  };
  return { framework, google };
}

function start() {
  const { framework, google } = fakeFramework();
  const seen = { connects: 0, ends: 0 };
  const sender = startGoogleSender(framework, {
    onConnect: () => seen.connects++,
    onEnd: () => seen.ends++,
    onMessage: () => undefined,
  });
  return { sender, google, seen };
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {};
});

test('connecting listens to the display once', async () => {
  const { sender, google, seen } = start();
  assert.equal(await sender.request(), 'connected');
  assert.equal(seen.connects, 1);
  assert.equal(google.session?.listeners, 1);
  assert.equal(sender.getDevice(), 'Kitchen');
});

test('every reconnect is noticed when Chrome never said the old session ended', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sender, google, seen } = start();
  await sender.request();
  google.answersStop = false;
  for (const connects of [2, 3, 4]) {
    const ended = sender.end();
    t.mock.timers.tick(2000);
    await ended;
    assert.equal(sender.getDevice(), null, 'a session that was given up is not a device');
    await sender.request();
    assert.equal(seen.connects, connects);
    assert.equal(google.session?.listeners, 1);
    assert.equal(sender.getDevice(), 'Kitchen');
  }
});

test('nothing is sent to a session that was given up', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sender, google } = start();
  await sender.request();
  google.answersStop = false;
  const ended = sender.end();
  sender.send({ type: 'next' });
  t.mock.timers.tick(2000);
  await ended;
  assert.deepEqual(google.session?.sent, []);
});

test('a closed connection that throws does not stop the app', async () => {
  const { sender, google } = start();
  await sender.request();
  google.throws = true;
  assert.doesNotThrow(() => sender.send({ type: 'next' }));
  await sender.end();
  assert.equal(sender.getDevice(), null);
});

test('an answered end is reported once', async () => {
  const { sender, seen } = start();
  await sender.request();
  await sender.end();
  assert.equal(seen.ends, 1);
  assert.equal(sender.getDevice(), null);
});

