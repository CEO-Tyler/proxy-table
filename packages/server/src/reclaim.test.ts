// Getting a seat back in a started game without its seat key: a closed tab or a crashed browser.
import { describe, expect, it } from 'vitest';
import type { CardRef, ServerMsg } from '@proxytable/shared';
import { Game } from './game.js';

const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });

/** A started game; seat i holds cards named `S<i>-card-n`. */
function started(...names: string[]): { game: Game; keys: string[] } {
  let n = 0;
  const game = new Game({ rng: () => 0.4, newSeatKey: () => `key-${++n}` });
  const keys = names.map((name) => {
    const joined = game.join(name);
    if ('error' in joined) throw new Error(joined.error);
    return joined.seatKey;
  });
  names.forEach((_, seat) => {
    game.applyMessage(seat, { t: 'deck', cards: Array.from({ length: 20 }, (_, i) => ref(`S${seat}-card-${i}`)), commanders: [] });
  });
  game.applyMessage(0, { t: 'start' });
  names.forEach((_, seat) => game.takeMessages(seat));
  return { game, keys };
}

const logs = (messages: ServerMsg[]): string[] => messages.flatMap((m) => (m.t === 'log' ? [m.text] : []));
const refusal = (result: ReturnType<Game['join']>): string => {
  if (!('error' in result)) throw new Error(`seated at ${result.seat}`);
  return result.error;
};

describe('rejoining a started game by name', () => {
  it('takes the disconnected seat of that name, whatever the case and spacing, with a new key', () => {
    const { game, keys } = started('Ann', 'Bob');
    const hand = game.viewFor(1).hand;
    game.disconnect(1);
    game.takeMessages(0);

    const back = game.join('  bOB ');
    expect(back).toEqual({ seat: 1, seatKey: 'key-3' });
    expect(game.viewFor(1).hand).toEqual(hand);
    expect(game.viewFor(1).players[1]).toMatchObject({ name: 'Bob', connected: true });
    expect(game.seatOfKey(keys[1]!)).toBe(-1);
    expect(game.seatOfKey('key-3')).toBe(1);
  });

  it('tells everyone, and shows the hand to that seat alone', () => {
    const { game } = started('Ann', 'Bob');
    game.disconnect(1);
    game.takeMessages(0);
    game.join('Bob');

    const line = "Bob's seat was rejoined from a new browser";
    expect(logs(game.takeMessages(0))).toEqual([line]);
    expect(game.viewFor(0).log.at(-1)).toBe(line);
    expect(JSON.stringify(game.viewFor(0))).not.toContain('S1-card-');
    expect(game.viewFor(1).hand.every((c) => c.ref!.name.startsWith('S1-card-'))).toBe(true);
    expect(JSON.stringify(game.viewFor(1))).not.toContain('S0-card-');
  });

  it('works with a key the room no longer knows', () => {
    const { game } = started('Ann', 'Bob');
    game.disconnect(1);
    expect(game.join('Bob', 'key-from-long-ago')).toMatchObject({ seat: 1 });
  });

  it('never claims a connected seat, and leaves its key working', () => {
    const { game, keys } = started('Ann', 'Bob');
    game.takeMessages(0);
    expect(refusal(game.join('Bob'))).toMatch(/Bob.*still connected/i);
    expect(refusal(game.join('ann', 'wrong-key'))).toMatch(/still connected/i);
    expect(game.seatOfKey(keys[1]!)).toBe(1);
    expect(game.takeMessages(0)).toEqual([]);
  });

  it('asks for the exact name when no seat has it', () => {
    const { game } = started('Ann', 'Bob');
    game.disconnect(1);
    for (const name of ['Bobby', 'Bo', '', '   ']) {
      expect(refusal(game.join(name))).toBe(
        'The game has already started and takes no new players. To get your seat back, join with the exact name you played as.',
      );
    }
    expect(game.viewFor(0).players[1]!.connected).toBe(false);
  });

  it('refuses a name that two disconnected seats share', () => {
    const { game, keys } = started('Sam', 'sam', 'Ann');
    game.disconnect(0);
    game.disconnect(1);
    expect(refusal(game.join('Sam'))).toMatch(/Two disconnected players are called "Sam"/);
    expect([game.seatOfKey(keys[0]!), game.seatOfKey(keys[1]!)]).toEqual([0, 1]);
    // One of them coming back by key settles it.
    game.join('Sam', keys[0]);
    expect(game.join('Sam')).toMatchObject({ seat: 1 });
  });

  it('takes the disconnected one of two seats with the same name', () => {
    const { game } = started('Sam', 'Sam');
    game.disconnect(1);
    expect(game.join('Sam')).toMatchObject({ seat: 1 });
  });

  it('is only for a started game: in the lobby a new join is a new seat', () => {
    let n = 0;
    const game = new Game({ rng: () => 0, newSeatKey: () => `key-${++n}` });
    game.join('Ann');
    game.disconnect(0);
    expect(game.join('Ann')).toEqual({ seat: 1, seatKey: 'key-2' });
  });
});
