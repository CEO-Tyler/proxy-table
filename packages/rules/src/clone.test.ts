import { describe, expect, it } from 'vitest';
import { assertJson, canonicalJson, clone, findNonJson, hashState, hashString, LOOP_HASH_OMIT } from './clone.js';
import { creature, scenario } from './testing/scenario.js';

class Card {
  constructor(public name: string) {}
}

/** Values that must never be in state, with a word the error has to contain. */
const NON_JSON: [string, unknown, RegExp][] = [
  ['undefined', undefined, /undefined/],
  ['an undefined property', { a: 1, b: undefined }, /\$\.b is undefined/],
  ['an undefined array item', [1, undefined], /\$\[1\] is undefined/],
  ['a Map', new Map([['a', 1]]), /Map/],
  ['a Set', { seen: new Set([1]) }, /\$\.seen is a Set/],
  ['a Date', { at: new Date(0) }, /Date/],
  ['a class instance', { card: new Card('Bear') }, /\$\.card is a Card/],
  ['a function', { run: () => 1 }, /function/],
  ['a symbol', { s: Symbol('x') }, /symbol/],
  ['a bigint', { n: 10n }, /bigint/],
  ['NaN', { n: Number.NaN }, /NaN/],
  ['infinity', [Number.POSITIVE_INFINITY], /Infinity/],
  ['a sparse array', [1, , 3], /hole/],
  ['a typed array', { bytes: new Uint8Array(2) }, /Uint8Array/],
  ['something deep inside', { a: [{ b: { c: new Map() } }] }, /\$\.a\[0\]\.b\.c is a Map/],
];

describe('clone', () => {
  it.each<[string, unknown]>([
    ['null', null],
    ['a number', 3],
    ['a negative fraction', -0.5],
    ['a string', 'Bear'],
    ['booleans', [true, false]],
    ['an empty object and array', { a: {}, b: [] }],
    ['nested data', { zones: { hand: [['o1', 'o2'], []] }, turn: { priority: null }, n: [1, [2, [3]]] }],
    ['keys that look like numbers or protos', { 1: 'a', constructor: 'b', toString: 'c' }],
    ['an object without a prototype', Object.assign(Object.create(null) as object, { a: 1 })],
  ])('round-trips %s', (_label, value) => {
    const copy = clone(value);
    expect(copy).toEqual(value);
    expect(JSON.stringify(copy)).toBe(JSON.stringify(value));
  });

  it('shares nothing with the original', () => {
    const original = { list: [{ n: 1 }], map: { a: { b: [1, 2] } } };
    const copy = clone(original);
    expect(copy).not.toBe(original);
    expect(copy.list).not.toBe(original.list);
    expect(copy.list[0]).not.toBe(original.list[0]);
    expect(copy.map.a.b).not.toBe(original.map.a.b);
    copy.map.a.b.push(3);
    (copy.list[0] as { n: number }).n = 2;
    expect(original).toStrictEqual({ list: [{ n: 1 }], map: { a: { b: [1, 2] } } });
  });

  it('gives a mutable copy of frozen data', () => {
    const copy = clone(Object.freeze({ list: Object.freeze([1]) as number[] }));
    copy.list.push(2);
    expect(copy.list).toStrictEqual([1, 2]);
  });

  it.each(NON_JSON)('rejects %s', (_label, value, message) => {
    expect(() => clone(value)).toThrow(message);
  });

  it('rejects a cycle instead of overflowing the stack', () => {
    const a: Record<string, unknown> = {};
    a.self = a;
    expect(() => clone(a)).toThrow(/too deep/);
  });

  it('copies a whole game state to an equal, separate one', () => {
    const { state } = scenario({ players: 4, battlefield: [[creature('Bear', '{1}{G}', 2, 2)]], hands: [[], [creature('Owl', '{U}', 1, 1)]] });
    const copy = clone(state);
    expect(copy).toStrictEqual(state);
    expect(copy.zones.battlefield).not.toBe(state.zones.battlefield);
    expect(hashState(copy)).toBe(hashState(state));
  });
});

describe('findNonJson and assertJson', () => {
  it.each(NON_JSON)('finds %s', (_label, value, message) => {
    expect(findNonJson(value)).toMatch(message);
    expect(() => assertJson(value, 'state')).toThrow(/state is not plain JSON/);
  });

  it('reports a cycle', () => {
    const a: Record<string, unknown> = { b: {} };
    (a.b as Record<string, unknown>).back = a;
    expect(findNonJson(a)).toBe('$.b.back is a cycle');
  });

  it('accepts the same object twice when it is not a cycle', () => {
    const shared = { n: 1 };
    expect(findNonJson({ a: shared, b: shared })).toBeNull();
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['plain nested data', { a: [1, 'x', true, null, { b: [] }] }],
  ])('accepts %s', (_label, value) => {
    expect(findNonJson(value)).toBeNull();
    expect(() => assertJson(value)).not.toThrow();
  });
});

describe('hashState', () => {
  it('is 16 hex digits', () => {
    expect(hashState({ a: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });

  it('does not depend on key order', () => {
    expect(hashState({ a: 1, b: { c: 2, d: [3] } })).toBe(hashState({ b: { d: [3], c: 2 }, a: 1 }));
    expect(canonicalJson({ b: 1, a: { d: 1, c: 2 } })).toBe('{"a":{"c":2,"d":1},"b":1}');
  });

  it.each<[string, unknown, unknown]>([
    ['a changed number', { a: 1 }, { a: 2 }],
    ['array order', { a: [1, 2] }, { a: [2, 1] }],
    ['a key name', { a: 1 }, { b: 1 }],
    ['null and zero', { a: null }, { a: 0 }],
    ['a number and its string', { a: 1 }, { a: '1' }],
    ['an empty array and object', { a: [] }, { a: {} }],
    ['nesting', { a: [[1], 2] }, { a: [1, [2]] }],
    ['a missing key and a null', {}, { a: null }],
  ])('tells apart %s', (_label, a, b) => {
    expect(hashState(a as object)).not.toBe(hashState(b as object));
  });

  it('survives a JSON round trip of a game state', () => {
    const { state } = scenario({ players: 3, seed: 5, battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    expect(hashState(JSON.parse(JSON.stringify(state)) as object)).toBe(hashState(state));
  });

  it('is the same for the same scenario and differs with the seed', () => {
    const build = (seed: number) => scenario({ seed, battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] }).state;
    expect(hashState(build(1))).toBe(hashState(build(1)));
    expect(hashState(build(1))).not.toBe(hashState(build(2)));
  });

  it('leaves out the keys asked for', () => {
    const { state } = scenario();
    const later = clone(state);
    later.v += 1;
    later.eventSeq += 3;
    expect(hashState(later)).not.toBe(hashState(state));
    expect(hashState(later, LOOP_HASH_OMIT)).toBe(hashState(state, LOOP_HASH_OMIT));
    later.players[0]!.life -= 1;
    expect(hashState(later, LOOP_HASH_OMIT)).not.toBe(hashState(state, LOOP_HASH_OMIT));
  });

  it.each(NON_JSON.filter(([label]) => label !== 'a sparse array'))('rejects %s', (_label, value, message) => {
    expect(() => hashState({ value })).toThrow(message.source.includes('\\$') ? /hash/ : message);
  });

  it('hashes strings stably', () => {
    expect(hashString('')).toBe(hashString(''));
    expect(hashString('a')).not.toBe(hashString('b'));
    expect(hashString('ab')).not.toBe(hashString('ba'));
  });
});
