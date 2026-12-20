import { describe, expect, it } from 'vitest';
import type { ConditionIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { asLongAs, condition, ifCond } from './condition.js';

describe('conditions (CR 603.4, 611.3a)', () => {
  it.each<[string, ConditionIR | null]>([
    ['you control a Dragon', { c: 'controls', filter: { subtypes: ['Dragon'] } }],
    // "another": not the source itself, which matters when the source is an artifact too.
    ['you control another artifact', { c: 'controls', filter: { types: ['artifact'], other: true } }],
    ['you control a Forest or an Island', { c: 'any', conds: [{ c: 'controls', filter: { subtypes: ['Forest'] } }, { c: 'controls', filter: { subtypes: ['Island'] } }] }],
    ['~ is tapped', { c: 'is', what: { t: 'self' }, filter: { tapped: true } }],
    ['~ has three or more charge counters on it', { c: 'compare', a: { countersOn: { t: 'self' }, kind: 'charge' }, cmp: '>=', b: 3 }],
    ['an opponent controls a creature with power 4 or greater', { c: 'controls', filter: { types: ['creature'], controller: 'opponent', power: ['>=', 4] } }],
    ['you control three or more creatures', { c: 'controls', filter: { types: ['creature'] }, n: ['>=', 3] }],
    ['you control no lands', { c: 'not', cond: { c: 'controls', filter: { types: ['land'] } } }],
    ["it's your turn", { c: 'yourTurn' }],
    ['it is not your turn', { c: 'not', cond: { c: 'yourTurn' } }],
    ['you have 30 or more life', { c: 'compare', a: { lifeOf: 'you' }, cmp: '>=', b: 30 }],
    ['your life total is 5 or less', { c: 'compare', a: { lifeOf: 'you' }, cmp: '<=', b: 5 }],
    ['the moon is full', null],
  ])('%s', (text, c) => expect(parseWith(condition, text)).toStrictEqual(c));

  it('if and as long as', () => {
    expect(parseWith(ifCond, 'if you control a Forest')).toStrictEqual({ c: 'controls', filter: { subtypes: ['Forest'] } });
    expect(parseWith(asLongAs, "as long as it's your turn")).toStrictEqual({ c: 'yourTurn' });
  });
});
