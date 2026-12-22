import { parseManaCost } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { keywordAbility } from './ir.js';
import {
  colorsOfCost, defByName, defKey, extendLibrary, faceOf, findDef, getDef, isModalDfc, makeDef, makeLibrary, manaValueOf, printedName,
  printedValues, type WireCard,
} from './library.js';
import { makeObject } from './state.js';
import { creature, scenario, token } from './testing/scenario.js';

const EM = '\u{2014}';

function wire(over: Partial<WireCard> = {}): WireCard {
  return {
    name: 'Owl Witch', text: 'Flying', typeLine: 'Legendary Creature ' + EM + ' Bird Witch', mainType: 'Creature', manaCost: '1WU',
    colors: [], colorIdentity: [], pt: '2/3', layout: 'normal', side: 'front', isToken: false, related: [], ...over,
  };
}

describe('defKey', () => {
  it.each<[number | 'builtin', string, string]>([
    [0, 'Bear', '0/bear'],
    [3, '  Owl   Witch ', '3/owl witch'],
    ['builtin', 'Treasure', 'builtin/treasure'],
  ])('%s %s', (owner, name, key) => {
    expect(defKey(owner, name)).toBe(key);
  });
});

describe('manaValueOf and colorsOfCost (CR 202)', () => {
  it.each<[string, number, string[]]>([
    ['', 0, []],
    ['3', 3, []],
    ['1WU', 3, ['W', 'U']],
    ['GGWW', 4, ['W', 'G']],
    ['{X}{R}', 1, ['R']],
    ['{2/W}{2/W}', 4, ['W']],
    ['{B/R}', 1, ['B', 'R']],
    ['{G/P}', 1, ['G']],
    ['{G/W/P}', 1, ['W', 'G']],
    ['{C}{C}', 2, []],
    ['{S}', 1, []],
    ['12', 12, []],
  ])('%s', (cost, value, colors) => {
    const symbols = parseManaCost(cost) ?? [];
    expect(manaValueOf(symbols)).toBe(value);
    expect(colorsOfCost(symbols)).toStrictEqual(colors);
  });
});

describe('makeDef', () => {
  it('parses the printed characteristics of a face', () => {
    const def = makeDef({ owner: 1, card: wire(), extra: [keywordAbility('flying')] });
    expect(def).toMatchObject({ key: '1/owl witch', name: 'Owl Witch', owner: 1, isToken: false, compiled: null, warnings: [], colorIdentity: ['W', 'U'] });
    expect(def.faces).toHaveLength(1);
    expect(def.faces[0]).toStrictEqual({
      name: 'Owl Witch',
      manaCost: [{ kind: 'generic', n: 1 }, { kind: 'color', c: 'W' }, { kind: 'color', c: 'U' }],
      noManaCost: false,
      manaValue: 3,
      colors: ['W', 'U'],
      supertypes: ['legendary'],
      types: ['creature'],
      subtypes: ['Bird', 'Witch'],
      power: { n: 2, star: false },
      toughness: { n: 3, star: false },
      loyalty: null,
      text: 'Flying',
      abilities: [keywordAbility('flying')],
    });
  });

  it.each<[string, Partial<WireCard>, object]>([
    ['colors from the database join the cost\'s', { colors: ['B'], manaCost: '1R' }, { colors: ['B', 'R'] }],
    ['a land has no cost, no colors, no P/T', { typeLine: 'Basic Land ' + EM + ' Forest', manaCost: '', pt: undefined }, { manaCost: [], manaValue: 0, colors: [], power: null, subtypes: ['Forest'] }],
    ['a star P/T', { pt: '*/1+*' }, { power: { n: 0, star: true }, toughness: { n: 1, star: true } }],
    ['loyalty', { typeLine: 'Legendary Planeswalker ' + EM + ' Quill', pt: undefined, loyalty: '4' }, { loyalty: { n: 4, star: false }, types: ['planeswalker'] }],
    ['mainType fills in a type line with no type', { typeLine: 'Bird', mainType: 'Creature' }, { types: ['creature'] }],
  ])('%s', (_label, over, face) => {
    const def = makeDef({ owner: 0, card: wire(over) });
    expect(def.faces[0]).toMatchObject(face);
    expect(def.warnings).toStrictEqual([]);
  });

  it.each<[string, Partial<WireCard>, RegExp]>([
    ['an unreadable mana cost', { manaCost: '{Q}' }, /mana cost "\{Q\}" could not be read/],
    ['a type line with no card type', { typeLine: 'Thing', mainType: '' }, /names no card type/],
    ['an unreadable P/T', { pt: 'big' }, /power\/toughness "big" could not be read/],
  ])('warns about %s and still makes a def', (_label, over, warning) => {
    const def = makeDef({ owner: 0, card: wire(over) });
    expect(def.warnings.join('\n')).toMatch(warning);
    expect(def.faces).toHaveLength(1);
  });

  it('takes a back face, with its own abilities, and both faces\' colors in the identity (CR 903.4d)', () => {
    const def = makeDef({
      owner: 0,
      card: wire({ name: 'Day Owl', manaCost: '1W', layout: 'transform', transform: 'Night Owl' }),
      back: wire({ name: 'Night Owl', manaCost: '', colors: ['B'], side: 'back', pt: '4/4' }),
      extra: [keywordAbility('flying')],
      extraBack: [keywordAbility('menace')],
    });
    expect(def.faces.map((f) => f.name)).toStrictEqual(['Day Owl', 'Night Owl']);
    expect(def.colorIdentity).toStrictEqual(['W', 'B']);
    expect(faceOf(def, 'back')).toMatchObject({ name: 'Night Owl', abilities: [{ kw: 'menace' }], power: { n: 4 } });
    expect(faceOf(def, 'front').name).toBe('Day Owl');
    expect(faceOf(makeDef({ owner: 0, card: wire() }), 'back').name).toBe('Owl Witch');
  });

  it.each<[string, string, boolean]>([
    ['nothing written', '', true], ['only spaces', '  ', true], ['unreadable', '{Q}', true],
    ['{0}', '{0}', false], ['a bare 0', '0', false], ['a real cost', '1W', false],
  ])('tells a face with no mana cost from a cost of nothing: %s (CR 118.5, 118.6, 202.1b)', (_label, manaCost, none) => {
    expect(makeDef({ owner: 0, card: wire({ manaCost }) }).faces[0]).toMatchObject({ noManaCost: none, manaCost: manaCost === '1W' ? [{ kind: 'generic', n: 1 }, { kind: 'color', c: 'W' }] : [] });
  });

  it.each<[string, boolean, boolean]>([
    ['modal_dfc', true, true], ['Modal_DFC', true, true], ['transform', true, false], ['meld', true, false], ['normal', true, false], ['', true, false],
    ['modal_dfc', false, false],
  ])('only a two-faced card of a modal layout is a modal double-faced card: %j (CR 712.3)', (layout, twoFaced, modal) => {
    const def = makeDef({ owner: 0, card: wire({ layout }), ...(twoFaced ? { back: wire({ name: 'Night Owl', side: 'back', layout }) } : {}) });
    expect(isModalDfc(def)).toBe(modal);
  });

  it('keys related tokens to the same owner', () => {
    expect(makeDef({ owner: 2, card: wire({ related: ['Sprite', 'Gold Coin'] }) }).related).toStrictEqual(['2/sprite', '2/gold coin']);
    expect(makeDef({ owner: 'builtin', card: wire({ name: 'Treasure' }) })).toMatchObject({ key: 'builtin/treasure', owner: null });
  });
});

describe('makeLibrary', () => {
  const a = makeDef({ owner: 0, card: wire() });
  const b = makeDef({ owner: 1, card: wire() });

  it('looks defs up by key and by owner and name', () => {
    const lib = makeLibrary([a, b]);
    expect(Object.keys(lib.defs)).toStrictEqual(['0/owl witch', '1/owl witch']);
    expect(getDef(lib, '0/owl witch')).toBe(a);
    expect(findDef(lib, '2/owl witch')).toBeUndefined();
    expect(findDef(lib, 'constructor')).toBeUndefined();
    expect(() => getDef(lib, '2/owl witch')).toThrow(/no card definition/);
    expect(defByName(lib, 1, 'OWL  WITCH')).toBe(b);
    expect(defByName(lib, 'builtin', 'Owl Witch')).toBeUndefined();
  });

  it('is immutable, all the way down', () => {
    const lib = makeLibrary([makeDef({ owner: 0, card: wire(), extra: [keywordAbility('flying')] })]);
    const def = getDef(lib, '0/owl witch');
    expect(Object.isFrozen(lib)).toBe(true);
    expect(Object.isFrozen(lib.defs)).toBe(true);
    expect(Object.isFrozen(def.faces[0]?.abilities[0])).toBe(true);
    expect(() => { (def.faces[0] as { name: string }).name = 'Changed'; }).toThrow(TypeError);
    expect(() => { def.faces[0]?.subtypes.push('Wizard'); }).toThrow(TypeError);
    expect(() => { (lib.defs as Record<string, unknown>)['9/new'] = def; }).toThrow(TypeError);
  });

  it('lets a later def replace an earlier one, and extends without touching the original', () => {
    const newer = makeDef({ owner: 0, card: wire({ pt: '5/5' }) });
    expect(getDef(makeLibrary([a, newer]), '0/owl witch')).toBe(newer);
    const lib = makeLibrary([a]);
    const more = extendLibrary(lib, [b]);
    expect(Object.keys(more.defs)).toHaveLength(2);
    expect(Object.keys(lib.defs)).toHaveLength(1);
  });
});

describe('printedValues (CR 707.2)', () => {
  it('comes from the card face, the token definition, or the copied values', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), token('Sprite', 1, 1)]] });
    const bear = sc.find('Bear');
    expect(printedValues(sc.state, sc.lib, bear)).toMatchObject({ name: 'Bear', types: ['creature'], power: { n: 2, star: false } });
    expect(printedName(sc.state, sc.lib, sc.find('Sprite'))).toBe('Sprite');
    bear.copyOf = { ...sc.find('Sprite').tokenDef!.values, name: 'Copied Sprite' };
    expect(printedName(sc.state, sc.lib, bear)).toBe('Copied Sprite');
  });

  it('is null for an ability, which has no characteristics of its own', () => {
    const sc = scenario();
    const ability = makeObject({ id: 'oability001', kind: 'ability', owner: 0, zone: 'stack', timestamp: 1 });
    expect(printedValues(sc.state, sc.lib, ability)).toBeNull();
    expect(printedName(sc.state, sc.lib, ability)).toBeNull();
  });
});
