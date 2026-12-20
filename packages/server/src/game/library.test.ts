import { describe, expect, it } from 'vitest';
import type { CardView, ClientMsg } from '@proxytable/shared';
import { started, drain, errors, me, handCard } from './testkit.js';

describe('library look, search, mill and reveal', () => {
  const names = (cards: CardView[]) => cards.map((c) => c.ref!.name);

  it('look shows the top cards to the sender only, and only those become movable', () => {
    const { game } = started();
    const before = me(game.viewFor(0)).libraryCount;
    game.applyMessage(0, { t: 'look', n: 3 });
    const looking = game.viewFor(0).looking;
    expect(looking).toHaveLength(3);
    expect(looking.every((c) => c.ref !== null)).toBe(true);
    expect(me(game.viewFor(0)).libraryCount).toBe(before); // nothing moved
    const v1 = game.viewFor(1);
    expect(v1.looking).toEqual([]);
    const leak = JSON.stringify(v1) + JSON.stringify(drain(game, 1));
    for (const n of names(looking)) expect(leak).not.toMatch(new RegExp(`${n}(?!\\d)`));
    expect(leak).toMatch(/Ann looks at the top 3 cards of their library/);
    // A library card outside the look is still refused, even by an id learned in an earlier look.
    game.applyMessage(0, { t: 'look', n: 'all' });
    const whole = game.viewFor(0).looking.map((c) => c.iid);
    game.applyMessage(0, { t: 'look', n: 3 });
    drain(game, 0);
    for (const iid of whole.slice(3)) game.applyMessage(0, { t: 'move', iid, to: 'hand' });
    expect(errors(game, 0)).toHaveLength(before - 3);
    expect(game.viewFor(0).hand).toHaveLength(7);
    expect(me(game.viewFor(0)).libraryCount).toBe(before);
  });

  it('scry: look 2, one to the bottom, one back on top, closeLook keeps the rest in order', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 'all' });
    const order = names(game.viewFor(0).looking);
    game.applyMessage(0, { t: 'closeLook' });
    expect(game.viewFor(0).looking).toEqual([]);

    game.applyMessage(0, { t: 'look', n: 2 });
    const [first, second] = game.viewFor(0).looking;
    game.applyMessage(0, { t: 'move', iid: first!.iid, to: 'library', index: -1 });
    game.applyMessage(0, { t: 'move', iid: second!.iid, to: 'library', index: 0 });
    expect(errors(game, 0)).toEqual([]);
    game.applyMessage(0, { t: 'closeLook' });
    game.applyMessage(0, { t: 'look', n: 'all' });
    expect(names(game.viewFor(0).looking)).toEqual([order[1], ...order.slice(2), order[0]]);
  });

  it('search: look all, take a card to hand, shuffle clears the look', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 'all' });
    expect(drain(game, 1).some((m) => m.t === 'log' && /Ann searches their library/.test(m.text))).toBe(true);
    const pick = game.viewFor(0).looking[10]!;
    game.applyMessage(0, { t: 'move', iid: pick.iid, to: 'hand' });
    expect(errors(game, 0)).toEqual([]);
    expect(names(game.viewFor(0).hand)).toContain(pick.ref!.name);
    expect(game.viewFor(0).looking).toHaveLength(51);
    game.applyMessage(0, { t: 'shuffle' });
    expect(game.viewFor(0).looking).toEqual([]);
  });

  it('a looked-at library card turned face down stays in the look and can still be moved', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 2 });
    const [top, second] = game.viewFor(0).looking;
    game.applyMessage(0, { t: 'reveal', iids: [top!.iid] });
    game.applyMessage(0, { t: 'faceDown', iid: top!.iid, down: true });
    expect(errors(game, 0)).toEqual([]);
    const looking = game.viewFor(0).looking;
    expect(looking.map((c) => c.ref?.name)).toEqual([top!.ref!.name, second!.ref!.name]);
    expect(looking[0]).toMatchObject({ faceDown: true });
    expect(looking[0]!.iid).not.toBe(top!.iid);
    // Face down is not revealed any more, and the fresh id was never shown to the others.
    expect(game.viewFor(1).revealed).toEqual([]);
    game.applyMessage(0, { t: 'move', iid: looking[0]!.iid, to: 'battlefield' });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(1), 0).zones.battlefield).toEqual([expect.objectContaining({ ref: null, faceDown: true })]);
    expect(game.viewFor(1).log.slice(-2)).toEqual(['Ann turns a card face down', 'Ann moves a face-down card from library to battlefield']);
  });

  it('mill moves the top n cards face-up and names them', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 2 });
    const top = names(game.viewFor(0).looking);
    game.applyMessage(0, { t: 'closeLook' });
    drain(game, 1);
    game.applyMessage(0, { t: 'mill', n: 2, to: 'graveyard' });
    const gy = me(game.viewFor(1), 0).zones.graveyard;
    expect(names(gy)).toEqual(top);
    expect(gy.every((c) => !c.faceDown)).toBe(true);
    expect(me(game.viewFor(0)).libraryCount).toBe(50);
    const log = JSON.stringify(drain(game, 1));
    for (const n of top) expect(log).toContain(n);
    game.applyMessage(0, { t: 'mill', n: 1, to: 'exile' });
    expect(me(game.viewFor(1), 0).zones.exile).toHaveLength(1);
    game.applyMessage(0, { t: 'mill', n: 1, to: 'hand' } as unknown as ClientMsg);
    expect(errors(game, 0)).toHaveLength(1);
  });

  it('reveal shows own hand or looked-at cards to everyone until hidden', () => {
    const { game } = started();
    const card = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    expect(errors(game, 0)).toEqual([]);
    const rev = game.viewFor(1).revealed;
    expect(rev).toEqual([{ owner: 0, card: expect.objectContaining({ iid: card.iid, ref: card.ref }) }]);
    game.applyMessage(0, { t: 'hideRevealed' });
    expect(game.viewFor(1).revealed).toEqual([]);

    // Revealed then played: leaving the hand drops it from revealed.
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'battlefield' });
    expect(game.viewFor(1).revealed).toEqual([]);

    // Reveal the looked-at top card.
    game.applyMessage(0, { t: 'look', n: 1 });
    const top = game.viewFor(0).looking[0]!;
    game.applyMessage(0, { t: 'reveal', iids: [top.iid] });
    expect(game.viewFor(1).revealed.map((r) => r.card.ref?.name)).toEqual([top.ref!.name]);
  });

  it('refuses reveals of cards that are not your own hand or looked-at cards', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const before = [JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))];
    const bad: ClientMsg[] = [
      { t: 'reveal', iids: [handCard(game, 1).iid] }, // opponent's hand card
      { t: 'reveal', iids: [handCard(game, 0).iid, handCard(game, 1).iid] }, // mixed: nothing revealed
      { t: 'reveal', iids: [] },
      { t: 'reveal', iids: 'x' } as unknown as ClientMsg,
    ];
    for (const m of bad) game.applyMessage(0, m);
    expect(errors(game, 0)).toHaveLength(bad.length);
    // Own battlefield card is public already; it is not a hand/looking card.
    const field = me(game.viewFor(1)).zones.battlefield[0]!;
    game.applyMessage(1, { t: 'reveal', iids: [field.iid] });
    expect(errors(game, 1)).toHaveLength(1);
    expect([JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))]).toEqual(before);
  });

  it('rejects bad look and mill counts without changing state', () => {
    const { game } = started();
    const before = JSON.stringify(game.viewFor(0));
    const bad: unknown[] = [
      { t: 'look', n: 0 },
      { t: 'look', n: -1 },
      { t: 'look', n: 53 },
      { t: 'look', n: 1.5 },
      { t: 'look', n: 'some' },
      { t: 'mill', n: 0, to: 'graveyard' },
      { t: 'mill', n: 53, to: 'graveyard' },
      { t: 'mill', n: 2.5, to: 'exile' },
    ];
    for (const m of bad) game.applyMessage(0, m as ClientMsg);
    expect(errors(game, 0)).toHaveLength(bad.length);
    expect(JSON.stringify(game.viewFor(0))).toBe(before);
  });
});
