import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardRef, ServerMsg } from '@proxytable/shared';
import { Game } from './game.js';
import { RoomRegistry, type Peer, type RegistryOptions, type Room } from './rooms.js';

const MIN = 60_000;
const peer = (): Peer => ({ send() {}, evict() {} });

function registry(over: Partial<RegistryOptions> = {}): RoomRegistry {
  return new RoomRegistry({
    ttlMs: 30 * MIN,
    unstartedTtlMs: 2 * MIN,
    maxRooms: 3,
    seatGraceMs: 60_000,
    makeGame: () => new Game({ rng: () => 0.5 }),
    ...over,
  });
}

/** A new room with `n` seated players, all connected. */
function open(reg: RoomRegistry, code: string, n = 1): { room: Room; peers: Peer[] } {
  const room = reg.create(code);
  if (!room) throw new Error(`could not create ${code}`);
  const peers: Peer[] = [];
  for (let seat = 0; seat < n; seat++) {
    const joined = room.game.join(`P${seat}`);
    if ('error' in joined) throw new Error(joined.error);
    const p = peer();
    room.attach(seat, p);
    peers.push(p);
  }
  reg.activate(room);
  return { room, peers };
}

/** Everyone leaves: the room is left with no connected seat. */
function emptyOut(reg: RoomRegistry, { room, peers }: { room: Room; peers: Peer[] }): void {
  peers.forEach((p, seat) => room.detach(seat, p));
  reg.release(room);
}

function start(room: Room): void {
  const cards: CardRef[] = Array.from({ length: 20 }, (_, i) => ({ name: `Card ${i}`, set: 'T', num: String(i) }));
  for (let seat = 0; seat < room.game.seatStatus().length; seat++) room.game.applyMessage(seat, { t: 'deck', cards, commanders: [] });
  room.game.applyMessage(0, { t: 'start' });
  if (!room.started) throw new Error('the game did not start');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('RoomRegistry idle clocks', () => {
  it('deletes an empty lobby after unstartedTtlMs but keeps a started game until ttlMs', () => {
    vi.useFakeTimers();
    const reg = registry();
    const lobby = open(reg, 'LOBB');
    const game = open(reg, 'GAME', 2);
    start(game.room);
    emptyOut(reg, lobby);
    emptyOut(reg, game);
    expect(reg.size).toBe(2);

    vi.advanceTimersByTime(2 * MIN - 1);
    expect(reg.size).toBe(2);
    vi.advanceTimersByTime(1);
    expect(reg.size).toBe(1);
    expect(reg.get('GAME')).toBeDefined();

    vi.advanceTimersByTime(28 * MIN - 1);
    expect(reg.get('GAME')).toBeDefined();
    vi.advanceTimersByTime(1);
    expect(reg.size).toBe(0);
  });

  it('deletes an empty started game with one seat after soloTtlMs, sooner than a real game', () => {
    vi.useFakeTimers();
    const reg = registry({ soloTtlMs: 5 * MIN });
    const solo = open(reg, 'SOLO', 1);
    const game = open(reg, 'GAME', 2);
    start(solo.room);
    start(game.room);
    emptyOut(reg, solo);
    emptyOut(reg, game);

    vi.advanceTimersByTime(5 * MIN - 1);
    expect(reg.size).toBe(2);
    vi.advanceTimersByTime(1);
    expect(reg.get('SOLO')).toBeUndefined();
    vi.advanceTimersByTime(25 * MIN - 1);
    expect(reg.get('GAME')).toBe(game.room);
    vi.advanceTimersByTime(1);
    expect(reg.size).toBe(0);
  });

  it('a returning player cancels the clock', () => {
    vi.useFakeTimers();
    const reg = registry();
    const lobby = open(reg, 'LOBB');
    emptyOut(reg, lobby);
    vi.advanceTimersByTime(MIN);
    lobby.room.attach(0, peer());
    reg.activate(lobby.room);
    vi.advanceTimersByTime(10 * MIN);
    expect(reg.get('LOBB')).toBe(lobby.room);
  });
});

describe('Room.broadcast', () => {
  it('sends a connection its state only when its view has changed', () => {
    const reg = registry();
    const room = reg.create('ABCD')!;
    room.game.join('Ann');
    room.game.join('Bob');
    const got: ServerMsg[][] = [[], []];
    const peers = got.map((list): Peer => ({ send: (m) => void list.push(m), evict() {} }));
    peers.forEach((p, seat) => room.attach(seat, p));
    room.broadcast();
    const states = (seat: number) => got[seat]!.filter((m) => m.t === 'state').length;
    expect([states(0), states(1)]).toEqual([1, 1]);

    room.broadcast(); // nothing happened
    room.game.applyMessage(1, { t: 'draw', n: 1 }); // refused: an error for Bob only
    room.broadcast();
    expect([states(0), states(1)]).toEqual([1, 1]);
    expect(got[1]!.at(-1)).toEqual({ t: 'error', text: 'The game has not started yet.' });

    room.game.applyMessage(0, { t: 'chat', text: 'hi' }); // in the log, so in every view
    room.broadcast();
    expect([states(0), states(1)]).toEqual([2, 2]);

    // A new connection on a seat gets that seat's state even though the view is the same.
    const fresh: ServerMsg[] = [];
    room.attach(1, { send: (m) => void fresh.push(m), evict() {} });
    room.broadcast();
    expect(fresh.map((m) => m.t)).toEqual(['state']);
    expect(states(0)).toBe(2);
  });
});

describe('a connection closing during a broadcast', () => {
  it('does not stop the others getting theirs', () => {
    const reg = registry();
    const room = reg.create('ABCD')!;
    for (const name of ['Ann', 'Bob', 'Cat']) room.game.join(name);
    const got: ServerMsg[][] = [[], [], []];
    const peers: Peer[] = got.map((list, seat) => ({
      send: (m) => {
        list.push(m);
        // Bob's socket goes away while his state is being sent, as onClose would handle it.
        if (seat === 1 && m.t === 'state') {
          room.detach(1, peers[1]!);
          room.game.disconnect(1);
        }
      },
      evict() {},
    }));
    peers.forEach((p, seat) => room.attach(seat, p));
    expect(() => room.broadcast()).not.toThrow();
    expect(got.map((list) => list.filter((m) => m.t === 'state').length)).toEqual([1, 1, 1]);
    expect(room.connected).toBe(2);

    // Cat's view was made after Bob left, so only Ann still needs the news, and Bob gets nothing.
    room.broadcast();
    expect(got.map((list) => list.filter((m) => m.t === 'state').length)).toEqual([2, 1, 1]);
    for (const seat of [0, 2]) expect(got[seat]).toContainEqual({ t: 'log', text: 'Bob disconnected' });
    expect(got[1]).not.toContainEqual({ t: 'log', text: 'Bob disconnected' });
  });
});

describe('RoomRegistry at the room limit', () => {
  it('evicts the oldest empty, unstarted room to make space', () => {
    vi.useFakeTimers();
    const reg = registry();
    const first = open(reg, 'AAAA');
    const second = open(reg, 'BBBB');
    open(reg, 'CCCC'); // occupied
    emptyOut(reg, second);
    emptyOut(reg, first); // emptied later, but created first: it is still the oldest
    expect(reg.size).toBe(3);

    const fresh = reg.create('DDDD');
    expect(fresh).not.toBeNull();
    expect(reg.size).toBe(3);
    expect(reg.get('AAAA')).toBeUndefined();
    expect(reg.get('BBBB')).toBe(second.room);
    expect(reg.get('DDDD')).toBe(fresh);

    // The evicted room's countdown was cancelled with it; only BBBB's is still running.
    expect(vi.getTimerCount()).toBe(1);
  });

  it('with no empty lobby, evicts an empty one-seat game first, then the game empty the longest', () => {
    vi.useFakeTimers();
    const reg = registry({ maxRooms: 4 });
    const older = open(reg, 'OLDR', 2);
    const newer = open(reg, 'NEWR', 2);
    const solo = open(reg, 'SOLO', 1);
    open(reg, 'BUSY'); // occupied: never evicted
    for (const r of [older, newer, solo]) start(r.room);
    emptyOut(reg, newer); // created later but empty longer
    vi.advanceTimersByTime(MIN);
    emptyOut(reg, older);
    emptyOut(reg, solo);

    open(reg, 'NEW1');
    expect(reg.get('SOLO')).toBeUndefined();
    open(reg, 'NEW2');
    expect(reg.get('NEWR')).toBeUndefined();
    expect(reg.get('OLDR')).toBe(older.room);
    expect(reg.size).toBe(4);
    // The evicted rooms' countdowns went with them: OLDR's is the only one left.
    expect(vi.getTimerCount()).toBe(1);
  });

  it('refuses only when every room has someone connected', () => {
    const reg = registry();
    open(reg, 'AAAA');
    const game = open(reg, 'GAME', 2);
    start(game.room);
    open(reg, 'CCCC');
    expect(reg.create('DDDD')).toBeNull();
    expect(reg.size).toBe(3);
    expect(reg.get('GAME')).toBe(game.room);
  });
});
