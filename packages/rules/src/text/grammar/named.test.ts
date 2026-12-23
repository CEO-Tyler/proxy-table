import { describe, expect, it } from 'vitest';
import type { ConditionIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { condition } from './condition.js';
import { filterPhrase } from './filter.js';
import { PLAIN_CTX } from './kit.js';
import { bareCardName, cardName, namedCondition } from './named.js';

const pool = { ...PLAIN_CTX, names: ['Brass Warden', 'Brass Warden, Elder of Gears', 'Mara_ the Quiet', 'Tin Sentry', 'Ruin', 'The 12 Lanterns'] };

describe('names of other cards of the pool (CR 201.2)', () => {
  it.each<[string, string | null]>([
    ['Brass Warden', 'Brass Warden'],
    ['brass warden', null],                          // a name is written with a capital
    ['Brass warden', 'Brass Warden'],
    ['Brass Warden, Elder of Gears', 'Brass Warden, Elder of Gears'],   // the longest name wins
    ['Brass Warden Elder of gears', 'Brass Warden, Elder of Gears'],    // with or without its comma
    ['Mara, the Quiet', 'Mara_ the Quiet'],          // a file name's "_" stands for the comma
    ['The 12 Lanterns', 'The 12 Lanterns'],
    ['Ruin', 'Ruin'],
    ['Copper Golem', null],
    ['Brass', null],
  ])('after "named": %s', (text, expected) => expect(parseWith(cardName, text, pool)).toBe(expected));

  it('a name standing alone needs two words or more', () => {
    expect(parseWith(bareCardName, 'Ruin', pool)).toBeNull();
    expect(parseWith(bareCardName, 'Tin Sentry', pool)).toBe('Tin Sentry');
  });

  it('without a pool nothing is a name', () => {
    expect(parseWith(cardName, 'Brass Warden')).toBeNull();
    expect(parseWith(filterPhrase, 'creature named Brass Warden')).toBeNull();
  });

  it('"a creature named ..." is a filter with that exact name', () => {
    expect(parseWith(filterPhrase, 'creature named Brass Warden', pool)).toStrictEqual({ f: { types: ['creature'], name: 'Brass Warden' }, plural: false });
    expect(parseWith(filterPhrase, 'creature you control named Mara, the Quiet', pool)).toStrictEqual({ f: { types: ['creature'], controller: 'you', name: 'Mara_ the Quiet' }, plural: false });
    expect(parseWith(filterPhrase, 'creature named Copper Golem', pool)).toBeNull();
  });

  it.each<[string, ConditionIR | null]>([
    ['you control Brass Warden', { c: 'controls', filter: { name: 'Brass Warden' } }],
    ['you control both Brass Warden and Tin Sentry', { c: 'all', conds: [{ c: 'controls', filter: { name: 'Brass Warden' } }, { c: 'controls', filter: { name: 'Tin Sentry' } }] }],
    ['you control Mara, the Quiet and Tin Sentry', { c: 'all', conds: [{ c: 'controls', filter: { name: 'Mara_ the Quiet' } }, { c: 'controls', filter: { name: 'Tin Sentry' } }] }],
    ['you control both Brass Warden', null],
    ['you control both Brass Warden and Copper Golem', null],
    ['you control Ruin', null],
  ])('%s', (text, expected) => {
    expect(parseWith(namedCondition, text, pool)).toStrictEqual(expected);
    if (expected) expect(parseWith(condition, text, pool)).toStrictEqual(expected);
  });

  it('"you control a creature named ..." is the ordinary condition with the name in its filter', () => {
    expect(parseWith(condition, 'you control a creature named Brass Warden', pool)).toStrictEqual({ c: 'controls', filter: { types: ['creature'], name: 'Brass Warden' } });
  });
});
