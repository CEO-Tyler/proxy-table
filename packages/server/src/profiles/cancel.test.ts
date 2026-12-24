import { describe, expect, it } from 'vitest';
import { rulesGame } from '../game/rules/testkit.js';
import { newCount } from './counter.js';

describe('a cancelled cast', () => {
  it('counts nothing, however often it is tried', () => {
    const g = rulesGame();
    const host = (g as unknown as { g: { rules: unknown } }).g.rules as { game: unknown; commit(r: unknown, undoBy: null): void; send(e: unknown): void };
    const state = { casting: null, v: 1 };
    host.game = { state, lib: {}, undo: null, counts: [newCount()], result: 'taken' };
    // Only the bookkeeping around the counts is under test, not the sending.
    host.send = () => void (host.game as { counts: ReturnType<typeof newCount>[] }).counts[0]!.stats.spells++;
    for (let i = 0; i < 3; i++) {
      host.commit({ state: { casting: { seat: 0 }, v: 2 }, events: [] }, null);
      host.commit({ state, events: [{ e: { k: 'cancelled' } }] }, null);
    }
    expect((host.game as { counts: ReturnType<typeof newCount>[] }).counts[0]!.stats.spells).toBe(0);
  });
});
