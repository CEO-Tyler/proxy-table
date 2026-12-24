import { describe, expect, it } from 'vitest';
import { useFakeDom } from '../testing/tableKit.js';
import { createStriker } from './cardEffects.js';
import type { Arrow } from './rules/arrows.js';

useFakeDom();

const element = (name: string) => ({ name, isConnected: true }) as unknown as Element;
const card = element('card');
const plate = element('plate');
const attack = (planned = false): Arrow => ({ kind: 'attack', from: { obj: 'a1' }, to: { player: 1 }, planned, strong: false });

describe('the attack of a creature in a rules game', () => {
  it('plays once when the attack is declared, not while it is planned, and again in a later combat', () => {
    const played: [Element, Element][] = [];
    const strikes = createStriker((from, to) => void played.push([from, to]));
    const draw = (arrows: Arrow[]) => strikes(arrows, () => card, () => plate);
    draw([attack(true)]);
    expect(played).toEqual([]);
    draw([attack()]);
    draw([attack()]);
    expect(played).toEqual([[card, plate]]);
    draw([]);
    draw([attack()]);
    expect(played).toHaveLength(2);
  });
});
