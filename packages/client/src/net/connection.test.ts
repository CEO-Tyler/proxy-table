import type { ServerMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { socketPool } from '../testing/netKit.js';
import { connect, retryDelayMs, serverUrl, type Connection, type ConnectionDeps, type ConnectionStatus } from './connection.js';
import { createSeatStore, memoryStrings, type SeatStore } from './seatStore.js';

let pool: ReturnType<typeof socketPool>;
let seats: SeatStore;

const open = (room = 'ABCD', deps: ConnectionDeps = {}): Connection =>
  connect('ws://table/ws', room, 'Ann', { seats, createSocket: pool.create, ...deps });
const last = () => pool.last();
const minutes = (n: number) => n * 60_000;
/** Opens the latest socket and seats it, as a server would. */
const seated = (key?: string) => {
  last().open();
  last().seat(key);
};

beforeEach(() => {
  vi.useFakeTimers();
  pool = socketPool();
  seats = createSeatStore(memoryStrings());
});
afterEach(() => {
  vi.useRealTimers();
});

describe('addresses and delays', () => {
  it('follows the page: ws for http, wss for https', () => {
    expect(serverUrl({ protocol: 'http:', host: '192.168.1.5:8787' })).toBe('ws://192.168.1.5:8787/ws');
    expect(serverUrl({ protocol: 'https:', host: 'table.example' })).toBe('wss://table.example/ws');
  });

  it.each([
    ['doubles from half a second, stops at 15 s', 1006, [500, 1000, 2000, 4000, 8000, 15000, 15000, 15000]],
    ['waits much longer after an abuse close (1008)', 1008, [5000, 10000, 20000, 40000, 60000, 60000, 60000, 60000]],
  ])('retry delay %s', (_name, code, expected) => {
    expect([0, 1, 2, 3, 4, 5, 6, 40].map((n) => retryDelayMs(n, code))).toEqual(expected);
  });
});

describe('joining', () => {
  it('sends nothing until the socket opens, then one join; the seat key is kept and every message passed on', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    const states: ConnectionStatus['state'][] = [];
    conn.onMessage((m) => got.push(m));
    conn.onStatus((s) => states.push(s.state));
    expect(conn.status).toEqual({ state: 'connecting' });
    expect(last().url).toBe('ws://table/ws');
    expect(last().sent).toEqual([]);
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', create: false }]);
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
    expect(last().sent[0]).toEqual({ t: 'join', room: 'ABCD', name: 'Ann', create: false, seatKey: 'mine' });
    open('QRST');
    last().open();
    expect(last().sent[0]).toEqual({ t: 'join', room: 'QRST', name: 'Ann', create: false });
  });

  it('ignores frames that are not server messages, and listeners that unsubscribed', () => {
    const conn = open();
    const got: ServerMsg[] = [];
    const gone: ServerMsg[] = [];
    conn.onMessage((m) => got.push(m));
    conn.onMessage((m) => gone.push(m))();
    last().open();
    for (const junk of ['not json', '[1,2]', 'null', '{"no":"type"}']) last().receive(junk);
    expect(got).toEqual([]);
    last().seat();
    expect(got.map((m) => m.t)).toEqual(['seat']);
    expect(gone).toEqual([]);
  });

  it('passes add-on messages (attack cue, playmat) on to listeners', () => {
    const got: string[] = [];
    open().onMessage((m) => got.push(m.t));
    seated();
    last().receive({ t: 'cue', cue: 'attack', from: 1, to: 0 });
    last().receive({ t: 'playmat', seat: 1, mat: null });
    expect(got).toEqual(['seat', 'cue', 'playmat']);
  });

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
    seated();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', create: false, seatKey: 'key-1' }]);
  });
});

describe('reconnecting', () => {
  it('rejoins the same seat after the connection is lost', () => {
    const conn = open();
    seated('k9');
    last().drop(1006);
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 500, code: 1006 });
    vi.advanceTimersByTime(499);
    expect(pool.sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(pool.sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', create: false, seatKey: 'k9' }]);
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
    seated();
    vi.advanceTimersByTime(30_000);
    last().drop();
    expect(conn.status).toMatchObject({ delayMs: 500 });
  });

  it('does not start over when the server drops the connection right after the join', () => {
    const conn = open();
    for (let i = 0; i < 4; i++) {
      if (i > 0) vi.advanceTimersByTime(minutes(1));
      seated();
      last().drop(1008);
    }
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 40_000, code: 1008 });
  });

  it('retry() skips the wait once, and does nothing while connected or connecting', () => {
    const conn = open();
    conn.retry();
    expect(pool.sockets).toHaveLength(1);
    seated();
    conn.retry();
    expect(pool.sockets).toHaveLength(1);
    last().drop();
    conn.retry();
    expect(pool.sockets).toHaveLength(2);
    vi.advanceTimersByTime(minutes(1));
    expect(pool.sockets).toHaveLength(2);
  });

  it('after a takeover (4001) never reconnects by itself, but can be taken back by asking', () => {
    const conn = open();
    seated('k');
    last().drop(4001);
    expect(conn.status).toEqual({ state: 'taken-over' });
    vi.advanceTimersByTime(minutes(10));
    expect(pool.sockets).toHaveLength(1);
    expect(conn.send({ t: 'draw', n: 1 })).toBe(false);
    conn.retry();
    expect(pool.sockets).toHaveLength(2);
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
    vi.advanceTimersByTime(minutes(10));
    expect(pool.sockets).toHaveLength(1);
  });

  it('retries after a pause when the server closes the socket itself with 1008', () => {
    const conn = open();
    last().open();
    last().receive({ t: 'error', text: 'Too many connections from your address.' });
    last().drop(1008);
    expect(conn.status).toEqual({ state: 'waiting', delayMs: 5000, code: 1008 });
    vi.advanceTimersByTime(5000);
    expect(pool.sockets).toHaveLength(2);
  });

  it.each([
    ['an error after the seat is a refused action', true],
    ['a seat after the error means the join worked', false],
  ])('%s, not a refused join', (_name, seatFirst) => {
    const conn = open();
    last().open();
    if (seatFirst) last().seat();
    last().receive({ t: 'error', text: 'You can only act on your own cards.' });
    if (!seatFirst) last().seat();
    vi.advanceTimersByTime(5000);
    expect(conn.status).toEqual({ state: 'joined' });
    expect(last().closedByClient).toBe(false);
  });

  it('reports an address the browser cannot open instead of throwing', () => {
    const conn = open('ABCD', {
      createSocket: () => {
        throw new SyntaxError('bad URL');
      },
    });
    expect(conn.status).toMatchObject({ state: 'refused' });
  });
});

describe('creating a room', () => {
  it('sends create with the kind and the name, learns the room from the answer, and comes back to it with a join', () => {
    const conn = open('', { create: { mode: 'rules', roomName: 'Friday pod' } });
    expect(conn.room).toBe('');
    last().open();
    expect(last().sent).toEqual([{ t: 'create', name: 'Ann', mode: 'rules', roomName: 'Friday pod' }]);
    last().receive({ t: 'seat', seatKey: 'host-key', seat: 0, room: 'QWER' });
    expect(conn.room).toBe('QWER');
    expect(conn.status).toEqual({ state: 'joined' });
    expect(conn.replacedSeat).toBe(false);
    expect(seats.seatKey('QWER')).toBe('host-key');
    // The line drops: the room exists now, so this is a join like any other, never a second room.
    last().drop();
    vi.advanceTimersByTime(500);
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'QWER', name: 'Ann', create: false, seatKey: 'host-key' }]);
  });

  it('leaves the room name out when none was typed', () => {
    open('', { create: { mode: 'manual', roomName: '' } });
    last().open();
    expect(last().sent).toEqual([{ t: 'create', name: 'Ann', mode: 'manual' }]);
  });

  it('a join never asks for a room to be made: one that is gone is refused, and nothing is retried', () => {
    const conn = open('GONE');
    last().open();
    expect(last().sent[0]).toMatchObject({ t: 'join', room: 'GONE', create: false });
    last().receive({ t: 'error', text: 'That room is no longer open.' });
    vi.advanceTimersByTime(1000);
    last().drop(1000);
    expect(conn.status).toEqual({ state: 'refused', text: 'That room is no longer open.' });
    vi.advanceTimersByTime(minutes(5));
    expect(pool.sockets).toHaveLength(1);
  });
});

describe('watching', () => {
  it('joins with spectate and no seat key, is seated by the spectator answer and keeps no key', () => {
    seats.setSeatKey('ABCD', 'mine');
    const conn = open('ABCD', { spectate: true });
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: '', spectate: true }]);
    expect(conn.spectator).toBe(true);
    last().receive({ t: 'spectator', room: 'ABCD' });
    expect(conn.status).toEqual({ state: 'joined' });
    expect(seats.seatKey('ABCD')).toBe('mine');
  });
});

describe('a seat the server no longer knows', () => {
  it('is reported when the server answers a kept key with a different one', () => {
    seats.setSeatKey('ABCD', 'old-key');
    const conn = open();
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', create: false, seatKey: 'old-key' }]);
    last().seat('new-key');
    expect(conn.replacedSeat).toBe(true);
    expect(seats.seatKey('ABCD')).toBe('new-key');
  });

  it('is not reported for a first join or when the key was honoured', () => {
    const conn = open();
    seated('key-1');
    expect(conn.replacedSeat).toBe(false);
    last().drop(1006);
    vi.advanceTimersByTime(500);
    seated('key-1');
    expect(conn.replacedSeat).toBe(false);
  });
});

describe('waking up after sleep', () => {
  let wake: () => void;
  const openWatching = () =>
    open('ABCD', {
      watchWake: (cb) => {
        wake = cb;
        return () => {};
      },
    });

  it('replaces a seated socket that may be dead, joining again with the same key', () => {
    const conn = openWatching();
    seated('key-1');
    const old = last();
    wake();
    expect(old.closedByClient).toBe(true);
    expect(pool.sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
    last().open();
    expect(last().sent).toEqual([{ t: 'join', room: 'ABCD', name: 'Ann', create: false, seatKey: 'key-1' }]);
    old.drop(1006); // the old socket finally reports its close: nobody listens
    expect(pool.sockets).toHaveLength(2);
    last().seat('key-1');
    expect(conn.status).toEqual({ state: 'joined' });
  });

  it('skips the wait when the connection was already lost', () => {
    const conn = openWatching();
    seated();
    last().drop(1006);
    expect(conn.status).toMatchObject({ state: 'waiting' });
    wake();
    expect(pool.sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
  });

  it('leaves a refusal and a closed connection alone', () => {
    const refused = openWatching();
    last().open();
    last().receive({ t: 'error', text: 'The room is full.' });
    last().drop(1000);
    expect(refused.status.state).toBe('refused');
    wake();
    expect(pool.sockets).toHaveLength(1);
    refused.close();
    wake();
    expect(pool.sockets).toHaveLength(1);
  });

  it('notices a long gap between its own timer ticks (the computer slept)', () => {
    const conn = open();
    seated();
    vi.advanceTimersByTime(minutes(1)); // ticks arrive on time: no wake
    expect(pool.sockets).toHaveLength(1);
    vi.setSystemTime(Date.now() + minutes(10));
    vi.advanceTimersByTime(5000);
    expect(pool.sockets).toHaveLength(2);
    expect(conn.status).toEqual({ state: 'connecting' });
  });

  it('stops watching when the connection is closed', () => {
    const conn = open();
    seated();
    conn.close();
    vi.setSystemTime(Date.now() + minutes(10));
    vi.advanceTimersByTime(minutes(1));
    expect(pool.sockets).toHaveLength(1);
  });
});

describe('closing', () => {
  it('closes the socket and never reconnects, even on retry()', () => {
    const conn = open();
    seated();
    conn.close();
    expect(last().closedByClient).toBe(true);
    last().drop(1000);
    expect(conn.status).toEqual({ state: 'closed' });
    vi.advanceTimersByTime(minutes(10));
    conn.retry();
    expect(pool.sockets).toHaveLength(1);
  });

  it('cancels a pending reconnect', () => {
    const conn = open();
    last().drop();
    conn.close();
    vi.advanceTimersByTime(minutes(10));
    expect(pool.sockets).toHaveLength(1);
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
});
