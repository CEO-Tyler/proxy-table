// The websocket to the game server: join, remember the seat key, and get back in after a drop.
//
// A socket is opened only when the player joins, and `join` goes out as soon as it opens (the server
// closes sockets that do not join). A lost connection is retried with growing waits. Two things are
// never retried on their own: a seat taken over by another tab (4001), which would make the two tabs
// fight, and a join the server refused.
//
// The server pings every socket (a protocol-level ping the page cannot see) and drops one that does
// not answer, but a laptop that slept learns nothing until the network layer gives up, which can
// take minutes. So the connection also reconnects on its own when the computer wakes up: when its own
// timer finds a long gap between ticks, when the tab comes back after a long time hidden, and when
// the browser says it is online again. No message is added to the protocol: a reconnect is a join.
import type { ClientMsg, ServerMsg } from '@proxytable/shared';
import { createSeatStore, type SeatStore } from './seatStore.js';

const CLOSE_ABUSE = 1008;
const CLOSE_TAKEN_OVER = 4001;

/** A join that was refused: time given to the server to close the socket itself before we do. */
const REFUSED_GRACE_MS = 1000;
/** A connection seated for this long was a good one, so the next loss starts with short waits again. */
const STABLE_MS = 10_000;
/** The watch timer ticks this often; a tick this much late means the computer was asleep. */
const TICK_MS = 5000;
const SLEEP_GAP_MS = 45_000;
/** A tab hidden at least this long may have lost its socket without noticing. */
const HIDDEN_WAKE_MS = 30_000;

/** The part of the browser's `WebSocket` used here. */
export interface SocketLike {
  send(data: string): void;
  close(code?: number): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
}

export type ConnectionStatus =
  | { state: 'connecting' }
  | { state: 'joined' }
  /** Lost; `code` is the close code. Another attempt follows after `delayMs`. */
  | { state: 'waiting'; delayMs: number; code: number }
  /** The server said no to the join. Nothing happens until `retry()`. */
  | { state: 'refused'; text: string }
  /** Another connection took this seat. Nothing happens until `retry()`. */
  | { state: 'taken-over' }
  | { state: 'closed' };

export interface Connection {
  readonly room: string;
  readonly name: string;
  readonly status: ConnectionStatus;
  /** True when the last join sent a kept seat key and the server answered with a different one: the old seat is gone. */
  readonly replacedSeat: boolean;
  /** True when it went out. While not seated nothing is sent, queued or replayed later. */
  send(m: ClientMsg): boolean;
  /** Every message from the server. Returns an unsubscribe function. */
  onMessage(cb: (m: ServerMsg) => void): () => void;
  onStatus(cb: (status: ConnectionStatus) => void): () => void;
  /** Connect now: skips a wait, or tries again after a refusal or a takeover. */
  retry(): void;
  /** Leave for good. */
  close(): void;
}

export interface ConnectionDeps {
  /** Default: the browser's `WebSocket`. */
  createSocket?: (url: string) => SocketLike;
  /** Where seat keys are kept. Default: this tab's sessionStorage. */
  seats?: Pick<SeatStore, 'seatKey' | 'setSeatKey'>;
  /** Calls `wake` when the computer or the network may just have come back. Returns a stop function. Default: the browser's visibility and online events. */
  watchWake?: (wake: () => void) => () => void;
}

/** The game server is whoever served the page (the dev server forwards `/ws` to it). */
export function serverUrl(location: { protocol: string; host: string }): string {
  return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`;
}

/** How long to wait before attempt number `attempt` (0 first) after a close with `code`. */
export function retryDelayMs(attempt: number, code: number): number {
  const [first, cap] = code === CLOSE_ABUSE ? [5000, 60_000] : [500, 15_000];
  return Math.min(cap, first * 2 ** Math.min(attempt, 10));
}

/** The browser's signs of a wake-up: the tab shown again after a long while, and the network returning. */
function browserWake(wake: () => void): () => void {
  const page = globalThis as unknown as {
    document?: { visibilityState?: string; addEventListener?: Function; removeEventListener?: Function };
    window?: { addEventListener?: Function; removeEventListener?: Function };
  };
  let hiddenAt: number | null = null;
  const onVisibility = (): void => {
    if (page.document?.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    const wasHidden = hiddenAt !== null && Date.now() - hiddenAt >= HIDDEN_WAKE_MS;
    hiddenAt = null;
    if (wasHidden) wake();
  };
  const onOnline = (): void => wake();
  const { document: doc, window: win } = page;
  if (typeof doc?.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
  if (typeof win?.addEventListener === 'function') win.addEventListener('online', onOnline);
  return () => {
    if (typeof doc?.removeEventListener === 'function') doc.removeEventListener('visibilitychange', onVisibility);
    if (typeof win?.removeEventListener === 'function') win.removeEventListener('online', onOnline);
  };
}

function parseMessage(data: unknown): ServerMsg | null {
  if (typeof data !== 'string') return null;
  try {
    const value: unknown = JSON.parse(data);
    const type = (value as { t?: unknown } | null)?.t;
    return type === 'state' || type === 'log' || type === 'error' || type === 'seat' || type === 'playmat' || type === 'cue' ? (value as ServerMsg) : null;
  } catch {
    return null;
  }
}

export function connect(url: string, room: string, name: string, deps: ConnectionDeps = {}): Connection {
  const createSocket = deps.createSocket ?? ((to: string) => new WebSocket(to) as unknown as SocketLike);
  const seats = deps.seats ?? createSeatStore();
  const messageListeners = new Set<(m: ServerMsg) => void>();
  const statusListeners = new Set<(s: ConnectionStatus) => void>();

  let status: ConnectionStatus = { state: 'connecting' };
  let socket: SocketLike | null = null;
  let seated = false;
  let seatedAt = 0;
  let attempt = 0;
  let refusal: string | null = null;
  let keySent: string | undefined;
  let replacedSeat = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let refusedTimer: ReturnType<typeof setTimeout> | undefined;

  function setStatus(next: ConnectionStatus): void {
    status = next;
    for (const cb of [...statusListeners]) cb(next);
  }

  function clearTimers(): void {
    clearTimeout(retryTimer);
    clearTimeout(refusedTimer);
    retryTimer = refusedTimer = undefined;
  }

  function open(): void {
    clearTimers();
    seated = false;
    refusal = null;
    setStatus({ state: 'connecting' });
    let ws: SocketLike;
    try {
      ws = createSocket(url);
    } catch (error) {
      socket = null;
      setStatus({ state: 'refused', text: `Cannot connect to ${url}: ${error instanceof Error ? error.message : String(error)}` });
      return;
    }
    socket = ws;
    // Each handler checks that its socket is still the current one: a replaced socket is ignored.
    ws.onopen = () => {
      if (ws !== socket) return;
      const seatKey = seats.seatKey(room);
      keySent = seatKey;
      ws.send(JSON.stringify({ t: 'join', room, name, ...(seatKey === undefined ? {} : { seatKey }) } satisfies ClientMsg));
    };
    ws.onmessage = (event) => {
      if (ws !== socket) return;
      const message = parseMessage(event.data);
      if (message) receive(message, ws);
    };
    ws.onclose = (event) => {
      if (ws !== socket) return;
      lost(event.code);
    };
    ws.onerror = () => {}; // a close always follows
  }

  function receive(message: ServerMsg, ws: SocketLike): void {
    if (message.t === 'seat') {
      clearTimeout(refusedTimer);
      refusal = null;
      replacedSeat = keySent !== undefined && keySent !== message.seatKey;
      seats.setSeatKey(room, message.seatKey);
      seated = true;
      seatedAt = Date.now();
      setStatus({ state: 'joined' });
    } else if (message.t === 'error' && !seated) {
      refusal = message.text;
      clearTimeout(refusedTimer);
      refusedTimer = setTimeout(() => ws.close(1000), REFUSED_GRACE_MS);
    }
    for (const cb of [...messageListeners]) cb(message);
  }

  function lost(code: number): void {
    clearTimers();
    socket = null;
    if (seated && Date.now() - seatedAt >= STABLE_MS) attempt = 0;
    seated = false;
    if (code === CLOSE_TAKEN_OVER) return setStatus({ state: 'taken-over' });
    if (refusal !== null && code !== CLOSE_ABUSE) return setStatus({ state: 'refused', text: refusal });
    const delayMs = retryDelayMs(attempt, code);
    attempt += 1;
    retryTimer = setTimeout(open, delayMs);
    setStatus({ state: 'waiting', delayMs, code });
  }

  /** The computer or network may just have come back: a socket that looks fine may be dead. Connect afresh now. */
  function wake(): void {
    if (status.state !== 'joined' && status.state !== 'connecting' && status.state !== 'waiting') return;
    const old = socket;
    socket = null; // its late events are ignored from here on
    try {
      old?.close(1000);
    } catch {
      // Already gone.
    }
    attempt = 0;
    open();
  }

  let lastTick = Date.now();
  const ticker = setInterval(() => {
    const now = Date.now();
    const gap = now - lastTick;
    lastTick = now;
    if (gap >= SLEEP_GAP_MS) wake();
  }, TICK_MS);
  const stopWatching = (deps.watchWake ?? browserWake)(wake);

  open();

  return {
    room,
    name,
    get status() {
      return status;
    },
    get replacedSeat() {
      return replacedSeat;
    },
    send(m) {
      if (!socket || !seated) return false;
      socket.send(JSON.stringify(m));
      return true;
    },
    onMessage(cb) {
      messageListeners.add(cb);
      return () => void messageListeners.delete(cb);
    },
    onStatus(cb) {
      statusListeners.add(cb);
      return () => void statusListeners.delete(cb);
    },
    retry() {
      if (status.state !== 'waiting' && status.state !== 'refused' && status.state !== 'taken-over') return;
      attempt = 0;
      open();
    },
    close() {
      clearInterval(ticker);
      stopWatching();
      clearTimers();
      const current = socket;
      socket = null;
      seated = false;
      current?.close(1000);
      setStatus({ state: 'closed' });
    },
  };
}
