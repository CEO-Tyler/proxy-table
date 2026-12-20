// Freeing lobby seats: leaving, and the countdown for a seat nobody comes back to. Seat numbers move
// when a seat is freed, so these check that everything follows its player.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardRef, ClientMsg, PlayerView, ServerMsg } from '@proxytable/shared';
import { Game } from './game.js';
import { RoomRegistry, type Peer, type Room } from './rooms.js';

const keys = (): (() => string) => {
  let n = 0;
  return () => `key-${++n}`;
};
const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });
const deckOf = (who: string): Extract<ClientMsg, { t: 'deck' }> => ({
  t: 'deck',
  cards: Array.from({ length: 20 }, (_, i) => ref(`${who}-card-${i}`)),
  commanders: [ref(`${who}-boss`)],
});

const newGame = (): Game => new Game({ rng: () => 0.3, newSeatKey: keys() });

function join(game: Game, name: string, seatKey?: string): { seat: number; seatKey: string } {
  const joined = game.join(name, seatKey);
  if ('error' in joined) throw new Error(joined.error);
  return joined;
}

function table(...names: string[]): { game: Game; keys: string[] } {
  const game = newGame();
  return { game, keys: names.map((name) => join(game, name).seatKey) };
}

const roster = (view: PlayerView): [number, string, boolean][] => view.players.map((p) => [p.seat, p.name, p.hasDeck]);

describe('freeing a seat before the game', () => {
  it('moves the seats after a middle seat down, each keeping its key and deck', () => {
    const { game, keys } = table('Ann', 'Bob', 'Cat');
    game.applyMessage(0, deckOf('Ann'));
    game.applyMessage(2, deckOf('Cat'));

    expect(game.removeSeat(1)).toBe(true);
    expect(roster(game.viewFor(0))).toEqual([
      [0, 'Ann', true],
      [1, 'Cat', true],
    ]);
    expect(game.seatOfKey(keys[2]!)).toBe(1);
    expect(game.seatOfKey(keys[1]!)).toBe(-1);
    expect(join(game, 'Cat', keys[2])).toEqual({ seat: 1, seatKey: keys[2] });
    expect(join(game, 'Dee').seat).toBe(2);
    expect(game.viewFor(0).log).toContain('Bob left');
  });

  it('deals and takes turns among those left, and shows nobody another hand', () => {
    const { game } = table('Ann', 'Bob', 'Cat');
    for (const [seat, name] of ['Ann', 'Bob', 'Cat'].entries()) game.applyMessage(seat, deckOf(name));
    game.removeSeat(1);
    game.applyMessage(1, { t: 'start' });

    const ann = game.viewFor(0);
    const cat = game.viewFor(1);
    expect(ann.started).toBe(true);
    expect(ann.players).toHaveLength(2);
    expect(ann.hand).toHaveLength(7);
    expect(ann.hand.every((c) => c.owner === 0 && c.ref!.name.startsWith('Ann-'))).toBe(true);
    expect(cat.hand.every((c) => c.owner === 1 && c.ref!.name.startsWith('Cat-'))).toBe(true);
    expect(ann.players[1]!.zones.command[0]).toMatchObject({ owner: 1, ref: { name: 'Cat-boss' } });
    expect(JSON.stringify(ann)).not.toContain('Cat-card-');
    expect(JSON.stringify(cat)).not.toContain('Ann-card-');
    expect(JSON.stringify([ann, cat])).not.toContain('Bob-card-');

    const first = ann.turn!.activeSeat;
    game.applyMessage(first, { t: 'passTurn' });
    expect(game.viewFor(0).turn!.activeSeat).toBe(1 - first);
    game.applyMessage(1 - first, { t: 'passTurn' });
    expect(game.viewFor(0).turn!.activeSeat).toBe(first);
  });

  it('can empty the room completely, and the next player starts it afresh', () => {
    const { game, keys } = table('Ann', 'Bob');
    game.applyMessage(0, deckOf('Ann'));
    expect(game.removeSeat(0)).toBe(true);
    expect(game.removeSeat(0)).toBe(true);
    expect(game.removeSeat(0)).toBe(false);
    expect(game.viewFor(-1).players).toEqual([]);

    // The old key is unknown now: the player simply joins as new.
    const back = join(game, 'Ann', keys[0]);
    expect(back.seat).toBe(0);
    expect(back.seatKey).not.toBe(keys[0]);
    expect(roster(game.viewFor(0))).toEqual([[0, 'Ann', false]]);
  });

  it('keeps every seat once the game has started', () => {
    const { game } = table('Ann', 'Bob');
    game.applyMessage(0, deckOf('Ann'));
    game.applyMessage(1, deckOf('Bob'));
    game.applyMessage(0, { t: 'start' });
    expect(game.removeSeat(1)).toBe(false);
    expect(game.viewFor(0).players).toHaveLength(2);
  });

  it('takes queued messages along to the new seat number', () => {
    const { game } = table('Ann', 'Bob', 'Cat');
    game.takeMessages(2);
    game.applyMessage(2, { t: 'draw', n: 1 }); // refused: an error waits for Cat
    game.removeSeat(0);
    expect(game.takeMessages(1)).toEqual([
      { t: 'error', text: 'The game has not started yet.' },
      { t: 'log', text: 'Ann left' },
    ]);
  });

  it('cannot be undone back into the old seating', () => {
    const { game } = table('Ann', 'Bob');
    game.applyMessage(0, deckOf('Ann'));
    game.removeSeat(1);
    game.takeMessages(0);
    game.applyMessage(0, { t: 'undo' });
    expect(game.takeMessages(0)).toEqual([{ t: 'error', text: expect.stringMatching(/nothing to undo/i) }]);
    expect(roster(game.viewFor(0))).toEqual([[0, 'Ann', true]]);
  });
});

// ---- the room: connections and countdowns ----------------------------------------------------

const GRACE = 60_000;
const MIN = 60_000;

function openRoom(): { reg: RoomRegistry; room: Room } {
  const reg = new RoomRegistry({
    ttlMs: 30 * MIN,
    unstartedTtlMs: 2 * MIN,
    maxRooms: 3,
    seatGraceMs: GRACE,
    makeGame: newGame,
  });
  return { reg, room: reg.create('ABCD')! };
}

interface Sitter {
  peer: Peer;
  got: ServerMsg[];
  seatKey: string;
  view(): PlayerView;
}

function sit(room: Room, name: string, seatKey?: string): Sitter {
  const got: ServerMsg[] = [];
  const peer: Peer = { send: (m) => void got.push(m), evict() {} };
  const joined = join(room.game, name, seatKey);
  room.attach(joined.seat, peer);
  room.broadcast();
  return {
    peer,
    got,
    seatKey: joined.seatKey,
    view: () => got.flatMap((m) => (m.t === 'state' ? [m.view] : [])).at(-1)!,
  };
}

/** The socket closes, as the server handles it. */
function drop(room: Room, sitter: Sitter): void {
  const seat = room.seatOf(sitter.peer);
  room.detach(seat, sitter.peer);
  room.game.disconnect(seat);
  room.broadcast();
}

function act(room: Room, sitter: Sitter, msg: ClientMsg): void {
  room.game.applyMessage(room.seatOf(sitter.peer), msg);
  room.broadcast();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('a lobby seat nobody is on', () => {
  it('is freed after the grace period, and not before', () => {
    vi.useFakeTimers();
    const { room } = openRoom();
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    drop(room, bob);

    vi.advanceTimersByTime(GRACE - 1);
    expect(ann.view().players).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(roster(ann.view())).toEqual([[0, 'Ann', false]]);
    expect(ann.got).toContainEqual({ t: 'log', text: 'Bob left' });
  });

  it('goes back to a player who returns in time, and the countdown stops', () => {
    vi.useFakeTimers();
    const { room } = openRoom();
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    drop(room, bob);
    vi.advanceTimersByTime(GRACE - 1);
    const back = sit(room, 'Bob', bob.seatKey);
    expect(back.seatKey).toBe(bob.seatKey);
    vi.advanceTimersByTime(10 * GRACE);
    expect(ann.view().players).toHaveLength(2);
  });

  it('leaves the connections behind it on their new seat numbers', () => {
    vi.useFakeTimers();
    const { room } = openRoom();
    sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    const cat = sit(room, 'Cat');
    drop(room, bob);
    vi.advanceTimersByTime(GRACE);

    expect(room.seatOf(cat.peer)).toBe(1);
    expect(cat.view().seat).toBe(1);
    act(room, cat, deckOf('Cat'));
    expect(roster(cat.view())).toEqual([
      [0, 'Ann', false],
      [1, 'Cat', true],
    ]);
  });

  it('is kept during a game, and the start cannot be undone to free it', () => {
    vi.useFakeTimers();
    const { room } = openRoom();
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    act(room, ann, deckOf('Ann'));
    act(room, bob, deckOf('Bob'));
    drop(room, bob);
    vi.advanceTimersByTime(GRACE / 2);
    act(room, ann, { t: 'start' }); // a disconnected player with a deck is dealt in
    vi.advanceTimersByTime(10 * GRACE);
    expect(ann.view().started).toBe(true);
    expect(ann.view().players).toHaveLength(2);

    act(room, ann, { t: 'undo' });
    expect(ann.view().started).toBe(true);
    vi.advanceTimersByTime(10 * GRACE);
    expect(ann.view().players).toHaveLength(2);
  });

  it('is freed at once by leaving in the lobby, and kept when leaving a game', () => {
    const { room } = openRoom();
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    const cat = sit(room, 'Cat');
    expect(room.vacate(bob.peer)).toBe(true);
    expect(room.seatOf(bob.peer)).toBe(-1);
    expect(room.seatOf(cat.peer)).toBe(1);
    room.broadcast();
    expect(ann.view().players.map((p) => p.name)).toEqual(['Ann', 'Cat']);

    act(room, ann, deckOf('Ann'));
    act(room, cat, deckOf('Cat'));
    act(room, ann, { t: 'start' });
    expect(room.vacate(cat.peer)).toBe(false);
    expect(room.seatOf(cat.peer)).toBe(1);
    expect(ann.view().players).toHaveLength(2);
  });

  it('leaves no countdown behind when the room is deleted or the server stops', () => {
    vi.useFakeTimers();
    const first = openRoom();
    const ann = sit(first.room, 'Ann');
    drop(first.room, ann);
    first.reg.release(first.room);
    first.reg.discard(first.room);
    expect(vi.getTimerCount()).toBe(0);

    const second = openRoom();
    const bob = sit(second.room, 'Bob');
    drop(second.room, bob);
    second.reg.release(second.room);
    second.reg.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts no countdown once the room has been disposed, as sockets close during shutdown', () => {
    vi.useFakeTimers();
    const { reg, room } = openRoom();
    const ann = sit(room, 'Ann');
    const bob = sit(room, 'Bob');
    reg.dispose();
    drop(room, ann);
    drop(room, bob);
    reg.release(room);
    expect(vi.getTimerCount()).toBe(0);
  });
});
