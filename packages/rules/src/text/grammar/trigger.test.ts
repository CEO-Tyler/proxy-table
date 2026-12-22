import { describe, expect, it } from 'vitest';
import type { TriggerIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { trigger } from './trigger.js';

const self = { nameIsSelf: true as const };

describe('trigger conditions (CR 603.1, 603.6, 603.10)', () => {
  it.each<[string, TriggerIR | null]>([
    ['When ~ enters', { ev: 'enters', filter: self }],
    ['When ~ enters the battlefield', { ev: 'enters', filter: self }],
    ['Whenever another creature you control enters', { ev: 'enters', filter: { types: ['creature'], controller: 'you', other: true } }],
    ['Whenever a land enters under your control', { ev: 'enters', filter: { types: ['land'], controller: 'you' } }],
    ['When ~ dies', { ev: 'dies', filter: self }],
    ['Whenever a creature dies', { ev: 'dies', filter: { types: ['creature'] } }],
    ['Whenever another creature dies', { ev: 'dies', filter: { types: ['creature'], other: true } }],
    ['Whenever an artifact you control is put into a graveyard from the battlefield', { ev: 'dies', filter: { types: ['artifact'], controller: 'you' } }],
    ['Whenever ~ attacks', { ev: 'attacks', filter: self }],
    ['Whenever ~ blocks', { ev: 'blocks', filter: self }],
    ['Whenever ~ deals combat damage to a player', { ev: 'dealsDamage', filter: self, whose: 'each', combat: true }],
    ['Whenever ~ becomes tapped', { ev: 'tapped', filter: self }],
    ['Whenever you cast a spell', { ev: 'cast', whose: 'your' }],
    ['Whenever you cast an instant or sorcery spell', { ev: 'cast', filter: { types: ['instant', 'sorcery'] }, whose: 'your' }],
    ['Whenever an opponent casts a creature spell', { ev: 'cast', filter: { types: ['creature'] }, whose: 'opponent' }],
    ['Whenever you gain life', { ev: 'gainsLife', whose: 'your' }],
    ['At the beginning of your upkeep', { ev: 'step', step: 'upkeep', whose: 'your' }],
    ["At the beginning of each opponent's upkeep", { ev: 'step', step: 'upkeep', whose: 'opponent' }],
    ['At the beginning of each end step', { ev: 'step', step: 'end', whose: 'each' }],
    ['At the beginning of your end step', { ev: 'step', step: 'end', whose: 'your' }],
    ['At the beginning of combat on your turn', { ev: 'step', step: 'beginCombat', whose: 'your' }],
    ['Whenever the moon rises', null],
  ])('%s', (text, expected) => expect(parseWith(trigger, text)).toStrictEqual(expected));
});
