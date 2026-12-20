import { describe, expect, it } from 'vitest';
import { Game } from '../game.js';
import { keys, ref, deckFor, joined, started, drain, me, handCard } from './testkit.js';

describe('revealed cards and card ids give nothing away', () => {
  it('a revealed card left in the library stays in the revealed list, unchanged, when it is drawn', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'reveal', iids: [handCard(game, 0).iid] });
    game.applyMessage(0, { t: 'look', n: 2 });
    const second = game.viewFor(0).looking[1]!;
    game.applyMessage(0, { t: 'reveal', iids: [second.iid] });
    game.applyMessage(0, { t: 'closeLook' });
    const shown = JSON.stringify(game.viewFor(1).revealed);
    expect(game.viewFor(1).revealed.map((r) => r.card.ref?.name)).toContain(second.ref!.name);
    drain(game, 1);

    game.applyMessage(0, { t: 'draw', n: 1 });
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    game.applyMessage(0, { t: 'draw', n: 1 });
    expect(game.viewFor(0).hand.map((c) => c.ref?.name)).toContain(second.ref!.name);
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    expect(JSON.stringify(drain(game, 1))).not.toContain(second.ref!.name);

    game.applyMessage(0, { t: 'hideRevealed' });
    expect(game.viewFor(1).revealed).toEqual([]);
  });

  it('a revealed hand card put back into the library stays revealed until a shuffle', () => {
    const { game } = started();
    const card = handCard(game, 0);
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    const shown = JSON.stringify(game.viewFor(1).revealed);
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'library', index: 0 });
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    game.applyMessage(0, { t: 'shuffle' });
    expect(game.viewFor(1).revealed).toEqual([]);
  });

  it('card ids do not count up, so they say nothing about when a card was drawn', () => {
    const { game } = started();
    const token = () => {
      game.applyMessage(1, { t: 'token', ref: ref('Probe') });
      return me(game.viewFor(1)).zones.battlefield.at(-1)!.iid;
    };
    const before = token();
    game.applyMessage(0, { t: 'draw', n: 1 });
    const drawn = game.viewFor(0).hand.at(-1)!.iid;
    const after = token();
    const seen = [before, drawn, after, ...game.viewFor(0).hand.map((c) => c.iid), ...game.viewFor(1).hand.map((c) => c.iid)];
    for (const iid of seen) expect(iid).toMatch(/^c[0-9a-z]{10}$/);
    expect(new Set(seen).size).toBe(seen.length - 1); // drawn is listed twice
    // The same seed gives the same ids.
    expect(started().game.viewFor(0).hand.map((c) => c.iid)).toEqual(started().game.viewFor(0).hand.map((c) => c.iid));
  });

  it('ids stay unique even when the random source repeats itself', () => {
    const game = new Game({ rng: () => 0, newSeatKey: keys() });
    joined(game, 'Ann');
    game.applyMessage(0, deckFor(0));
    game.applyMessage(0, { t: 'start' });
    game.applyMessage(0, { t: 'look', n: 'all' });
    const v = game.viewFor(0);
    const ids = [...v.hand, ...v.looking, ...me(v).zones.command].map((c) => c.iid);
    expect(new Set(ids).size).toBe(60);
  });
});
