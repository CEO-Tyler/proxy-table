// Getting a seat back without its seat key (a closed tab, a crashed browser), and names at one table.
import { describe, expect, it } from 'vitest';
import type { Game } from './game.js';
import { drain, joined, newGame, started } from './game/testkit.js';
import { seatToReclaim } from './reclaim.js';

const refusal = (result: ReturnType<Game['join']>): string => {
  if (!('error' in result)) throw new Error(`seated at ${result.seat}`);
  return result.error;
};
const names = (game: Game): string[] => game.viewFor(0).players.map((p) => p.name);
function lobby(...players: string[]): Game {
  const game = newGame();
  for (const name of players) joined(game, name);
  return game;
}

describe('rejoining a started game by name', () => {
  it('takes the disconnected seat of that name, whatever the case and spacing, with a new key, and tells everyone', () => {
    const { game, b } = started();
    const hand = game.viewFor(1).hand;
    game.disconnect(1);
    drain(game, 0);
    expect(game.join('  bOB ')).toEqual({ seat: 1, seatKey: 'key-3' });
    expect(game.viewFor(1).hand).toEqual(hand);
    expect(game.viewFor(1).players[1]).toMatchObject({ name: 'Bob', connected: true });
    expect([game.seatOfKey(b.seatKey), game.seatOfKey('key-3')]).toEqual([-1, 1]);

    const line = "Bob's seat was rejoined from a new browser";
    expect(drain(game, 0)).toEqual([{ t: 'log', text: line }]);
    expect(game.viewFor(0).log.at(-1)).toBe(line);
    // The hand goes to that seat alone.
    expect(hand.every((c) => c.ref!.name.startsWith('P1-Card-'))).toBe(true);
    expect(JSON.stringify(game.viewFor(0))).not.toContain('P1-Card-');
    expect(JSON.stringify(game.viewFor(1))).not.toContain('P0-Card-');
  });

  it('works with a key the room no longer knows', () => {
    const { game } = started();
    game.disconnect(1);
    expect(game.join('Bob', 'key-from-long-ago')).toMatchObject({ seat: 1 });
  });

  it('never claims a connected seat, and leaves its key working', () => {
    const { game, b } = started();
    expect(refusal(game.join('Bob'))).toMatch(/Bob.*still connected/i);
    expect(refusal(game.join('ann', 'wrong-key'))).toMatch(/still connected/i);
    expect(game.seatOfKey(b.seatKey)).toBe(1);
    expect(drain(game, 0)).toEqual([]);
  });

  it.each(['Bobby', 'Bo', '', '   '])('asks for the exact name when no seat is called %j', (name) => {
    const { game } = started();
    game.disconnect(1);
    expect(refusal(game.join(name))).toBe(
      'The game has already started and takes no new players. To get your seat back, join with the exact name you played as.',
    );
    expect(game.viewFor(0).players[1]!.connected).toBe(false);
  });

  it('refuses a name that two disconnected seats share (seats from before names had to differ)', () => {
    const seats = [
      { name: 'Sam', connected: false },
      { name: 'sam', connected: false },
      { name: 'Ann', connected: true },
    ];
    expect(seatToReclaim(seats, 'Sam')).toEqual({ error: expect.stringMatching(/Two disconnected players are called "Sam"/) });
    seats[0]!.connected = true; // one of them coming back by key settles it
    expect(seatToReclaim(seats, 'Sam')).toBe(1);
  });
});

describe('names at one table', () => {
  it('refuses a second player with a seated name, whatever the case and spacing', () => {
    const game = lobby('Ann', 'Bob');
    expect(refusal(game.join('  aNN '))).toBe('Someone called "Ann" is already at this table. Join with a different name.');
    expect(names(game)).toEqual(['Ann', 'Bob']);
    expect(game.join('Anne')).toMatchObject({ seat: 2 });
  });

  it('gives a disconnected lobby seat back to a join under its name', () => {
    const game = lobby('Ann', 'Bob');
    game.disconnect(1);
    expect(game.join('bob')).toEqual({ seat: 1, seatKey: 'key-3' });
    expect(names(game)).toEqual(['Ann', 'Bob']);
    expect(game.viewFor(0).players[1]!.connected).toBe(true);
  });

  it('a player who gives no name gets a "Player N" nobody else has', () => {
    const game = lobby('', '');
    expect(names(game)).toEqual(['Player 1', 'Player 2']);
    game.removeSeat(0);
    expect(game.join('')).toMatchObject({ seat: 1 });
    expect(names(game)).toEqual(['Player 2', 'Player 1']);
  });

  it('a rejoin with the seat key takes the new name, in the lobby and in a game', () => {
    const game = lobby('Ann', 'Bob');
    game.disconnect(1);
    expect(game.join(' Robert ', 'key-2')).toEqual({ seat: 1, seatKey: 'key-2' });
    expect(names(game)).toEqual(['Ann', 'Robert']);
    expect(game.viewFor(0).log.at(-1)).toBe('Bob reconnected as Robert');

    const { game: playing, b } = started();
    expect(playing.join('Bobby', b.seatKey)).toEqual(b);
    expect(names(playing)[1]).toBe('Bobby');
    playing.join('BOBBY', b.seatKey); // a change of case is still a new name for the same seat
    expect(names(playing)[1]).toBe('BOBBY');
  });

  it.each(['ann ', '', 'x'.repeat(33)])('a rejoin with the seat key keeps the old name when the new one, %j, is taken or unusable', (name) => {
    const game = lobby('Ann', 'Bob');
    expect(game.join(name, 'key-2')).toEqual({ seat: 1, seatKey: 'key-2' });
    expect(names(game)).toEqual(['Ann', 'Bob']);
    expect(game.viewFor(0).log.at(-1)).toBe('Bob reconnected');
  });
});
