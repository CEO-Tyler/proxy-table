// The free table: each creature says whom it is attacking, so two can attack two different players.
import { describe, expect, it } from 'vitest';
import { deckFor, errors, expectRefused, handCard, joined, me, newGame, drain } from './testkit.js';
import type { Game } from '../game.js';

function table() {
  const game = newGame(1);
  for (const [i, name] of ['Ann', 'Bob', 'Cat'].entries()) {
    joined(game, name);
    game.applyMessage(i, deckFor(i));
  }
  game.applyMessage(0, { t: 'start' });
  const seat = game.viewFor(0).turn!.activeSeat;
  const play = (): string => {
    game.applyMessage(seat, { t: 'move', iid: handCard(game, seat).iid, to: 'battlefield' });
    return me(game.viewFor(seat)).zones.battlefield.at(-1)!.iid;
  };
  const others = [0, 1, 2].filter((s) => s !== seat);
  const a = play();
  const b = play();
  for (const s of [0, 1, 2]) drain(game, s);
  return { game, seat, others, a, b };
}
const at = (game: Game, seat: number, iid: string, viewer: number) => me(game.viewFor(viewer), seat).zones.battlefield.find((c) => c.iid === iid)!.attacking;

describe('attacking on the free table', () => {
  it('sends one creature at one player and another at a second, for everyone to see', () => {
    const { game, seat, others, a, b } = table();
    game.applyMessage(seat, { t: 'attack', seat: others[0]!, iid: a });
    game.applyMessage(seat, { t: 'attack', seat: others[1]!, iid: b });
    expect(errors(game, seat)).toEqual([]);
    for (const viewer of [0, 1, 2]) expect([at(game, seat, a, viewer), at(game, seat, b, viewer)]).toEqual(others);
  });

  it('can be taken back, and is over when the turn passes or the creature leaves', () => {
    const { game, seat, others, a, b } = table();
    game.applyMessage(seat, { t: 'attack', seat: others[0]!, iid: a });
    game.applyMessage(seat, { t: 'attack', seat: null, iid: a });
    expect(at(game, seat, a, 0)).toBeUndefined();
    game.applyMessage(seat, { t: 'attack', seat: others[0]!, iid: a });
    game.applyMessage(seat, { t: 'move', iid: a, to: 'graveyard' });
    game.applyMessage(seat, { t: 'move', iid: a, to: 'battlefield' });
    expect(at(game, seat, a, 0)).toBeUndefined();
    game.applyMessage(seat, { t: 'attack', seat: others[1]!, iid: b });
    game.applyMessage(seat, { t: 'passTurn' });
    expect(at(game, seat, b, 0)).toBeUndefined();
  });

  it('refuses a taking-back that names no card of yours', () => {
    const { game, seat } = table();
    expectRefused(game, seat, [{ t: 'attack', seat: null }, { t: 'attack', seat: null, iid: 'nothing' }]);
  });
});
