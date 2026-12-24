import { describe, expect, it } from 'vitest';
import { countEvents, countView, finalStats, newCount, placeOf } from './counter.js';

const view = { battlefield: [{ id: 'bear', controller: 0 }], stack: [] } as never;
const zone = (cause: string) => ({ e: { k: 'zone', from: 'battlefield', to: 'exile', old: 'a', new: 'b', card: 'c', seat: 0, cause, lki: { name: 'Bear', types: ['creature'], controller: 0 } } }) as never;

describe('counting a game', () => {
  it('counts my damage and ignores cards swept out by leaving', () => {
    const count = newCount();
    countView(count, view);
    countEvents(count, 0, [{ e: { k: 'step', turn: 2 } } as never, { e: { k: 'damage', src: 'bear', to: { player: 1 }, n: 4 } } as never, zone('effect'), zone('left'), zone('left')]);
    expect(finalStats(count, 0, 3)).toMatchObject({ hits: 1, damage: 4, exiled: 1, turns: 3 });
  });
});

describe('what is not play', () => {
  it('leaves out hand corrections', () => {
    const count = newCount();
    countEvents(count, 0, [{ e: { k: 'step', turn: 1 } } as never]);
    countEvents(count, 0, [{ e: { k: 'draw', seat: 0, n: 10 } } as never, { e: { k: 'mana', seat: 0, added: ['G'] } } as never], true);
    expect(finalStats(count, 0, 1)).toMatchObject({ draws: 0, mana: { G: 0 } });
  });

  it('credits damage to whoever controlled the source when it dealt it', () => {
    const count = newCount();
    countView(count, view);
    countEvents(count, 0, [{ e: { k: 'damage', src: 'bear', to: { player: 1 }, n: 2 } } as never]);
    countView(count, { battlefield: [{ id: 'bear', controller: 1 }], stack: [] } as never);
    expect(finalStats(count, 0, 1)).toMatchObject({ hits: 1, damage: 2 });
  });
});

describe('where a seat finished', () => {
  const lost = (seat: number) => ({ e: { k: 'lost', seat } }) as never;
  const left = (seat: number) => ({ e: { k: 'left', seat } }) as never;

  it('is first for a winner, and otherwise behind everybody who lasted longer', () => {
    const count = newCount();
    countEvents(count, 0, [lost(2), left(3), lost(0)]);
    const over = { winners: [1], draw: false };
    expect([0, 1, 2, 3].map((seat) => placeOf(count, seat, 4, over))).toEqual([2, 1, 4, 3]);
  });

  it('shares the places left between those still standing at a draw', () => {
    const count = newCount();
    countEvents(count, 0, [lost(2)]);
    expect(placeOf(count, 0, 3, { winners: [], draw: true })).toBe(1.5);
  });
});
