import { describe, expect, it } from 'vitest';
import { countEvents, countView, finalStats, newCount } from './counter.js';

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
