import { describe, expect, it } from 'vitest';
import { started, errors, me, handCard } from './testkit.js';

describe('start and mulligan', () => {
  it('shuffles each library with the injected RNG, puts commanders in the command zone, deals 7', () => {
    const { game } = started(7);
    const v0 = game.viewFor(0);
    expect(v0.hand).toHaveLength(7);
    expect(me(v0).libraryCount).toBe(52); // 60 cards, commander removed, 7 dealt
    expect(me(v0).zones.command.map((c) => c.ref?.name)).toEqual(['P0-Commander']);
    expect(me(v0).life).toBe(40);
    expect(me(game.viewFor(1)).libraryCount).toBe(53);
    const names = v0.hand.map((c) => c.ref?.name);
    expect(names).not.toEqual(Array.from({ length: 7 }, (_, i) => `P0-Card-${i}`));
    // Same seed => same hands; different seed => different hands.
    expect(started(7).game.viewFor(0).hand.map((c) => c.ref?.name)).toEqual(names);
    expect(started(8).game.viewFor(0).hand.map((c) => c.ref?.name)).not.toEqual(names);
  });

  it('London mulligan: fresh 7, then the player owes N cards to the library bottom', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    let p = me(game.viewFor(0));
    expect(game.viewFor(0).hand).toHaveLength(7);
    expect(p.mulligans).toBe(1);
    expect(p.owedBottom).toBe(1);
    expect(p.libraryCount).toBe(52);

    game.applyMessage(0, { t: 'mulligan' });
    p = me(game.viewFor(0));
    expect(p.mulligans).toBe(2);
    expect(p.owedBottom).toBe(2);

    for (let i = 0; i < 2; i++) {
      game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', index: -1 });
    }
    expect(errors(game, 0)).toEqual([]);
    p = me(game.viewFor(0));
    expect(game.viewFor(0).hand).toHaveLength(5);
    expect(p.owedBottom).toBe(0);
    expect(p.libraryCount).toBe(54);
  });

  it('counts only a card that lands on the bottom toward what a mulligan owes', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    const put = (index?: number) =>
      game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', ...(index === undefined ? {} : { index }) });
    const owed = () => me(game.viewFor(0)).owedBottom;

    put(); // no index is the top
    put(0);
    put(3);
    expect(owed()).toBe(1);
    put(-1);
    expect(owed()).toBe(0);
  });

  it('counts a card put into an empty library, where top and bottom are one', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    while (me(game.viewFor(0)).libraryCount > 0) game.applyMessage(0, { t: 'draw', n: 20 });
    game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library' });
    expect(me(game.viewFor(0)).owedBottom).toBe(0);
  });
});
