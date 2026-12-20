import { describe, expect, it } from 'vitest';
import { parseWith } from '../testing.js';
import type { KeywordRead } from './keyword.js';
import { keywordItems, keywordRead } from './keyword.js';

describe('keyword abilities with parameters (CR 702)', () => {
  it.each<[string, KeywordRead | null]>([
    ['flying', { kw: 'flying' }],
    ['First strike', { kw: 'firstStrike' }],
    ['double strike', { kw: 'doubleStrike' }],
    ['Hexproof', { kw: 'hexproof' }],
    ['Flash', { kw: 'flash' }],
    ['Ward {2}', { kw: 'ward', cost: { mana: [{ kind: 'generic', n: 2 }], parts: [] } }],
    ['Ward—Pay 3 life', { kw: 'ward', cost: { parts: [{ k: 'life', n: 3 }] } }],
    ['Equip {2}', { kw: 'equip', cost: { mana: [{ kind: 'generic', n: 2 }], parts: [] } }],
    ['Equip—{1}{W}', { kw: 'equip', cost: { mana: [{ kind: 'generic', n: 1 }, { kind: 'color', c: 'W' }], parts: [] } }],
    ['Crew 3', { kw: 'crew', n: 3 }],
    ['Protection from red', { kw: 'protection', filter: { colors: ['R'] } }],
    ['Protection from creatures', { kw: 'protection', filter: { types: ['creature'] } }],
    ['Enchant creature', { kw: 'enchant', filter: { types: ['creature'] } }],
    ['Enchant land you control', { kw: 'enchant', filter: { types: ['land'], controller: 'you' } }],
    ['Partner', { kw: 'partner' }],
    ['Partner with Lady Quill', { kw: 'partnerWith', arg: 'Lady Quill' }],
    ['Flapping', null],
  ])('%s', (text, expected) => expect(parseWith(keywordRead, text)).toStrictEqual(expected));

  it('reads lists of grantable keywords', () => {
    expect(parseWith(keywordItems, 'flying, vigilance, and ward {1}')?.map((k) => k.kw)).toStrictEqual(['flying', 'vigilance', 'ward']);
    expect(parseWith(keywordItems, 'trample and haste')?.map((k) => k.kw)).toStrictEqual(['trample', 'haste']);
  });
});
