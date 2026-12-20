import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '@proxytable/shared';
import { ref, newGame, joined, started, drain, errors, handCard } from './game/testkit.js';

describe('dice, chat and malformed input', () => {
  it('rolls dice with the injected RNG and logs to every seat', () => {
    const { game } = started(3);
    game.applyMessage(0, { t: 'die', sides: 20 });
    const log0 = drain(game, 0).filter((m) => m.t === 'log');
    const log1 = drain(game, 1).filter((m) => m.t === 'log');
    expect(log0).toEqual(log1);
    expect(log0[0]).toMatchObject({ t: 'log', text: expect.stringMatching(/Ann rolls a d20: (\d+)/) });
    const again = started(3).game;
    again.applyMessage(0, { t: 'die', sides: 20 });
    expect(drain(again, 0).filter((m) => m.t === 'log')).toEqual(log0);
    for (const sides of [1, 1001, 2.5]) game.applyMessage(0, { t: 'die', sides });
    expect(errors(game, 0)).toHaveLength(3);
  });

  it('never throws on malformed input', () => {
    const { game } = started();
    const junk: unknown[] = [
      null,
      42,
      'draw',
      {},
      { t: 'nope' },
      { t: 'draw', n: 21 },
      { t: 'draw', n: '2' },
      { t: 'move' },
      { t: 'move', iid: 5, to: 'hand' },
      { t: 'move', iid: handCard(game, 0).iid, to: 'sideboard' },
      { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield', pos: { x: Number.NaN, y: 0 } },
      { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield', index: 1.5 },
      { t: 'tap', iid: handCard(game, 0).iid, tapped: 'yes' },
      { t: 'counter', iid: null, kind: 'x'.repeat(100), delta: 1 },
      { t: 'token', ref: null },
      { t: 'chat', text: '' },
      { t: 'phase', phase: 'Lunch' },
      { t: 'join', room: 'r', name: 'x' },
      { t: 'deck', cards: [], commanders: [] }, // after start
      { t: 'start' }, // already started
    ];
    const before = JSON.stringify(game.viewFor(0).hand);
    for (const msg of junk) expect(() => game.applyMessage(0, msg as ClientMsg)).not.toThrow();
    expect(errors(game, 0)).toHaveLength(junk.length);
    expect(JSON.stringify(game.viewFor(0).hand)).toBe(before);
    expect(() => game.applyMessage(9, { t: 'draw', n: 1 })).not.toThrow();
  });

  it('logs chat and handles drawing from an empty library', () => {
    const game = newGame();
    joined(game, 'Ann');
    game.applyMessage(0, { t: 'deck', cards: [ref('A'), ref('B')], commanders: [] });
    game.applyMessage(0, { t: 'start' });
    expect(game.viewFor(0).hand).toHaveLength(2);
    game.applyMessage(0, { t: 'draw', n: 1 });
    game.applyMessage(0, { t: 'chat', text: 'gg' });
    expect(game.viewFor(0).log.some((l) => /empty library/.test(l))).toBe(true);
    expect(game.viewFor(0).log.at(-1)).toBe('Ann: gg');
  });
});
