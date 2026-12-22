import { describe, expect, it } from 'vitest';
import type { CostIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { cost } from './cost.js';

const G = (n: number) => ({ kind: 'generic' as const, n });
const C = (c: 'W' | 'U' | 'B' | 'R' | 'G') => ({ kind: 'color' as const, c });

describe('costs (CR 118, 602.1)', () => {
  it.each<[string, CostIR | null]>([
    ['{T}', { tap: true, parts: [] }],
    ['{Q}', { untap: true, parts: [] }],
    ['{2}{G}, {T}', { mana: [G(2), C('G')], tap: true, parts: [] }],
    ['{1}, {T}, Sacrifice ~', { mana: [G(1)], tap: true, parts: [{ k: 'sacrifice', what: { t: 'self' }, n: 1 }] }],
    ['Sacrifice a creature', { parts: [{ k: 'sacrifice', what: { t: 'choose', filter: { types: ['creature'] } }, n: 1 }] }],
    ['Sacrifice another creature', { parts: [{ k: 'sacrifice', what: { t: 'choose', filter: { types: ['creature'], other: true } }, n: 1 }] }],
    ['Sacrifice two Goblins', { parts: [{ k: 'sacrifice', what: { t: 'choose', filter: { subtypes: ['Goblin'] } }, n: 2 }] }],
    ['Discard a card', { parts: [{ k: 'discard', what: { t: 'choose', filter: { zone: 'hand' } }, n: 1 }] }],
    ['Pay 2 life', { parts: [{ k: 'life', n: 2 }] }],
    ['Remove a +1/+1 counter from ~', { parts: [{ k: 'removeCounters', kind: '+1/+1', n: 1 }] }],
    ['Tap an untapped Elf you control', { parts: [{ k: 'tapOther', what: { t: 'choose', filter: { subtypes: ['Elf'], controller: 'you', tapped: false } }, n: 1 }] }],
    ['Tap two untapped creatures you control', { parts: [{ k: 'tapOther', what: { t: 'choose', filter: { types: ['creature'], controller: 'you', tapped: false } }, n: 2 }] }],
    ['Exile a card from your graveyard', { parts: [{ k: 'exile', what: { t: 'choose', filter: { controller: 'you', zone: 'graveyard' } }, n: 1 }] }],
    ["Return a land you control to its owner's hand", { parts: [{ k: 'returnToHand', what: { t: 'choose', filter: { types: ['land'], controller: 'you' } }, n: 1 }] }],
    ['Sing a song', null],
  ])('%s', (text, expected) => expect(parseWith(cost, text)).toStrictEqual(expected));
});
