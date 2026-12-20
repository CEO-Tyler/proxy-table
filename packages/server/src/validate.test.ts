import { describe, expect, it } from 'vitest';
import type { CardRef, ClientMsg } from '@proxytable/shared';
import { Game } from './game.js';
import { cardRef } from './validate.js';

/** One seated player whose game has started with the given deck. */
function solo(deck: CardRef[] = [], commanders: CardRef[] = []): Game {
  const game = new Game({ rng: () => 0, newSeatKey: () => 'key' });
  game.join('Ann');
  game.applyMessage(0, { t: 'deck', cards: deck, commanders });
  game.applyMessage(0, { t: 'start' });
  return game;
}

/** The message as the server receives it: through JSON, like the websocket. */
const wire = (m: ClientMsg): ClientMsg => JSON.parse(JSON.stringify(m)) as ClientMsg;

describe('card names are kept as written', () => {
  // Cockatrice tells same-named tokens apart only by trailing spaces.
  it('round-trips a token name with trailing spaces', () => {
    const game = solo();
    for (const name of ['Angel Token', 'Angel Token ', 'Angel Token  ']) {
      game.applyMessage(0, wire({ t: 'token', ref: { name, set: '', num: '' } }));
    }
    const names = game.viewFor(0).players[0]!.zones.battlefield.map((c) => c.ref?.name);
    expect(names).toEqual(['Angel Token', 'Angel Token ', 'Angel Token  ']);
  });

  it('keeps trailing spaces on deck and commander names', () => {
    const game = solo([{ name: 'Sol Ring  ', set: '', num: '' }], [{ name: 'Captain ', set: '', num: '' }]);
    expect(game.viewFor(0).hand.map((c) => c.ref?.name)).toEqual(['Sol Ring  ']);
    expect(game.viewFor(0).players[0]!.zones.command.map((c) => c.ref?.name)).toEqual(['Captain ']);
  });

  it('still removes a commander from the library when the two lines differ only in spaces', () => {
    const game = solo([{ name: 'Captain ', set: '', num: '' }], [{ name: 'Captain', set: '', num: '' }]);
    const me = game.viewFor(0).players[0]!;
    expect([me.libraryCount, me.handCount]).toEqual([0, 0]);
  });

  it('still replaces control characters, rejects blank names and trims set and number', () => {
    expect(cardRef({ name: 'A\nB\u0000', set: ' TST ', num: ' 7 ' })).toEqual({ name: 'A B ', set: 'TST', num: '7' });
    for (const name of ['', '   ', '\n\t', 'x'.repeat(201), 5, undefined]) expect(cardRef({ name })).toBeNull();
  });
});
