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
  room.game.applyMessage(0, { t: 'deck', cards, commanders: [] });
  room.game.applyMessage(1, { t: 'deck', cards, commanders: [] });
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

  it('refuses when every room is occupied or has a game in progress', () => {
    const reg = registry();
    open(reg, 'AAAA'); // occupied
    const game = open(reg, 'GAME', 2);
    start(game.room);
    emptyOut(reg, game); // started but empty: kept
    open(reg, 'CCCC'); // occupied
    expect(reg.create('DDDD')).toBeNull();
    expect(reg.size).toBe(3);
    expect(reg.get('GAME')).toBe(game.room);
  });
});
