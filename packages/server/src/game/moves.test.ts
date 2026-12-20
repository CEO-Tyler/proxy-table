import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '@proxytable/shared';
import { LIMITS } from '@proxytable/shared';
import { ref, started, errors, me, handCard, findByName } from './testkit.js';

describe('moves and authorization', () => {
  it('never rejects the owner moving a card between any of their zones', () => {
    const { game } = started();
    const name = handCard(game, 0).ref!.name;
    const path = ['battlefield', 'graveyard', 'exile', 'command', 'battlefield', 'hand', 'graveyard'] as const;
    for (const to of path) {
      const card = findByName(game, 0, name)!;
      game.applyMessage(0, { t: 'move', iid: card.iid, to });
      expect(errors(game, 0)).toEqual([]);
      expect(findByName(game, 0, name)).toBeDefined();
    }
    const card = findByName(game, 0, name)!;
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'library', index: 0 });
    expect(errors(game, 0)).toEqual([]);
    expect(findByName(game, 0, name)).toBeUndefined();
    expect(me(game.viewFor(0)).libraryCount).toBe(53);
  });

  it('refuses any action on another player\'s card, without changing state', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const theirs = me(game.viewFor(1)).zones.battlefield[0]!.iid;
    const theirHand = handCard(game, 1).iid;
    const before = [JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))];
    const attempts: ClientMsg[] = [
      { t: 'move', iid: theirs, to: 'graveyard' },
      { t: 'move', iid: theirHand, to: 'battlefield' },
      { t: 'tap', iid: theirs, tapped: true },
      { t: 'faceDown', iid: theirs, down: true },
      { t: 'counter', iid: theirs, kind: '+1/+1', delta: 1 },
      { t: 'move', iid: 'c1', to: 'hand' }, // guessed id of a hidden card
    ];
    for (const msg of attempts) game.applyMessage(0, msg);
    expect(errors(game, 0)).toHaveLength(attempts.length);
    expect([JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))]).toEqual(before);
  });

  it('tokens live on the battlefield and cease to exist elsewhere', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    const tok = me(game.viewFor(0)).zones.battlefield[0]!;
    expect(tok).toMatchObject({ token: true, ref: ref('Goblin Token'), owner: 0 });
    game.applyMessage(0, { t: 'move', iid: tok.iid, to: 'graveyard' });
    expect(errors(game, 0)).toEqual([]);
    expect(findByName(game, 0, 'Goblin Token')).toBeUndefined();
  });

  it('caps a battlefield at LIMITS.maxBattlefield: more tokens are refused, nothing else changes', () => {
    const { game } = started();
    expect(LIMITS.maxBattlefield).toBe(300);
    for (let i = 0; i < LIMITS.maxBattlefield; i++) game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);

    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    expect(errors(game, 0)).toEqual([expect.stringMatching(/battlefield/i)]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);

    // Making room (a token leaves) lets the next one in; the other seat is unaffected by the cap.
    const first = me(game.viewFor(0)).zones.battlefield[0]!;
    game.applyMessage(0, { t: 'move', iid: first.iid, to: 'graveyard' });
    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    game.applyMessage(1, { t: 'token', ref: ref('Elf Token') });
    expect(errors(game, 0)).toEqual([]);
    expect(errors(game, 1)).toEqual([]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);
  });
});

describe('life, counters, commander', () => {
  it('changes life and rejects bad deltas', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -3 });
    game.applyMessage(0, { t: 'life', delta: 1 });
    expect(me(game.viewFor(1), 0).life).toBe(38);
    for (const delta of [1.5, Number.NaN, Infinity, 1e9, '3']) {
      game.applyMessage(0, { t: 'life', delta } as unknown as ClientMsg);
    }
    expect(errors(game, 0)).toHaveLength(5);
    expect(me(game.viewFor(0)).life).toBe(38);
  });

  it('tracks player counters including commander damage and card counters', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'cmdr:0', delta: 5 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'poison', delta: 2 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'constructor', delta: 1 });
    expect(me(game.viewFor(0), 1).counters).toEqual({ 'cmdr:0': 5, poison: 2, constructor: 1 });
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const iid = me(game.viewFor(1)).zones.battlefield[0]!.iid;
    game.applyMessage(1, { t: 'counter', iid, kind: '+1/+1', delta: 2 });
    expect(me(game.viewFor(0), 1).zones.battlefield[0]!.counters).toEqual({ '+1/+1': 2 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: '', delta: 1 });
    expect(errors(game, 1)).toHaveLength(1);
  });

  it('increments commander tax each time the commander leaves the command zone', () => {
    const { game } = started();
    const cmdr = () => findByName(game, 0, 'P0-Commander')!;
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'battlefield' });
    expect(cmdr().counters.tax).toBe(2);
    expect(cmdr().commander).toBe(true);
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'command' });
    expect(cmdr().counters.tax).toBe(2);
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'battlefield' });
    expect(cmdr().counters.tax).toBe(4);
  });
});
