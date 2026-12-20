import type { ServerMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connect, retryDelayMs, serverUrl, type Connection, type ConnectionStatus, type SocketLike } from './connection.js';
import { createSeatStore, memoryStrings, type SeatStore } from './seatStore.js';

class FakeSocket implements SocketLike {
  readonly sent: Record<string, unknown>[] = [];
  closedByClient = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {}
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {
    this.closedByClient = true;
  }
  // ---- what the "server" does ----
  open(): void {
    this.onopen?.();
  }
  receive(msg: ServerMsg | string): void {
    this.onmessage?.({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) });
  }
  seat(key = 'key-1', seat = 0): void {
    this.receive({ t: 'seat', seatKey: key, seat });
  }
  drop(code = 1006): void {
    this.onclose?.({ code });
  }
}

let sockets: FakeSocket[] = [];
let seats: SeatStore;

const open = (room = 'ABCD', name = 'Ann', store = seats): Connection =>
  connect('ws://table/ws', room, name, {
    seats: store,
    createSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
  });

const last = (): FakeSocket => sockets[sockets.length - 1]!;

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  seats = createSeatStore(memoryStrings());
});
afterEach(() => {
  vi.useRealTimers();
});

describe('server address', () => {
  it('follows the page: same host and port, ws for http and wss for https', () => {
    expect(serverUrl({ protocol: 'http:', host: '192.168.1.5:8787' })).toBe('ws://192.168.1.5:8787/ws');
    expect(serverUrl({ protocol: 'https:', host: 'table.example' })).toBe('wss://table.example/ws');
  });
});

describe('retry delays', () => {
  it('doubles from half a second and stops at 15 s', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 40].map((n) => retryDelayMs(n, 1006))).toEqual([500, 1000, 2000, 4000, 8000, 15000, 15000, 15000]);
  });

  it('waits much longer after being closed for abuse (1008)', () => {
    expect(retryDelayMs(0, 1008)).toBe(5000);
    expect(retryDelayMs(1, 1008)).toBe(10000);
    expect(retryDelayMs(30, 1008)).toBe(60000);
  });
});

describe('joining', () => {
  it('sends nothing before the socket opens, then one join', () => {
    const conn = open();
    expect(conn.status).toEqual({ state: 'connecting' });
    expect(last().url).toBe('ws://table/ws');
    expect(last().sent).toEqual([]);
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann' }]);
  });

  it('keeps the seat key and reports joined, passing every message on', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    const states: ConnectionStatus['state'][] = [];
    conn.onMessage((m) => got.push(m));
    conn.onStatus((s) => states.push(s.state));
    last().open();
    last().seat('secret-1');
    expect(conn.status).toEqual({ state: 'joined' });
    expect(states).toEqual(['joined']);
    expect(got.map((m) => m.t)).toEqual(['seat']);
    expect(seats.seatKey('ABCD')).toBe('secret-1');
  });

  it('sends the saved seat key for this room only', () => {
    seats.setSeatKey('ABCD', 'mine');
    seats.setSeatKey('WXYZ', 'other');
    open('ABCD');
    last().open();
    expect(last().sent[0]).toEqual({ t: 'join', room: 'ABCD', name: 'Ann', seatKey: 'mine' });
    open('QRST');
    last().open();
    expect(last().sent[0]).toEqual({ t: 'join', room: 'QRST', name: 'Ann' });
  });

  it('ignores frames that are not server messages', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    conn.onMessage((m) => got.push(m));
    last().open();
    last().receive('not json');
    last().receive('[1,2]');
    last().receive('null');
    last().receive('{"no":"type"}');
    expect(got).toEqual([]);
  });

  it('stops listening when unsubscribed', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    const off = conn.onMessage((m) => got.push(m));
    last().open();
    off();
    last().seat();
    expect(got).toEqual([]);
  });
});

describe('sending', () => {
  it('sends only once seated, and never replays what could not be sent', () => {
    const conn = open();
    expect(conn.send({ t: 'draw', n: 1 })).toBe(false);
    last().open();
    expect(conn.send({ t: 'draw', n: 1 })).toBe(false);
    last().seat();
    expect(conn.send({ t: 'draw', n: 2 })).toBe(true);
    expect(last().sent.slice(1)).toEqual([{ t: 'draw', n: 2 }]);

    last().drop();
    expect(conn.send({ t: 'draw', n: 3 })).toBe(false);
    vi.advanceTimersByTime(500);
    last().open();
    last().seat();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', seatKey: 'key-1' }]);
  });
});

describe('reconnecting', () => {
  it('rejoins the same seat after the connection is lost', () => {
    const conn = open();
    last().open();
    last().seat('k9');
    last().drop(1006);
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 500, code: 1006 });
    vi.advanceTimersByTime(499);
    expect(sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', seatKey: 'k9' }]);
  });

  it('keeps trying with longer waits while the server is away', () => {
    const conn = open();
    const delays: number[] = [];
    conn.onStatus((s) => s.state === 'waiting' && delays.push(s.delayMs));
    for (let i = 0; i < 7; i++) {
      last().drop(1006);
      vi.advanceTimersByTime(15_000);
    }
    expect(delays).toEqual([500, 1000, 2000, 4000, 8000, 15000, 15000]);
  });

  it('starts over with short waits after a connection that held', () => {
    const conn = open();
    last().drop();
    vi.advanceTimersByTime(500);
    last().drop();
    vi.advanceTimersByTime(1000);
    last().open();
    last().seat();
    vi.advanceTimersByTime(30_000);
    last().drop();
    expect(conn.status).toMatchObject({ delayMs: 500 });
  });

  it('does not start over when the server drops the connection right after the join', () => {
    const conn = open();
    for (let i = 0; i < 3; i++) {
      last().open();
      last().seat();
      last().drop(1008);
      vi.advanceTimersByTime(60_000);
    }
    last().open();
    last().seat();
    last().drop(1008);
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 40_000, code: 1008 });
  });

  it('retry() skips the wait, once', () => {
    const conn = open();
    last().drop();
    conn.retry();
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(2);
  });

  it('retry() does nothing while already connected or connecting', () => {
    const conn = open();
    conn.retry();
    last().open();
    last().seat();
    conn.retry();
    expect(sockets).toHaveLength(1);
  });
});

describe('seat taken over (4001)', () => {
  it('never reconnects by itself, and says so', () => {
    const conn = open();
    last().open();
    last().seat();
    last().drop(4001);
    expect(conn.status).toEqual({ state: 'taken-over' });
    vi.advanceTimersByTime(10 * 60_000);
    expect(sockets).toHaveLength(1);
    expect(conn.send({ t: 'draw', n: 1 })).toBe(false);
  });

  it('can be taken back only by asking', () => {
    const conn = open();
    last().open();
    last().seat('k');
    last().drop(4001);
    conn.retry();
    expect(sockets).toHaveLength(2);
    last().open();
    expect(last().sent[0]).toMatchObject({ seatKey: 'k' });
  });
});

describe('a refused join', () => {
  const text = 'The game has already started; this room takes no new players.';

  it('closes the socket before the server would time it out, and stops', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    conn.onMessage((m) => got.push(m));
    last().open();
    last().receive({ t: 'error', text });
    expect(got).toEqual([{ t: 'error', text }]);
    vi.advanceTimersByTime(1000);
    expect(last().closedByClient).toBe(true);
    last().drop(1000);
    expect(conn.status).toEqual({ state: 'refused', text });
    vi.advanceTimersByTime(10 * 60_000);
    expect(sockets).toHaveLength(1);
  });

  it('retries after a pause when the server closes the socket itself with 1008', () => {
    const conn = open();
    last().open();
    last().receive({ t: 'error', text: 'Too many connections from your address.' });
    last().drop(1008);
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 5000, code: 1008 });
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2);
  });

  it('is not confused with a refused action once seated', () => {
    const conn = open();
    last().open();
    last().seat();
    last().receive({ t: 'error', text: 'You can only act on your own cards.' });
    vi.advanceTimersByTime(5000);
    expect(conn.status).toEqual({ state: 'joined' });
    expect(last().closedByClient).toBe(false);
  });

  it('does not close a connection that was seated after the error', () => {
    const conn = open();
    last().open();
    last().receive({ t: 'error', text: 'Something odd' });
    last().seat();
    vi.advanceTimersByTime(5000);
    expect(last().closedByClient).toBe(false);
    expect(conn.status).toEqual({ state: 'joined' });
  });
});

describe('a seat the server no longer knows', () => {
  it('is reported when the server answers a kept key with a different one', () => {
    seats.setSeatKey('ABCD', 'old-key');
    const conn = open();
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', seatKey: 'old-key' }]);
    last().seat('new-key');
    expect(conn.replacedSeat).toBe(true);
    expect(seats.seatKey('ABCD')).toBe('new-key');
  });

  it('is not reported for a first join or when the key was honoured', () => {
    const first = open();
    last().open();
    last().seat('key-1');
    expect(first.replacedSeat).toBe(false);
    last().drop(1006);
    vi.advanceTimersByTime(500);
    last().open();
    last().seat('key-1');
    expect(first.replacedSeat).toBe(false);
  });
});

describe('waking up after sleep', () => {
  let wake: () => void;
  const openWatching = (): Connection =>
    connect('ws://table/ws', 'ABCD', 'Ann', {
      seats,
      createSocket: (url) => {
        const socket = new FakeSocket(url);
        sockets.push(socket);
        return socket;
      },
      watchWake: (cb) => {
        wake = cb;
        return () => {};
      },
    });

  it('replaces a seated socket that may be dead, joining again with the same key', () => {
    const conn = openWatching();
    last().open();
    last().seat('key-1');
    const old = last();
    wake();
    expect(old.closedByClient).toBe(true);
    expect(sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', seatKey: 'key-1' }]);
    old.drop(1006); // the old socket finally reports its close: nobody listens
    expect(sockets).toHaveLength(2);
    last().seat('key-1');
    expect(conn.status).toEqual({ state: 'joined' });
  });

  it('skips the wait when the connection was already lost', () => {
    const conn = openWatching();
    last().open();
    last().seat();
    last().drop(1006);
    expect(conn.status).toMatchObject({ state: 'waiting' });
    wake();
    expect(sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
  });

  it('leaves a refusal, a takeover and a closed connection alone', () => {
    const refused = openWatching();
    last().open();
    last().receive({ t: 'error', text: 'The room is full.' });
    last().drop(1000);
    expect(refused.status.state).toBe('refused');
    wake();
    expect(sockets).toHaveLength(1);
    refused.close();
    wake();
    expect(sockets).toHaveLength(1);
  });

  it('notices a long gap between its own timer ticks (the computer slept)', () => {
    const conn = open();
    last().open();
    last().seat();
    vi.advanceTimersByTime(60_000); // ticks arrive on time: no wake
    expect(sockets).toHaveLength(1);
    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
  });

  it('stops watching when the connection is closed', () => {
    const conn = open();
    last().open();
    last().seat();
    conn.close();
    vi.setSystemTime(Date.now() + 10 * 60_000);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
  });
});

describe('closing', () => {
  it('closes the socket and never reconnects', () => {
    const conn = open();
    last().open();
    last().seat();
    conn.close();
    expect(last().closedByClient).toBe(true);
    last().drop(1000);
    expect(conn.status).toEqual({ state: 'closed' });
    vi.advanceTimersByTime(10 * 60_000);
    expect(sockets).toHaveLength(1);
    conn.retry();
    expect(sockets).toHaveLength(1);
  });

  it('cancels a pending reconnect', () => {
    const conn = open();
    last().drop();
    conn.close();
    vi.advanceTimersByTime(10 * 60_000);
    expect(sockets).toHaveLength(1);
  });

  it('ignores late events from a socket it has given up on', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    conn.onMessage((m) => got.push(m));
    const first = last();
    first.drop();
    conn.retry();
    first.drop(4001);
    first.receive({ t: 'log', text: 'late' });
    expect(conn.status).toEqual({ state: 'connecting' });
    expect(got).toEqual([]);
  });

  it('reports an address the browser cannot open instead of throwing', () => {
    const conn = connect('nonsense', 'ABCD', 'Ann', {
      seats,
      createSocket: () => {
        throw new SyntaxError('bad URL');
      },
    });
    expect(conn.status).toMatchObject({ state: 'refused' });
  });
});

describe('add-on messages', () => {
  it('passes attack cues and playmats on to listeners', () => {
    const got: string[] = [];
    open().onMessage((m) => got.push(m.t));
    last().open();
    last().seat();
    last().receive({ t: 'cue', cue: 'attack', from: 1, to: 0 });
    last().receive({ t: 'playmat', seat: 1, mat: null });
    expect(got).toEqual(['seat', 'cue', 'playmat']);
  });
});
