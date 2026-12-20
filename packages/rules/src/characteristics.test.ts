import { describe, expect, it } from 'vitest';
import { allChars, chars } from './characteristics.js';
import { keywordAbility, tapForMana } from './ir.js';
import type { CopiableValues, ContinuousEffect, GameState } from './state.js';
import { makeObject, makeStackData, stamp, zoneList } from './state.js';
import {
  artifact, asCommander, basic, commander, creature, enchantment, instant, land, planeswalker, placed, scenario, sorcery, token,
} from './testing/scenario.js';

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

describe('printed values, by kind of card', () => {
  const sc = scenario({
    battlefield: [[
      creature('Bear', '{1}{G}', 2, 3, { keywords: ['trample'], subtypes: ['Bear'] }),
      land('Twin Peaks', ['R', 'G']),
      artifact('Idol', '{3}'),
      enchantment('Halo', '{1}{W}'),
      planeswalker('Sage', '{2}{U}{U}', 4),
      commander('Queen', '{3}{W}{B}', 4, 4, { keywords: ['flying'] }),
    ]],
    hands: [[instant('Zap', '{R}'), sorcery('Burn', '{X}{R}')]],
  });

  it.each<[string, Partial<Record<string, unknown>>]>([
    ['Bear', { types: ['creature'], subtypes: ['Bear'], colors: ['G'], manaValue: 2, power: 2, toughness: 3, basePower: 2, baseToughness: 3, loyalty: null, keywords: ['trample'] }],
    ['Twin Peaks', { types: ['land'], colors: [], manaValue: 0, power: null, toughness: null, keywords: [] }],
    ['Idol', { types: ['artifact'], colors: [], manaValue: 3, power: null }],
    ['Halo', { types: ['enchantment'], colors: ['W'], manaValue: 2 }],
    ['Sage', { types: ['planeswalker'], supertypes: ['legendary'], colors: ['U'], manaValue: 4, loyalty: 0, power: null }],
    ['Queen', { types: ['creature'], supertypes: ['legendary'], colors: ['W', 'B'], manaValue: 5, commander: true, power: 4, keywords: ['flying'] }],
    ['Zap', { types: ['instant'], colors: ['R'], manaValue: 1, zone: 'hand', power: null }],
    ['Burn', { types: ['sorcery'], colors: ['R'], manaValue: 1, zone: 'hand' }],
  ])('%s', (name, expected) => {
    const d = chars(sc.state, sc.lib, sc.id(name));
    expect(d).toMatchObject({ name, owner: 0, controller: 0, kind: 'card', tapped: false, faceDown: false, damage: 0, partial: false, ...expected });
  });

  it('names the card, its def and its face', () => {
    const d = chars(sc.state, sc.lib, sc.id('Bear'));
    const card = sc.card('Bear');
    expect([d.card, d.def, d.face, d.zone]).toStrictEqual([card.key, card.def, 'front', 'battlefield']);
    expect(d.manaCost).toStrictEqual([{ kind: 'generic', n: 1 }, { kind: 'color', c: 'G' }]);
  });

  it('a card that is not a commander is not marked, a commander is', () => {
    expect(chars(sc.state, sc.lib, sc.id('Bear')).commander).toBe(false);
    const sc2 = scenario({ battlefield: [[asCommander(artifact('Idol', '{3}'))]] });
    expect(chars(sc2.state, sc2.lib, sc2.id('Idol')).commander).toBe(true);
  });

  it('a creature card off the battlefield keeps its printed power and toughness; a noncreature permanent has none (CR 208.3)', () => {
    const s = scenario({ hands: [[creature('Cub', '{G}', 1, 1)]], battlefield: [[artifact('Idol', '{3}')]] });
    expect(chars(s.state, s.lib, s.id('Cub'))).toMatchObject({ power: 1, toughness: 1 });
    expect(chars(s.state, s.lib, s.id('Idol'))).toMatchObject({ power: null, toughness: null });
  });

  it('battlefield state: controller, tapped, damage, counters, attachment', () => {
    const s = scenario({
      battlefield: [[placed(creature('Bear', '{1}{G}', 2, 2), { tapped: true, damage: 1, controller: 1, counters: { oil: 2 } }), placed(enchantment('Halo', '{W}'), { attachedTo: 'Bear' })], []],
    });
    const d = chars(s.state, s.lib, s.id('Bear'));
    expect([d.owner, d.controller, d.tapped, d.damage, d.counters]).toStrictEqual([0, 1, true, 1, { oil: 2 }]);
    expect(chars(s.state, s.lib, s.id('Halo')).attachedTo).toStrictEqual({ obj: s.id('Bear') });
  });
});

describe('intrinsic mana abilities of basic land types (CR 305.6)', () => {
  it.each<[string, string]>([['Plains', 'W'], ['Island', 'U'], ['Swamp', 'B'], ['Mountain', 'R'], ['Forest', 'G']])('%s taps for %s', (type, color) => {
    const sc = scenario({ battlefield: [[basic(type as 'Forest')]] });
    const d = chars(sc.state, sc.lib, sc.id(type));
    expect(d.abilities).toHaveLength(1);
    expect(d.abilities[0]?.origin).toStrictEqual({ k: 'intrinsic', subtype: type });
    expect(d.abilities[0]?.ir).toStrictEqual(tapForMana(color));
    expect(d.supertypes).toStrictEqual(['basic']);
  });

  it('a land with two basic types has both, after its printed ability, once each', () => {
    const sc = scenario({ battlefield: [[land('Twin Peaks', ['C'], { subtypes: ['Mountain', 'Forest', 'Mountain'] })]] });
    const d = chars(sc.state, sc.lib, sc.id('Twin Peaks'));
    expect(d.abilities.map((a) => a.origin)).toStrictEqual([{ k: 'printed', index: 0 }, { k: 'intrinsic', subtype: 'Mountain' }, { k: 'intrinsic', subtype: 'Forest' }]);
  });

  it('a nonbasic land with a basic type gets it too (CR 305.8), anywhere, in hand as well', () => {
    const sc = scenario({ hands: [[land('Marsh Hold', [], { subtypes: ['Swamp'] })]] });
    expect(chars(sc.state, sc.lib, sc.id('Marsh Hold')).abilities.map((a) => a.origin.k)).toStrictEqual(['intrinsic']);
  });

  it('a nonland with a basic land subtype gets nothing; a land with other subtypes gets nothing', () => {
    const sc = scenario({ battlefield: [[creature('Odd', '{1}', 1, 1, { subtypes: ['Forest'] }), land('Cave', ['C'], { subtypes: ['Cave'] })]] });
    expect(chars(sc.state, sc.lib, sc.id('Odd')).abilities).toStrictEqual([]);
    expect(chars(sc.state, sc.lib, sc.id('Cave')).abilities.map((a) => a.origin.k)).toStrictEqual(['printed']);
  });

  it('shares nothing mutable between objects or with the next call', () => {
    const sc = scenario({ battlefield: [[basic('Forest', 'Forest A'), basic('Forest', 'Forest B')]] });
    const a = chars(sc.state, sc.lib, sc.id('Forest A'));
    a.abilities.length = 0;
    a.subtypes.push('Island');
    a.counters['x'] = 1;
    const b = chars(sc.state, sc.lib, sc.id('Forest B'));
    expect([b.abilities.length, b.subtypes, b.counters]).toStrictEqual([1, ['Forest'], {}]);
    expect(chars(sc.state, sc.lib, sc.id('Forest A')).abilities).toHaveLength(1);
  });
});

describe('counters', () => {
  it.each<[string, Record<string, number>, [number, number]]>([
    ['none', {}, [2, 2]],
    ['two +1/+1', { '+1/+1': 2 }, [4, 4]],
    ['one -1/-1', { '-1/-1': 1 }, [1, 1]],
    ['+1/+1 and -1/-1 both stay on and add up (the state-based action removes the pair later)', { '+1/+1': 2, '-1/-1': 1 }, [3, 3]],
    ['enough -1/-1 makes it 0 or less', { '-1/-1': 4 }, [-2, -2]],
    ['a +2/+2 counter of another name', { '+2/+2': 1 }, [4, 4]],
    ['oil counters do nothing', { oil: 3 }, [2, 2]],
  ])('%s', (_name, counters, expected) => {
    const sc = scenario({ battlefield: [[placed(creature('Bear', '{1}{G}', 2, 2), { counters })]] });
    const d = chars(sc.state, sc.lib, sc.id('Bear'));
    expect([d.power, d.toughness]).toStrictEqual(expected);
    expect([d.basePower, d.baseToughness]).toStrictEqual([2, 2]);
    expect(d.counters).toStrictEqual(counters);
  });

  it('loyalty counters are the loyalty of a planeswalker on the battlefield (CR 306.5b)', () => {
    const sc = scenario({ battlefield: [[placed(planeswalker('Sage', '{3}{U}', 4), { counters: { loyalty: 3 } })]], hands: [[planeswalker('Seer', '{2}{R}', 5)]] });
    expect(chars(sc.state, sc.lib, sc.id('Sage')).loyalty).toBe(3);
    // Off the battlefield the printed loyalty shows (CR 209.1).
    expect(chars(sc.state, sc.lib, sc.id('Seer')).loyalty).toBe(5);
  });

  it('counters on a noncreature give it no power', () => {
    const sc = scenario({ battlefield: [[placed(artifact('Idol', '{3}'), { counters: { '+1/+1': 2 } })]] });
    expect(chars(sc.state, sc.lib, sc.id('Idol')).power).toBeNull();
  });
});

describe('tokens, copies, abilities and emblems', () => {
  it('a token has the values of its definition', () => {
    const sc = scenario({ battlefield: [[token('Sprite', 1, 1, { keywords: ['flying'], colors: ['U'] })]] });
    const d = chars(sc.state, sc.lib, sc.id('Sprite'));
    expect(d).toMatchObject({ kind: 'token', card: null, name: 'Sprite', types: ['creature'], subtypes: ['Sprite'], colors: ['U'], power: 1, toughness: 1, keywords: ['flying'], commander: false });
  });

  it('copyOf replaces the values of the card (CR 707.2) and its abilities are numbered from the copy', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), creature('Drake', '{2}{U}', 1, 3, { keywords: ['flying', 'haste'] })]] });
    const bear = sc.state.objects[sc.id('Bear')];
    const drake = chars(sc.state, sc.lib, sc.id('Drake'));
    if (!bear) throw new Error('no bear');
    const values: CopiableValues = {
      name: drake.name, manaCost: drake.manaCost, colors: drake.colors, supertypes: [], types: ['creature'], subtypes: [],
      power: { n: 1, star: false }, toughness: { n: 3, star: false }, loyalty: null, abilities: drake.abilities.map((a) => a.ir),
    };
    bear.copyOf = values;
    const d = chars(sc.state, sc.lib, bear.id);
    expect([d.name, d.keywords, d.manaValue, d.power, d.toughness, d.card]).toStrictEqual(['Drake', ['flying', 'haste'], 3, 1, 3, sc.card('Bear').key]);
  });

  it('a star power or toughness uses its fixed part (CR 208.2a)', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const bear = sc.state.objects[sc.id('Bear')];
    if (!bear) throw new Error('no bear');
    bear.copyOf = { name: 'Star', manaCost: [], colors: [], supertypes: [], types: ['creature'], subtypes: [], power: { n: 1, star: true }, toughness: { n: 0, star: true }, loyalty: null, abilities: [] };
    expect(chars(sc.state, sc.lib, bear.id)).toMatchObject({ power: 1, toughness: 0 });
  });

  it('an ability on the stack has no characteristics but is named after its source as it was', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const lki = chars(sc.state, sc.lib, sc.id('Bear'));
    const id = 'o-ability';
    const obj = makeObject({ id, kind: 'ability', owner: 0, zone: 'stack', timestamp: stamp(sc.state), controller: 1 });
    obj.stack = makeStackData({ kind: 'triggered', text: 'draw', confidence: 'understood', source: sc.id('Bear'), sourceLki: lki });
    sc.state.objects[id] = obj;
    zoneList(sc.state, 'stack').push(id);
    const d = chars(sc.state, sc.lib, id);
    expect(d).toMatchObject({ kind: 'ability', name: 'Bear', types: [], abilities: [], power: null, controller: 1, zone: 'stack' });
  });

  it('an emblem has an empty set of characteristics', () => {
    const sc = scenario({});
    const id = 'o-emblem';
    sc.state.objects[id] = makeObject({ id, kind: 'emblem', owner: 0, zone: 'command', timestamp: stamp(sc.state) });
    zoneList(sc.state, 'command').push(id);
    expect(chars(sc.state, sc.lib, id)).toMatchObject({ kind: 'emblem', name: '', types: [], abilities: [] });
  });

  it('throws for an id that names nothing', () => {
    const sc = scenario({});
    expect(() => chars(sc.state, sc.lib, 'o-nothing')).toThrow('no object');
  });
});

describe('purity', () => {
  const effectsOn = (sc: ReturnType<typeof scenario>, id: string): ContinuousEffect[] => [
    { id: 'a', layer: '7c', timestamp: 1, source: null, controller: 0, affected: { locked: [id] }, modify: { k: 'addPT', power: 1, toughness: 1 }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' },
    { id: 'b', layer: '6', timestamp: 2, source: null, controller: 0, affected: { filter: { types: ['creature'] } }, modify: { k: 'addAbilities', abilities: [keywordAbility('haste')] }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' },
    { id: 'c', layer: '4', timestamp: 3, source: null, controller: 0, affected: { filter: { types: ['land'] } }, modify: { k: 'setTypes', supertypes: null, types: null, subtypes: ['Island'] }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' },
    { id: 'd', layer: '5', timestamp: 4, source: null, controller: sc.state.seats - 1, affected: { filter: {} }, modify: { k: 'addColors', colors: ['R'] }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' },
  ];

  it('chars and allChars change neither the state nor the library (both deep-frozen)', () => {
    const sc = scenario({ battlefield: [[placed(creature('Bear', '{1}{G}', 2, 2, { keywords: ['flying'] }), { counters: { '+1/+1': 1 } }), land('Twin Peaks', ['R', 'G']), basic('Forest')]], hands: [[instant('Zap', '{R}')]] });
    sc.state.effects = effectsOn(sc, sc.id('Bear'));
    const before = JSON.stringify(sc.state);
    deepFreeze(sc.state);
    deepFreeze(sc.lib);
    const one = chars(sc.state, sc.lib, sc.id('Bear'));
    expect(one).toMatchObject({ power: 4, toughness: 4, colors: ['R', 'G'] });
    expect(allChars(sc.state, sc.lib)).toHaveLength(3);
    expect(allChars(sc.state, sc.lib, 'hand')).toHaveLength(1);
    expect(JSON.stringify(sc.state)).toBe(before);
  });

  it('answers the state of RIGHT NOW: changes within one state.v show at once (no cache keyed by v)', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const id = sc.id('Bear');
    const obj = (sc.state as GameState).objects[id];
    if (!obj) throw new Error('no bear');
    expect(chars(sc.state, sc.lib, id).power).toBe(2);
    obj.counters['+1/+1'] = 1;
    expect(chars(sc.state, sc.lib, id).power).toBe(3);
    sc.state.effects.push({ id: 'z', layer: '7c', timestamp: 9, source: null, controller: 0, affected: { locked: [id] }, modify: { k: 'addPT', power: 2, toughness: 0 }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' });
    expect(chars(sc.state, sc.lib, id).power).toBe(5);
    sc.state.effects = [];
    obj.status.tapped = true;
    expect(chars(sc.state, sc.lib, id)).toMatchObject({ power: 3, tapped: true });
    obj.copyOf = null;
    delete obj.counters['+1/+1'];
    expect(chars(sc.state, sc.lib, id).power).toBe(2);
  });

  it('results are fresh values each time', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const a = chars(sc.state, sc.lib, sc.id('Bear'));
    const b = chars(sc.state, sc.lib, sc.id('Bear'));
    expect(a).toStrictEqual(b);
    expect(a).not.toBe(b);
    expect(a.types).not.toBe(b.types);
  });
});

describe('allChars', () => {
  it('gives every object of the zone in zone order, equal to chars one by one', () => {
    const sc = scenario({ players: 3, battlefield: [[creature('Bear', '{1}{G}', 2, 2), basic('Forest')], [creature('Drake', '{2}{U}', 1, 3)], []], hands: [[instant('Zap', '{R}')], [], [sorcery('Burn', '{R}')]] });
    sc.state.effects.push({ id: 'z', layer: '7c', timestamp: 9, source: null, controller: 1, affected: { filter: { types: ['creature'], controller: 'you' } }, modify: { k: 'addPT', power: 1, toughness: 1 }, cda: false, duration: 'permanent', createdTurn: 1, origin: 'resolved' });
    const all = allChars(sc.state, sc.lib);
    expect(all.map((d) => d.name)).toStrictEqual(['Bear', 'Forest', 'Drake']);
    expect(all).toStrictEqual(sc.state.zones.battlefield.map((id) => chars(sc.state, sc.lib, id)));
    expect(all.map((d) => d.power)).toStrictEqual([2, null, 2]);
    expect(allChars(sc.state, sc.lib, 'hand').map((d) => d.name)).toStrictEqual(['Zap', 'Burn']);
    expect(allChars(sc.state, sc.lib, 'graveyard')).toStrictEqual([]);
    expect(allChars(sc.state, sc.lib, 'exile')).toStrictEqual([]);
  });
});
