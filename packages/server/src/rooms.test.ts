// RoomRegistry and Room without sockets: idle clocks, the room limit, broadcasts, and the countdown
// that frees a lobby seat nobody is on. Fake connections, on a ManualClock.
import { describe, expect, it, vi } from 'vitest';
import type { AnyServerMsg, CardRef } from '@proxytable/shared';
import { act, drop, MIN, namedDeck, peer, registry, sit } from './testkit.js';
import type { Peer, Room, RoomRegistry } from './rooms.js';

/** A new room with `n` seated players, all connected. */
function open(reg: RoomRegistry, code: string, n = 1): { room: Room; peers: Peer[] } {
  const room = reg.create(code);
  if (!room) throw new Error(`could not create ${code}`);
  const peers = Array.from({ length: n }, (_, i) => sit(room, `P${i}`));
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
  for (let seat = 0; seat < room.seats; seat++) room.game.applyMessage(seat, { t: 'deck', cards, commanders: [] });
  room.game.applyMessage(0, { t: 'start' });
  if (!room.started) throw new Error('the game did not start');
}

const states = (got: AnyServerMsg[]) => got.filter((m) => m.t === 'state').length;
const roster = (room: Room) => room.game.viewFor(0).players.map((p) => [p.seat, p.name, p.hasDeck]);

describe('RoomRegistry idle clocks', () => {
  it('deletes an empty lobby after unstartedTtlMs, a one-seat game after soloTtlMs and a game after ttlMs', () => {
    const { reg, clock } = registry({ soloTtlMs: 5 * MIN });
    const rooms = [open(reg, 'LOBB'), open(reg, 'SOLO', 1), open(reg, 'GAME', 2)];
    start(rooms[1]!.room);
    start(rooms[2]!.room);
    for (const r of rooms) emptyOut(reg, r);
    const left = () => ['LOBB', 'SOLO', 'GAME'].filter((code) => reg.get(code));
    let elapsed = 0;
    for (const [at, codes] of [
      [2 * MIN - 1, ['LOBB', 'SOLO', 'GAME']],
      [2 * MIN, ['SOLO', 'GAME']],
      [5 * MIN - 1, ['SOLO', 'GAME']],
      [5 * MIN, ['GAME']],
      [30 * MIN - 1, ['GAME']],
      [30 * MIN, []],
    ] as const) {
      clock.advance(at - elapsed);
      elapsed = at;
      expect(left(), `after ${at} ms`).toEqual(codes);
    }
  });

  it('runs on the real timers and clock unless given others', () => {
    vi.useFakeTimers();
    try {
      const { reg } = registry({ timers: undefined, now: undefined });
      emptyOut(reg, open(reg, 'LOBB'));
      vi.advanceTimersByTime(2 * MIN);
      expect(reg.get('LOBB')).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a returning player cancels the clock', () => {
    const { reg, clock } = registry();
    const lobby = open(reg, 'LOBB');
    emptyOut(reg, lobby);
    clock.advance(MIN);
    lobby.room.attach(0, peer());
    reg.activate(lobby.room);
    clock.advance(10 * MIN);
    expect(reg.get('LOBB')).toBe(lobby.room);
  });
});

describe('RoomRegistry at the room limit', () => {
  it('evicts the oldest empty, unstarted room to make space, and its countdown with it', () => {
    const { reg, clock } = registry();
    const first = open(reg, 'AAAA');
    const second = open(reg, 'BBBB');
    open(reg, 'CCCC'); // occupied
    emptyOut(reg, second);
    emptyOut(reg, first); // emptied later, but created first: it is still the oldest
    const fresh = reg.create('DDDD');
    expect(fresh).not.toBeNull();
    expect([reg.size, reg.get('AAAA'), reg.get('BBBB'), reg.get('DDDD')]).toEqual([3, undefined, second.room, fresh]);
    expect(clock.pending).toBe(1); // only BBBB's countdown is still running
  });

  it('with no empty lobby, evicts an empty one-seat game first, then the game empty the longest', () => {
    const { reg, clock } = registry({ maxRooms: 4 });
    const older = open(reg, 'OLDR', 2);
    const newer = open(reg, 'NEWR', 2);
    const solo = open(reg, 'SOLO', 1);
    open(reg, 'BUSY'); // occupied: never evicted
    for (const r of [older, newer, solo]) start(r.room);
    emptyOut(reg, newer); // created later but empty longer
    clock.advance(1);
    emptyOut(reg, older);
    emptyOut(reg, solo);

    open(reg, 'NEW1');
    expect(reg.get('SOLO')).toBeUndefined();
    open(reg, 'NEW2');
    expect(reg.get('NEWR')).toBeUndefined();
    expect(reg.get('OLDR')).toBe(older.room);
    expect(reg.size).toBe(4);
    expect(clock.pending).toBe(1); // OLDR's countdown is the only one left
  });

  it('refuses only when every room has someone connected', () => {
    const { reg } = registry();
    open(reg, 'AAAA');
    const game = open(reg, 'GAME', 2);
    start(game.room);
    open(reg, 'CCCC');
    expect(reg.create('DDDD')).toBeNull();
    expect(reg.size).toBe(3);
    expect(reg.get('GAME')).toBe(game.room);
  });
});

describe('Room.broadcast', () => {
  it('sends a connection its state only when its view has changed', () => {
    const room = registry().reg.create('ABCD')!;
    const [ann, bob] = [sit(room, 'Ann'), sit(room, 'Bob')];
    expect([states(ann.got), states(bob.got)]).toEqual([2, 1]); // Ann saw Bob arrive

    room.broadcast(); // nothing happened
    act(room, bob, { t: 'draw', n: 1 }); // refused: an error for Bob only
    expect([states(ann.got), states(bob.got)]).toEqual([2, 1]);
    expect(bob.got.at(-1)).toEqual({ t: 'error', text: 'The game has not started yet.' });
    act(room, ann, { t: 'chat', text: 'hi' }); // in the log, so in every view
    expect([states(ann.got), states(bob.got)]).toEqual([3, 2]);

    // A new connection on a seat gets that seat's state even though the view is the same.
    const fresh = peer();
    room.attach(1, fresh);
    room.broadcast();
    expect(fresh.got.map((m) => m.t)).toEqual(['room', 'state']);
    expect(states(ann.got)).toBe(3);
  });

  it('carries on when a connection closes during it, and the one that left gets nothing more', () => {
    const room = registry().reg.create('ABCD')!;
    for (const name of ['Ann', 'Bob', 'Cat']) room.game.join(name);
    const peers = [peer(), peer(), peer()];
    // Bob's socket goes away while his state is being sent, as onClose would handle it.
    const send = peers[1]!.send;
    peers[1]!.send = (m) => {
      send(m);
      if (m.t !== 'state') return;
      room.detach(1, peers[1]!);
      room.game.disconnect(1);
    };
    peers.forEach((p, seat) => room.attach(seat, p));
    expect(() => room.broadcast()).not.toThrow();
    expect(peers.map((p) => states(p.got))).toEqual([1, 1, 1]);
    expect(room.connected).toBe(2);

    // Cat's view was made after Bob left, so only Ann still needs the news.
    room.broadcast();
    expect(peers.map((p) => states(p.got))).toEqual([2, 1, 1]);
    expect(peers.map((p) => p.of('log').filter((m) => m.text === 'Bob disconnected').length)).toEqual([1, 0, 1]);
  });
});

describe('a lobby seat nobody is on', () => {
  it('is freed after the grace period, and not before, leaving the others on their new seat numbers', () => {
    const { reg, clock } = registry();
    const room = reg.create('ABCD')!;
    const [ann, bob, cat] = [sit(room, 'Ann'), sit(room, 'Bob'), sit(room, 'Cat')];
    drop(room, bob);
    clock.advance(MIN - 1);
    expect(ann.view().players).toHaveLength(3);
    clock.advance(1);
    expect(ann.view().players.map((p) => p.name)).toEqual(['Ann', 'Cat']);
    expect(ann.got).toContainEqual({ t: 'log', text: 'Bob left' });
    expect([room.seatOf(cat), cat.view().seat]).toEqual([1, 1]);
    act(room, cat, namedDeck('Cat'));
    expect(roster(room)).toEqual([
      [0, 'Ann', false],
      [1, 'Cat', true],
    ]);
  });

  it('goes back to a player who returns in time, and the countdown stops', () => {
    const { reg, clock } = registry();
    const room = reg.create('ABCD')!;
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    drop(room, bob);
    clock.advance(MIN - 1);
    expect(sit(room, 'Bob', bob.seatKey).seatKey).toBe(bob.seatKey);
    clock.advance(10 * MIN);
    expect(ann.view().players).toHaveLength(2);
  });

  it('is kept during a game, and the start cannot be undone to free it', () => {
    const { reg, clock } = registry();
    const room = reg.create('ABCD')!;
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    act(room, ann, namedDeck('Ann'));
    act(room, bob, namedDeck('Bob'));
    drop(room, bob);
    clock.advance(MIN / 2);
    act(room, ann, { t: 'start' }); // a disconnected player with a deck is dealt in
    act(room, ann, { t: 'undo' });
    clock.advance(10 * MIN);
    expect(ann.view().started).toBe(true);
    expect(ann.view().players).toHaveLength(2);
  });

  it('is freed at once by leaving in the lobby, and kept when leaving a game', () => {
    const room = registry().reg.create('ABCD')!;
    const [ann, bob, cat] = [sit(room, 'Ann'), sit(room, 'Bob'), sit(room, 'Cat')];
    expect(room.vacate(bob)).toBe(true);
    expect([room.seatOf(bob), room.seatOf(cat)]).toEqual([-1, 1]);
    room.broadcast();
    expect(ann.view().players.map((p) => p.name)).toEqual(['Ann', 'Cat']);

    act(room, ann, namedDeck('Ann'));
    act(room, cat, namedDeck('Cat'));
    act(room, ann, { t: 'start' });
    expect(room.vacate(cat)).toBe(false);
    expect(room.seatOf(cat)).toBe(1);
    expect(ann.view().players).toHaveLength(2);
  });

  it('leaves no countdown behind when the room is deleted or the server stops, or after either', () => {
    for (const end of ['discard', 'dispose'] as const) {
      const { reg, clock } = registry();
      const room = reg.create('ABCD')!;
      drop(room, sit(room, 'Ann'));
      reg.release(room);
      if (end === 'discard') reg.discard(room);
      else reg.dispose();
      expect(clock.pending, end).toBe(0);
    }
    // Sockets still close during shutdown, after the registry is disposed.
    const { reg, clock } = registry();
    const room = reg.create('ABCD')!;
    const [ann, bob] = [sit(room, 'Ann'), sit(room, 'Bob')];
    reg.dispose();
    drop(room, ann);
    drop(room, bob);
    reg.release(room);
    expect(clock.pending).toBe(0);
  });
});
