import { describe, expect, it } from 'vitest';
import type { Quantity } from '../../ir.js';
import { parseWith } from '../testing.js';
import { amount, count, equalTo, forEach, thatMany, withForEach } from './quantity.js';

describe('quantities (CR 107)', () => {
  it.each<[string, Quantity | null]>([
    ['3', 3], ['three', 3], ['X', { x: true }], ['a', null],
  ])('amount %s', (text, q) => expect(parseWith(amount, text)).toStrictEqual(q));

  it.each<[string, Quantity | null]>([
    ['a', 1], ['an', 1], ['one', 1], ['two', 2], ['X', { x: true }],
  ])('count %s', (text, q) => expect(parseWith(count, text)).toStrictEqual(q));

  it.each<[string, Quantity | null]>([
    ["equal to ~'s power", { stat: 'power', of: { t: 'self' } }],
    ['equal to its toughness', { stat: 'toughness', of: { t: 'it' } }],
    ['equal to the number of Soldiers you control', { count: { subtypes: ['Soldier'], controller: 'you' } }],
    ['equal to your life total', { lifeOf: 'you' }],
  ])('%s', (text, q) => expect(parseWith(equalTo, text)).toStrictEqual(q));

  it('for each, that many', () => {
    expect(parseWith(forEach, 'for each artifact you control')).toStrictEqual({ count: { types: ['artifact'], controller: 'you' } });
    expect(parseWith(thatMany, 'that much')).toStrictEqual({ bound: 'amount' });
  });

  it('an amount with a "for each" is the count, or a product of it', () => {
    expect(withForEach(1, { count: {} })).toStrictEqual({ count: {} });
    expect(withForEach(2, { count: {} })).toStrictEqual({ times: 2, of: { count: {} } });
    expect(withForEach({ x: true }, { count: {} })).toBeNull();
    expect(withForEach(2, undefined)).toBe(2);
  });
});
