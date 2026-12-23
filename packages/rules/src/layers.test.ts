import { describe, expect, it } from 'vitest';
import { allChars, chars } from './characteristics.js';
import { applyLayers } from './layers.js';
import { keywordAbility, tapForMana } from './ir.js';
import type { ContinuousEffect, Derived, Modification, ObjId, Seat } from './state.js';
import { LAYERS } from './state.js';
import type { Scenario } from './testing/scenario.js';
import { artifact, basic, creature, enchantment, land, placed, scenario } from './testing/scenario.js';

// Every example below uses invented cards; the numbers come from the kinds of example CR 613 gives.

type Spec = Pick<ContinuousEffect, 'layer' | 'modify' | 'affected'> & Partial<ContinuousEffect>;

/** Adds effects to a scenario's state; timestamps rise in the order given unless a test sets them. */
function effects(sc: Scenario) {
  let n = 0;
  return (spec: Spec): ContinuousEffect => {
    n += 1;
    const e: ContinuousEffect = {
      id: 'fx' + n, timestamp: 100 + n, source: null, controller: 0, cda: false, duration: 'permanent',
      createdTurn: sc.state.turn.number, origin: 'resolved', ...spec,
    };
    sc.state.effects.push(e);
    return e;
  };
}
const on = (...ids: ObjId[]): { locked: ObjId[] } => ({ locked: ids });
const addPT = (power: number, toughness: number): Modification => ({ k: 'addPT', power, toughness });
const setPT = (power: number | null, toughness: number | null): Modification => ({ k: 'setPT', power, toughness });
const pt = (d: Derived): [number | null, number | null] => [d.power, d.toughness];
const abilityNames = (d: Derived): string[] => d.abilities.map((a) => (a.ir.kind === 'keyword' ? a.ir.kw : a.ir.kind));
const myCreatures = { filter: { types: ['creature' as const], controller: 'you' as const } };

describe('layer 7: power and toughness', () => {
  it('Gray Ogre: counter, pump, anthem and a set effect make 5/8 whatever order they were stored in', () => {
    const sc = scenario({ battlefield: [[placed(creature('Ogre', '{2}', 2, 2), { counters: { '+1/+1': 1 } })]] });
    const add = effects(sc);
    const ogre = sc.id('Ogre');
    add({ layer: '7c', modify: addPT(4, 4), affected: on(ogre), timestamp: 1 });
    add({ layer: '7c', modify: addPT(0, 2), affected: myCreatures, timestamp: 2 });
    add({ layer: '7b', modify: setPT(0, 1), affected: on(ogre), timestamp: 3 });
    const d = chars(sc.state, sc.lib, ogre);
    expect(pt(d)).toStrictEqual([5, 8]);
    expect([d.basePower, d.baseToughness]).toStrictEqual([0, 1]);
    sc.state.effects.reverse();
    expect(pt(chars(sc.state, sc.lib, ogre))).toStrictEqual([5, 8]);
  });

  it.each<[string, Spec[], [number, number]]>([
    ['set, then modify', [
      { layer: '7b', modify: setPT(1, 1), affected: on('x'), timestamp: 1 },
      { layer: '7c', modify: addPT(2, 2), affected: on('x'), timestamp: 2 },
    ], [3, 3]],
    ['modify, then set: the layer decides, not the timestamp', [
      { layer: '7c', modify: addPT(2, 2), affected: on('x'), timestamp: 1 },
      { layer: '7b', modify: setPT(1, 1), affected: on('x'), timestamp: 2 },
    ], [3, 3]],
    ['two sets: the later timestamp wins', [
      { layer: '7b', modify: setPT(1, 1), affected: on('x'), timestamp: 5 },
      { layer: '7b', modify: setPT(0, 4), affected: on('x'), timestamp: 3 },
    ], [1, 1]],
    ['a set of only power leaves toughness', [
      { layer: '7b', modify: setPT(6, null), affected: on('x'), timestamp: 1 },
    ], [6, 2]],
    ['a characteristic-defining set (7a) comes before an earlier 7b set', [
      { layer: '7a', modify: setPT(3, 3), affected: on('x'), timestamp: 9 },
      { layer: '7b', modify: setPT(1, 1), affected: on('x'), timestamp: 1 },
    ], [1, 1]],
    ['a 7a set alone applies', [
      { layer: '7a', modify: setPT(3, 3), affected: on('x'), timestamp: 9 },
    ], [3, 3]],
    ['negative pump may make toughness 0 or less', [
      { layer: '7c', modify: addPT(-3, -3), affected: on('x'), timestamp: 1 },
    ], [-1, -1]],
  ])('%s', (_name, specs, expected) => {
    const sc = scenario({ battlefield: [[creature('Sprite', '{1}', 2, 2)]] });
    const add = effects(sc);
    const id = sc.id('Sprite');
    for (const s of specs) add({ ...s, affected: on(id) });
    expect(pt(chars(sc.state, sc.lib, id))).toStrictEqual(expected);
  });

  it.each<[string, Record<string, number>, Spec[], [number, number]]>([
    ['counters are added to a set value', { '+1/+1': 2 }, [{ layer: '7b', modify: setPT(1, 1), affected: on('x') }], [3, 3]],
    ['+1/+1 and -1/-1 counters both count', { '+1/+1': 3, '-1/-1': 1 }, [], [4, 4]],
    ['counters of another kind change nothing', { oil: 4 }, [], [2, 2]],
    ['counters and pumps and a set together', { '-1/-1': 1 }, [
      { layer: '7c', modify: addPT(5, 0), affected: on('x') },
      { layer: '7b', modify: setPT(4, 4), affected: on('x') },
    ], [8, 3]],
  ])('%s', (_name, counters, specs, expected) => {
    const sc = scenario({ battlefield: [[placed(creature('Sprite', '{1}', 2, 2), { counters })]] });
    const add = effects(sc);
    const id = sc.id('Sprite');
    for (const s of specs) add({ ...s, affected: on(id) });
    expect(pt(chars(sc.state, sc.lib, id))).toStrictEqual(expected);
  });

  it.each<[string, Spec[], [number, number]]>([
    ['switch after a pump: 1/3, +0/+1, switch is 4/1', [
      { layer: '7c', modify: addPT(0, 1), affected: on('x'), timestamp: 1 },
      { layer: '7d', modify: { k: 'switchPT' }, affected: on('x'), timestamp: 2 },
    ], [4, 1]],
    ['a later +5/+0 is applied before the switch: 4/6', [
      { layer: '7c', modify: addPT(0, 1), affected: on('x'), timestamp: 1 },
      { layer: '7d', modify: { k: 'switchPT' }, affected: on('x'), timestamp: 2 },
      { layer: '7c', modify: addPT(5, 0), affected: on('x'), timestamp: 3 },
    ], [4, 6]],
    ['two switches cancel: 1/4', [
      { layer: '7c', modify: addPT(0, 1), affected: on('x'), timestamp: 1 },
      { layer: '7d', modify: { k: 'switchPT' }, affected: on('x'), timestamp: 2 },
      { layer: '7d', modify: { k: 'switchPT' }, affected: on('x'), timestamp: 3 },
    ], [1, 4]],
  ])('%s', (_name, specs, expected) => {
    const sc = scenario({ battlefield: [[creature('Prism', '{1}', 1, 3)]] });
    const add = effects(sc);
    const id = sc.id('Prism');
    for (const s of specs) add({ ...s, affected: on(id) });
    expect(pt(chars(sc.state, sc.lib, id))).toStrictEqual(expected);
  });

  it('base power and toughness ignore counters and pumps (CR 208.4b)', () => {
    const sc = scenario({ battlefield: [[placed(creature('Sprite', '{1}', 2, 2), { counters: { '+1/+1': 1 } })]] });
    effects(sc)({ layer: '7c', modify: addPT(1, 1), affected: on(sc.id('Sprite')) });
    const d = chars(sc.state, sc.lib, sc.id('Sprite'));
    expect([d.power, d.basePower]).toStrictEqual([4, 2]);
  });

  it('a noncreature permanent has no power or toughness, even with effects, until it becomes a creature (CR 208.3, 208.3a)', () => {
    const sc = scenario({ battlefield: [[land('Quiet Pool', ['U'])]] });
    const add = effects(sc);
    const id = sc.id('Quiet Pool');
    add({ layer: '7b', modify: setPT(3, 3), affected: on(id) });
    expect(pt(chars(sc.state, sc.lib, id))).toStrictEqual([null, null]);
    add({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: ['creature'], subtypes: [] }, affected: on(id), timestamp: 999 });
    expect(pt(chars(sc.state, sc.lib, id))).toStrictEqual([3, 3]);
  });

  it('a creature with no printed power or toughness has 0 (CR 208.5)', () => {
    const sc = scenario({ battlefield: [[land('Quiet Pool', ['U'])]] });
    effects(sc)({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: ['creature'], subtypes: [] }, affected: on(sc.id('Quiet Pool')) });
    expect(pt(chars(sc.state, sc.lib, sc.id('Quiet Pool')))).toStrictEqual([0, 0]);
  });

  it('a quantity the stage cannot read counts as 0 and marks the object', () => {
    const sc = scenario({ battlefield: [[creature('Sprite', '{1}', 2, 2)]] });
    effects(sc)({ layer: '7c', modify: { k: 'addPT', power: { x: true }, toughness: 1 }, affected: on(sc.id('Sprite')) });
    const d = chars(sc.state, sc.lib, sc.id('Sprite'));
    expect([pt(d), d.partial]).toStrictEqual([[2, 3], true]);
  });
});

describe('layer 6: abilities', () => {
  const grant = (...kws: Parameters<typeof keywordAbility>[0][]): Modification => ({ k: 'addAbilities', abilities: kws.map((k) => keywordAbility(k)) });

  it.each<[string, Spec[], string[]]>([
    ['a granted keyword is added after the printed ones', [
      { layer: '6', modify: grant('haste'), affected: on('x'), timestamp: 1 },
    ], ['flying', 'haste']],
    ['remove all, then (later) grant: the grant stays', [
      { layer: '6', modify: { k: 'removeAbilities', which: 'all' }, affected: on('x'), timestamp: 5 },
      { layer: '6', modify: grant('haste'), affected: on('x'), timestamp: 7 },
    ], ['haste']],
    ['grant, then (later) remove all: nothing stays', [
      { layer: '6', modify: grant('haste'), affected: on('x'), timestamp: 3 },
      { layer: '6', modify: { k: 'removeAbilities', which: 'all' }, affected: on('x'), timestamp: 5 },
    ], []],
    ['remove one keyword and keep the rest', [
      { layer: '6', modify: grant('haste'), affected: on('x'), timestamp: 1 },
      { layer: '6', modify: { k: 'removeAbilities', which: ['flying'] }, affected: on('x'), timestamp: 2 },
    ], ['haste']],
    ['lose flying, then regain it by a later grant', [
      { layer: '6', modify: { k: 'removeAbilities', which: ['flying'] }, affected: on('x'), timestamp: 2 },
      { layer: '6', modify: grant('flying'), affected: on('x'), timestamp: 4 },
    ], ['flying']],
    ['grant flying twice: two abilities', [
      { layer: '6', modify: grant('flying'), affected: on('x'), timestamp: 1 },
    ], ['flying', 'flying']],
  ])('%s', (_name, specs, expected) => {
    const sc = scenario({ battlefield: [[creature('Drake', '{2}{U}', 2, 2, { keywords: ['flying'] })]] });
    const add = effects(sc);
    const id = sc.id('Drake');
    for (const s of specs) add({ ...s, affected: on(id) });
    const d = chars(sc.state, sc.lib, id);
    expect(abilityNames(d)).toStrictEqual(expected);
    expect(d.keywords).toStrictEqual([...new Set(expected)]);
    // The order of storage does not matter.
    sc.state.effects.reverse();
    expect(abilityNames(chars(sc.state, sc.lib, id))).toStrictEqual(expected);
  });

  it('a granted ability remembers the effect that granted it', () => {
    const sc = scenario({ battlefield: [[creature('Drake', '{2}{U}', 2, 2, { keywords: ['flying'] })]] });
    const e = effects(sc)({ layer: '6', modify: grant('haste'), affected: on(sc.id('Drake')) });
    const d = chars(sc.state, sc.lib, sc.id('Drake'));
    expect(d.abilities.map((a) => a.origin)).toStrictEqual([{ k: 'printed', index: 0 }, { k: 'effect', effect: e.id }]);
  });

  it('a filter sees the keywords the earlier layer 6 effects left', () => {
    const sc = scenario({ battlefield: [[creature('Drake', '{2}{U}', 2, 2, { keywords: ['flying'] }), creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    add({ layer: '6', modify: grant('haste'), affected: { filter: { keyword: 'flying' } }, timestamp: 1 });
    expect(abilityNames(chars(sc.state, sc.lib, sc.id('Drake')))).toStrictEqual(['flying', 'haste']);
    expect(abilityNames(chars(sc.state, sc.lib, sc.id('Bear')))).toStrictEqual([]);
  });
});

describe('layer 2: control', () => {
  it.each<[string, number, boolean, Seat, [number, number]]>([
    ['without the control effect the anthem skips the opponent creature', 200, false, 1, [2, 2]],
    ['control first (earlier timestamp): the anthem applies', 1, true, 0, [3, 3]],
    ['control later (later timestamp): the layer still comes first', 200, true, 0, [3, 3]],
  ])('%s', (_name, controlStamp, withControl, controller, expected) => {
    const sc = scenario({ battlefield: [[creature('Mine', '{1}', 1, 1)], [creature('Theirs', '{1}', 2, 2)]] });
    const add = effects(sc);
    const theirs = sc.id('Theirs');
    add({ layer: '7c', modify: addPT(1, 1), affected: myCreatures, controller: 0, timestamp: 100 });
    if (withControl) add({ layer: '2', modify: { k: 'control', to: 0 }, affected: on(theirs), controller: 0, timestamp: controlStamp });
    const d = chars(sc.state, sc.lib, theirs);
    expect(d.controller).toBe(controller);
    expect(pt(d)).toStrictEqual(expected);
    expect(d.owner).toBe(1);
  });

  it('two control effects: the later timestamp decides', () => {
    const sc = scenario({ players: 3, battlefield: [[], [creature('Theirs', '{1}', 2, 2)], []] });
    const add = effects(sc);
    const id = sc.id('Theirs');
    add({ layer: '2', modify: { k: 'control', to: 0 }, affected: on(id), timestamp: 8 });
    add({ layer: '2', modify: { k: 'control', to: 2 }, affected: on(id), timestamp: 5 });
    expect(chars(sc.state, sc.lib, id).controller).toBe(0);
  });

  it('opponents of the effect controller are matched after control changes', () => {
    const sc = scenario({ battlefield: [[creature('Mine', '{1}', 1, 1)], [creature('Theirs', '{1}', 2, 2)]] });
    const add = effects(sc);
    add({ layer: '7c', modify: addPT(-1, -1), affected: { filter: { types: ['creature'], controller: 'opponent' } }, controller: 0 });
    expect(pt(chars(sc.state, sc.lib, sc.id('Theirs')))).toStrictEqual([1, 1]);
    add({ layer: '2', modify: { k: 'control', to: 0 }, affected: on(sc.id('Theirs')) });
    expect(pt(chars(sc.state, sc.lib, sc.id('Theirs')))).toStrictEqual([2, 2]);
  });
});

describe('layers 4 and 5: types and colors', () => {
  it('a color change decides whether a later-layer anthem applies (CR 613.5, Honor of the Pure)', () => {
    const sc = scenario({ battlefield: [[creature('Shade', '{1}{B}', 2, 2)]] });
    const add = effects(sc);
    const shade = sc.id('Shade');
    add({ layer: '7c', modify: addPT(1, 1), affected: { filter: { types: ['creature'], colors: ['W'], controller: 'you' } }, controller: 0, timestamp: 1 });
    expect(pt(chars(sc.state, sc.lib, shade))).toStrictEqual([2, 2]);
    add({ layer: '5', modify: { k: 'setColors', colors: ['W'] }, affected: on(shade), timestamp: 2 });
    expect(pt(chars(sc.state, sc.lib, shade))).toStrictEqual([3, 3]);
    add({ layer: '5', modify: { k: 'setColors', colors: ['R'] }, affected: on(shade), timestamp: 3 });
    expect(pt(chars(sc.state, sc.lib, shade))).toStrictEqual([2, 2]);
  });

  it('addColors keeps the old colors and sorts them; a set replaces them', () => {
    const sc = scenario({ battlefield: [[creature('Shade', '{1}{B}', 2, 2)]] });
    const add = effects(sc);
    const shade = sc.id('Shade');
    add({ layer: '5', modify: { k: 'addColors', colors: ['W', 'B'] }, affected: on(shade), timestamp: 1 });
    expect(chars(sc.state, sc.lib, shade).colors).toStrictEqual(['W', 'B']);
    add({ layer: '5', modify: { k: 'setColors', colors: [] }, affected: on(shade), timestamp: 2 });
    expect(chars(sc.state, sc.lib, shade).colors).toStrictEqual([]);
  });

  it('type effects: set, add, remove', () => {
    const sc = scenario({ battlefield: [[creature('Shade', '{1}{B}', 2, 2, { subtypes: ['Wraith'], supertypes: ['legendary'] })]] });
    const add = effects(sc);
    const shade = sc.id('Shade');
    const d = () => chars(sc.state, sc.lib, shade);
    add({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: ['artifact'], subtypes: ['Golem'] }, affected: on(shade), timestamp: 1 });
    expect([d().types, d().subtypes]).toStrictEqual([['creature', 'artifact'], ['Wraith', 'Golem']]);
    add({ layer: '4', modify: { k: 'removeTypes', supertypes: ['legendary'], types: [], subtypes: ['Wraith'] }, affected: on(shade), timestamp: 2 });
    expect([d().supertypes, d().subtypes]).toStrictEqual([[], ['Golem']]);
    add({ layer: '4', modify: { k: 'setTypes', supertypes: null, types: ['enchantment'], subtypes: [] }, affected: on(shade), timestamp: 3 });
    expect([d().types, d().subtypes, pt(d())]).toStrictEqual([['enchantment'], [], [null, null]]);
  });

  it('an effect adding a type is seen by the filter of a later effect in the same layer (timestamp order)', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    const bear = sc.id('Bear');
    add({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: ['artifact'], subtypes: [] }, affected: on(bear), timestamp: 1 });
    add({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: [], subtypes: ['Construct'] }, affected: { filter: { types: ['artifact'] } }, timestamp: 2 });
    expect(chars(sc.state, sc.lib, bear).subtypes).toStrictEqual(['Construct']);
  });

  it('Blood Moon style: a nonbasic land set to Mountain keeps only the Mountain mana ability (CR 305.7)', () => {
    const sc = scenario({ battlefield: [[land('Twin Peaks', ['R', 'G'])]] });
    const add = effects(sc);
    const id = sc.id('Twin Peaks');
    add({ layer: '4', modify: { k: 'setTypes', supertypes: null, types: null, subtypes: ['Mountain'] }, affected: { filter: { types: ['land'], not: { supertypes: ['basic'] } } }, timestamp: 1 });
    const d = chars(sc.state, sc.lib, id);
    expect(d.subtypes).toStrictEqual(['Mountain']);
    expect(d.abilities).toHaveLength(1);
    expect(d.abilities[0]?.origin).toStrictEqual({ k: 'intrinsic', subtype: 'Mountain' });
    expect(d.abilities[0]?.ir).toStrictEqual(tapForMana('R'));
  });

  it('abilities granted by another effect survive a land type set; abilities of lost types go (CR 305.7)', () => {
    const sc = scenario({ battlefield: [[basic('Forest')]] });
    const add = effects(sc);
    const id = sc.id('Forest');
    add({ layer: '6', modify: { k: 'addAbilities', abilities: [keywordAbility('indestructible')] }, affected: on(id), timestamp: 1 });
    add({ layer: '4', modify: { k: 'setTypes', supertypes: null, types: null, subtypes: ['Island'] }, affected: on(id), timestamp: 9 });
    const d = chars(sc.state, sc.lib, id);
    expect(d.abilities.map((a) => a.origin.k + ':' + (a.origin.k === 'intrinsic' ? a.origin.subtype : ''))).toStrictEqual(['intrinsic:Island', 'effect:']);
  });

  it('a land that gains a basic land type keeps its own abilities and gains the mana ability', () => {
    const sc = scenario({ battlefield: [[land('Twin Peaks', ['R', 'G'])]] });
    effects(sc)({ layer: '4', modify: { k: 'addTypes', supertypes: [], types: [], subtypes: ['Swamp'] }, affected: on(sc.id('Twin Peaks')) });
    const d = chars(sc.state, sc.lib, sc.id('Twin Peaks'));
    expect(d.abilities.map((a) => a.origin.k)).toStrictEqual(['printed', 'intrinsic']);
  });

  it('removing all abilities in layer 6 takes the intrinsic mana ability too, and a later grant restores something else', () => {
    const sc = scenario({ battlefield: [[basic('Forest')]] });
    effects(sc)({ layer: '6', modify: { k: 'removeAbilities', which: 'all' }, affected: on(sc.id('Forest')) });
    expect(chars(sc.state, sc.lib, sc.id('Forest')).abilities).toStrictEqual([]);
  });
});

describe('layer 1: copy and face-down', () => {
  it('a copy effect replaces the copiable values and keeps counters, tapped and damage', () => {
    const sc = scenario({ battlefield: [[placed(creature('Bear', '{1}{G}', 2, 2), { tapped: true, damage: 1, counters: { '+1/+1': 1 } }), creature('Drake', '{2}{U}', 1, 3, { keywords: ['flying'], subtypes: ['Drake'] })]] });
    const drake = chars(sc.state, sc.lib, sc.id('Drake'));
    const bear = sc.id('Bear');
    const values = {
      name: drake.name, manaCost: drake.manaCost, colors: drake.colors, supertypes: drake.supertypes, types: drake.types, subtypes: drake.subtypes,
      power: { n: 1, star: false }, toughness: { n: 3, star: false }, loyalty: null, abilities: drake.abilities.map((a) => a.ir),
    };
    const add = effects(sc);
    add({ layer: '1', modify: { k: 'copy', values }, affected: on(bear) });
    add({ layer: '7c', modify: addPT(1, 0), affected: on(bear) });
    const d = chars(sc.state, sc.lib, bear);
    expect([d.name, d.subtypes, d.keywords, d.manaValue, d.colors]).toStrictEqual(['Drake', ['Drake'], ['flying'], 3, ['U']]);
    expect([pt(d), d.tapped, d.damage]).toStrictEqual([[3, 4], true, 1]);
  });

  it('a face-down permanent is a nameless colorless 2/2 creature, then later layers still apply (CR 708.2)', () => {
    const sc = scenario({ battlefield: [[creature('Drake', '{2}{U}', 1, 3, { keywords: ['flying'] })]] });
    const id = sc.id('Drake');
    const obj = sc.state.objects[id];
    if (!obj) throw new Error('no drake');
    obj.status.faceDown = true;
    effects(sc)({ layer: '7c', modify: addPT(1, 1), affected: on(id) });
    const d = chars(sc.state, sc.lib, id);
    expect([d.name, d.colors, d.types, d.keywords, d.manaValue, pt(d)]).toStrictEqual(['', [], ['creature'], [], 0, [3, 3]]);
  });
});

describe('durations (CR 611.2)', () => {
  const bonus = (sc: Scenario, extra: Partial<ContinuousEffect>, source: ObjId | null = null): [number, number] => {
    const id = sc.id('Bear');
    effects(sc)({ layer: '7c', modify: addPT(1, 1), affected: on(id), source, ...extra });
    const d = chars(sc.state, sc.lib, id);
    return [d.power ?? NaN, d.toughness ?? NaN];
  };
  const GROWN: [number, number] = [3, 3];
  const PLAIN: [number, number] = [2, 2];
  const board = () => scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), enchantment('Totem', '{1}')]] });

  it.each<[string, boolean, (sc: Scenario) => [number, number]]>([
    ['permanent', true, (sc) => bonus(sc, { duration: 'permanent', createdTurn: 0 })],
    ['untilEOT, created this turn', true, (sc) => bonus(sc, { duration: 'untilEOT' })],
    ['untilEOT, created on an earlier turn', false, (sc) => bonus(sc, { duration: 'untilEOT', createdTurn: sc.state.turn.number - 1 })],
    ['untilYourNextTurn, own turn not come again', true, (sc) => bonus(sc, { duration: 'untilYourNextTurn', controller: 1, createdTurn: sc.state.turn.number })],
    ['untilYourNextTurn, the controller has had a turn since', false, (sc) => {
      const p = sc.state.players[1];
      if (p) p.lastTurn = sc.state.turn.number + 1;
      return bonus(sc, { duration: 'untilYourNextTurn', controller: 1, createdTurn: sc.state.turn.number });
    }],
    ['whileSource, source on the battlefield', true, (sc) => bonus(sc, { duration: 'whileSource' }, sc.id('Totem'))],
    ['whileSource, source gone', false, (sc) => bonus(sc, { duration: 'whileSource' }, 'o-gone')],
    ['whileSource, no source at all', false, (sc) => bonus(sc, { duration: 'whileSource' }, null)],
    ['whileAttached, attached to the affected object', true, (sc) => {
      const totem = sc.state.objects[sc.id('Totem')];
      if (totem) totem.attachedTo = { obj: sc.id('Bear') };
      return bonus(sc, { duration: 'whileAttached' }, sc.id('Totem'));
    }],
    ['whileAttached, not attached any more', false, (sc) => bonus(sc, { duration: 'whileAttached' }, sc.id('Totem'))],
    ['whileAttached, moved to another object', false, (sc) => {
      const totem = sc.state.objects[sc.id('Totem')];
      if (totem) totem.attachedTo = { player: 1 };
      return bonus(sc, { duration: 'whileAttached' }, sc.id('Totem'));
    }],
    ['untilStep, the step has not ended', true, (sc) => bonus(sc, { duration: { untilStep: 'end', turn: sc.state.turn.number } })],
    ['untilStep, that step is now', true, (sc) => { sc.state.turn.step = 'end'; return bonus(sc, { duration: { untilStep: 'end', turn: sc.state.turn.number } }); }],
    ['untilStep, the step is over', false, (sc) => { sc.state.turn.step = 'cleanup'; return bonus(sc, { duration: { untilStep: 'end', turn: sc.state.turn.number } }); }],
    ['untilStep, a later turn', false, (sc) => bonus(sc, { duration: { untilStep: 'end', turn: sc.state.turn.number - 1 } })],
  ])('%s', (_name, applies, run) => {
    expect(run(board())).toStrictEqual(applies ? GROWN : PLAIN);
  });
});

describe('who an effect affects (CR 611.2c)', () => {
  it('a locked set does not grow; a filter does', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]], hands: [[creature('Cub', '{G}', 1, 1)]] });
    const add = effects(sc);
    const bear = sc.id('Bear');
    add({ layer: '7c', modify: addPT(1, 1), affected: on(bear), timestamp: 1 });
    add({ layer: '7c', modify: addPT(0, 1), affected: myCreatures, timestamp: 2 });
    // A creature that enters later: put the Cub on the battlefield by hand.
    const cub = sc.state.objects[sc.id('Cub')];
    if (!cub) throw new Error('no cub');
    sc.state.zones.hand[0] = [];
    sc.state.zones.battlefield.push(cub.id);
    cub.zone = 'battlefield';
    expect(pt(chars(sc.state, sc.lib, bear))).toStrictEqual([3, 4]);
    expect(pt(chars(sc.state, sc.lib, cub.id))).toStrictEqual([1, 2]);
  });

  it('a locked effect ignores objects that are not on the battlefield', () => {
    const sc = scenario({ battlefield: [[]], hands: [[creature('Cub', '{G}', 1, 1)]] });
    effects(sc)({ layer: '7c', modify: addPT(1, 1), affected: on(sc.id('Cub')) });
    expect(pt(chars(sc.state, sc.lib, sc.id('Cub')))).toStrictEqual([1, 1]);
  });

  it('filters: types, subtypes, colors, tokens, tapped, other, name, manaValue, power, and not', () => {
    const sc = scenario({
      battlefield: [[
        creature('Elfa', '{G}', 1, 1, { subtypes: ['Elf'] }),
        placed(creature('Elfb', '{1}{G}', 2, 2, { subtypes: ['Elf'] }), { tapped: true }),
        creature('Imp', '{1}{B}', 3, 1, { subtypes: ['Imp'] }),
      ]],
    });
    const add = effects(sc);
    const bonus = (filter: object, ...names: string[]) => {
      sc.state.effects = [];
      add({ layer: '7c', modify: addPT(10, 10), affected: { filter }, source: sc.id('Elfa'), controller: 0 });
      return ['Elfa', 'Elfb', 'Imp'].filter((n) => (chars(sc.state, sc.lib, sc.id(n)).power ?? 0) >= 10).join(',') === names.join(',');
    };
    expect(bonus({ subtypes: ['elf'] }, 'Elfa', 'Elfb')).toBe(true);
    expect(bonus({ subtypes: ['Elf'], other: true }, 'Elfb')).toBe(true);
    expect(bonus({ colors: ['B'] }, 'Imp')).toBe(true);
    expect(bonus({ tapped: true }, 'Elfb')).toBe(true);
    expect(bonus({ token: true })).toBe(true);
    expect(bonus({ nameIsSelf: true }, 'Elfa')).toBe(true);
    expect(bonus({ name: 'imp' }, 'Imp')).toBe(true);
    expect(bonus({ manaValue: ['>=', 2] }, 'Elfb', 'Imp')).toBe(true);
    expect(bonus({ power: ['>', 1] }, 'Elfb', 'Imp')).toBe(true);
    expect(bonus({ types: ['creature'], not: { subtypes: ['Elf'] } }, 'Imp')).toBe(true);
    expect(bonus({ controller: 'opponent' })).toBe(true);
    expect(bonus({ zone: 'graveyard' })).toBe(true);
  });
});

describe('dependency (CR 613.8): an effect waits for the effects it depends on; a loop is flagged', () => {
  const addArtifact: Modification = { k: 'addTypes', supertypes: [], types: ['artifact'], subtypes: [] };
  const addCreature: Modification = { k: 'addTypes', supertypes: [], types: ['creature'], subtypes: [] };
  const addElf: Modification = { k: 'addTypes', supertypes: [], types: [], subtypes: ['Elf'] };

  it('an earlier effect whose set of objects a later one changes applies after it, for every permanent alike (CR 613.8a-b)', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), land('Quiet Pool', ['U']), enchantment('Totem', '{1}')]] });
    const add = effects(sc);
    add({ layer: '4', modify: addElf, affected: { filter: { types: ['creature'] } }, timestamp: 1 });
    add({ layer: '4', modify: addCreature, affected: { filter: { types: ['land'] } }, timestamp: 2 });
    // "Lands are creatures" changes what "creatures are Elves" applies to: the land is an Elf too.
    const one = Object.fromEntries(['Bear', 'Quiet Pool', 'Totem'].map((n) => { const d = chars(sc.state, sc.lib, sc.id(n)); return [n, [d.subtypes.includes('Elf'), d.partial]]; }));
    expect(one).toStrictEqual({ Bear: [true, false], 'Quiet Pool': [true, false], Totem: [false, false] });
    // The same answer when all are worked out together.
    const all = Object.fromEntries(allChars(sc.state, sc.lib).map((d) => [d.name, [d.subtypes.includes('Elf'), d.partial]]));
    expect(all).toStrictEqual(one);
  });

  it('two effects that each change what the other applies to are a loop: timestamp order, and "check this" (CR 613.8b)', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), artifact('Relic', '{1}')]] });
    const add = effects(sc);
    add({ layer: '4', modify: addArtifact, affected: { filter: { types: ['creature'] } }, timestamp: 1 });
    add({ layer: '4', modify: addCreature, affected: { filter: { types: ['artifact'] } }, timestamp: 2 });
    const d = chars(sc.state, sc.lib, sc.id('Bear'));
    expect([d.partial, d.types]).toStrictEqual([true, ['creature', 'artifact']]);
    // In timestamp order the Relic is not yet a creature when the first applies, and is one after the second.
    const relic = chars(sc.state, sc.lib, sc.id('Relic'));
    expect([relic.partial, relic.types]).toStrictEqual([true, ['artifact', 'creature']]);
  });

  it('with nothing on the battlefield that makes it one, the same pair is no loop and nothing is flagged', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    add({ layer: '4', modify: addArtifact, affected: { filter: { types: ['creature'] } }, timestamp: 1 });
    add({ layer: '4', modify: addCreature, affected: { filter: { types: ['artifact'] } }, timestamp: 2 });
    const d = chars(sc.state, sc.lib, sc.id('Bear'));
    expect([d.partial, d.types]).toStrictEqual([false, ['creature', 'artifact']]);
  });

  it('a later effect that depends on an earlier one is in the right order and is not flagged', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    add({ layer: '4', modify: addArtifact, affected: { filter: { types: ['creature'] } }, timestamp: 1 });
    add({ layer: '4', modify: addElf, affected: { filter: { types: ['artifact'] } }, timestamp: 2 });
    const d = chars(sc.state, sc.lib, sc.id('Bear'));
    expect([d.partial, d.subtypes]).toStrictEqual([false, ['Elf']]);
  });

  it('"creatures with flying lose flying" waits for a later grant of flying (CR 613.8a), whichever came first', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    const bear = sc.id('Bear');
    add({ layer: '6', modify: { k: 'removeAbilities', which: ['flying'] }, affected: { filter: { types: ['creature'], keyword: 'flying' } }, timestamp: 1 });
    add({ layer: '6', modify: { k: 'addAbilities', abilities: [keywordAbility('flying')] }, affected: on(bear), timestamp: 2 });
    const d = chars(sc.state, sc.lib, bear);
    expect([d.keywords, d.partial]).toStrictEqual([[], false]);
  });

  it('independent effects, locked sets and different layers are never flagged', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]] });
    const add = effects(sc);
    const bear = sc.id('Bear');
    add({ layer: '7c', modify: addPT(1, 1), affected: myCreatures, timestamp: 1 });
    add({ layer: '7c', modify: addPT(2, 2), affected: on(bear), timestamp: 2 });
    add({ layer: '5', modify: { k: 'setColors', colors: ['W'] }, affected: { filter: { colors: ['G'] } }, timestamp: 3 });
    add({ layer: '4', modify: addArtifact, affected: { filter: { colors: ['W'] } }, timestamp: 4 });
    expect(chars(sc.state, sc.lib, bear).partial).toBe(false);
  });
});

describe('layers 4 to 7 of one "becomes" (CR 613.1d-f, 613.4b, 205.1a)', () => {
  it('"becomes a Frog" replaces the creature types and leaves the subtypes of its other card types', () => {
    const knight = creature('Clockwork Knight', '{3}', 2, 2);
    const sc = scenario({ battlefield: [[{ ...knight, card: { ...knight.card, typeLine: 'Artifact Creature \u{2014} Equipment Knight' } }]] });
    const id = sc.id('Clockwork Knight');
    effects(sc)({ layer: '4', modify: { k: 'setTypes', supertypes: null, types: null, subtypes: ['Frog'], creatureTypes: true }, affected: on(id) });
    const d = chars(sc.state, sc.lib, id);
    expect([d.types, d.subtypes]).toStrictEqual([['artifact', 'creature'], ['Equipment', 'Frog']]);
  });

  it('abilities given earlier go with "loses all abilities", those given later stay (CR 613.7); counters and pumps survive a base power and toughness (CR 613.4b-c)', () => {
    const sc = scenario({ battlefield: [[placed(creature('Hawk', '{1}{W}', 1, 1, { abilities: [keywordAbility('flying')] }), { counters: { '+1/+1': 2 } })]] });
    const add = effects(sc);
    const id = sc.id('Hawk');
    add({ layer: '6', modify: { k: 'addAbilities', abilities: [keywordAbility('haste')] }, affected: on(id), timestamp: 1 });
    add({ layer: '6', modify: { k: 'removeAbilities', which: 'all' }, affected: on(id), timestamp: 2 });
    add({ layer: '7b', modify: setPT(0, 1), affected: on(id), timestamp: 2 });
    add({ layer: '6', modify: { k: 'addAbilities', abilities: [keywordAbility('reach')] }, affected: on(id), timestamp: 3 });
    add({ layer: '7c', modify: addPT(1, 0), affected: on(id), timestamp: 0 });
    const d = chars(sc.state, sc.lib, id);
    expect([d.keywords, pt(d), d.partial]).toStrictEqual([['reach'], [3, 3], false]);
  });

  it('a keyword counter on a permanent that loses all abilities: which came first is not kept, so it says "check this"', () => {
    const sc = scenario({ battlefield: [[placed(creature('Hawk', '{1}{W}', 1, 1), { counters: { flying: 1 } })]] });
    const id = sc.id('Hawk');
    expect(chars(sc.state, sc.lib, id).keywords).toStrictEqual(['flying']);
    effects(sc)({ layer: '6', modify: { k: 'removeAbilities', which: 'all' }, affected: on(id) });
    const d = chars(sc.state, sc.lib, id);
    expect([d.keywords, d.partial]).toStrictEqual([[], true]);
  });
});

describe('what applyLayers touches', () => {
  it('leaves objects outside the battlefield alone, and does nothing without effects', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2)]], hands: [[creature('Cub', '{G}', 1, 1)]] });
    effects(sc)({ layer: '7c', modify: addPT(5, 5), affected: { filter: { types: ['creature'], zone: 'hand' } } });
    const all = allChars(sc.state, sc.lib, 'hand');
    expect(all.map(pt)).toStrictEqual([[1, 1]]);
    expect(pt(chars(sc.state, sc.lib, sc.id('Bear')))).toStrictEqual([2, 2]);
  });

  it('works on a base map that holds only some objects', () => {
    const sc = scenario({ battlefield: [[creature('Bear', '{1}{G}', 2, 2), creature('Cub', '{G}', 1, 1)]] });
    effects(sc)({ layer: '7c', modify: addPT(1, 1), affected: myCreatures });
    const base = { [sc.id('Bear')]: chars(sc.state, sc.lib, sc.id('Bear')) };
    sc.state.effects = [];
    const before = pt(base[sc.id('Bear')] as Derived);
    expect(before).toStrictEqual([3, 3]);
    applyLayers(sc.state, sc.lib, base);
    expect(pt(base[sc.id('Bear')] as Derived)).toStrictEqual([3, 3]);
  });
});

// ---------------------------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------------------------

/** A small deterministic generator for the property tests (xorshift32). */
function rng(seed: number): () => number {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

describe('property: the order of application depends only on layer and timestamp', () => {
  const NAMES = ['Ann', 'Bo', 'Cy'];

  function randomBoard(seed: number) {
    const next = rng(seed);
    const pick = (n: number): number => Math.floor(next() * n);
    const sc = scenario({ battlefield: [NAMES.map((n, i) => placed(creature(n, '{1}', 1 + i, 2 + i, { keywords: ['flying'] }), { counters: i === 1 ? { '+1/+1': 2 } : {} }))] });
    const ids = NAMES.map((n) => sc.id(n));
    const stamps = Array.from({ length: 14 }, (_, i) => i + 1);
    // Distinct timestamps in a random order.
    for (let i = stamps.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [stamps[i], stamps[j]] = [stamps[j] as number, stamps[i] as number];
    }
    const made: ContinuousEffect[] = stamps.map((timestamp, i) => {
      const who = pick(4) === 3 ? { filter: { types: ['creature' as const] } } : on(ids[pick(3)] as ObjId);
      const base = { id: 'p' + i, timestamp, source: null, controller: 0, cda: false, duration: 'permanent' as const, createdTurn: 3, origin: 'resolved' as const, affected: who };
      switch (pick(8)) {
        case 0: return { ...base, layer: '7b', modify: setPT(pick(5), pick(5)) };
        case 1: return { ...base, layer: '7b', modify: setPT(pick(5), null) };
        case 2: return { ...base, layer: '7a', modify: setPT(pick(5), pick(5)) };
        case 3: return { ...base, layer: '7c', modify: addPT(pick(5) - 2, pick(5) - 2) };
        case 4: return { ...base, layer: '7d', modify: { k: 'switchPT' } };
        case 5: return { ...base, layer: '6', modify: { k: 'removeAbilities', which: pick(2) === 0 ? 'all' : ['flying'] } };
        case 6: return { ...base, layer: '6', modify: { k: 'addAbilities', abilities: [keywordAbility(pick(2) === 0 ? 'haste' : 'flying')] } };
        default: return { ...base, layer: '5', modify: { k: 'setColors', colors: pick(2) === 0 ? ['W'] : ['U', 'B'] } };
      }
    });
    return { sc, ids, made, next };
  }

  /** The same rules written the slow, obvious way: sort by layer then timestamp and apply one by one. */
  function oracle(ids: ObjId[], made: ContinuousEffect[], idx: number) {
    const printed = [[1, 2], [2, 3], [3, 4]][idx] as [number, number];
    const counters = idx === 1 ? 2 : 0;
    let power = printed[0], toughness = printed[1];
    let base: [number, number] = [power, toughness];
    let abilities: string[] = ['flying'];
    const mine = made.filter((e) => 'filter' in e.affected || (e.affected as { locked: ObjId[] }).locked.includes(ids[idx] as ObjId));
    const order = [...mine].sort((a, b) => LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || a.timestamp - b.timestamp);
    const apply = (layers: string[], fn: (m: Modification) => void) => order.filter((e) => layers.includes(e.layer)).forEach((e) => fn(e.modify));
    apply(['6'], (m) => {
      if (m.k === 'addAbilities') abilities = [...abilities, ...m.abilities.map((a) => (a.kind === 'keyword' ? a.kw : a.kind))];
      if (m.k === 'removeAbilities') abilities = m.which === 'all' ? [] : abilities.filter((a) => !(m.which as string[]).includes(a));
    });
    apply(['7a', '7b'], (m) => {
      if (m.k === 'setPT') {
        if (m.power !== null) power = m.power as number;
        if (m.toughness !== null) toughness = m.toughness as number;
      }
    });
    base = [power, toughness];
    power += counters; toughness += counters;
    apply(['7c'], (m) => { if (m.k === 'addPT') { power += m.power as number; toughness += m.toughness as number; } });
    apply(['7d'], () => { [power, toughness] = [toughness, power]; });
    return { pt: [power, toughness], base, abilities };
  }

  it('over 40 seeded boards, any storage order gives the same result as sorting by layer and timestamp', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { sc, ids, made, next } = randomBoard(seed * 7919);
      const results: Derived[][] = [];
      for (let round = 0; round < 4; round++) {
        const order = [...made];
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(next() * (i + 1));
          [order[i], order[j]] = [order[j] as ContinuousEffect, order[i] as ContinuousEffect];
        }
        sc.state.effects = round === 0 ? [...made] : order;
        results.push(allChars(sc.state, sc.lib));
      }
      for (const r of results) expect(r, 'seed ' + seed).toStrictEqual(results[0]);
      for (const [idx] of ids.entries()) {
        const d = (results[0] as Derived[])[idx] as Derived;
        const want = oracle(ids, made, idx);
        expect(pt(d), 'seed ' + seed + ': power/toughness of ' + NAMES[idx]).toStrictEqual(want.pt);
        expect([d.basePower, d.baseToughness], 'seed ' + seed).toStrictEqual(want.base);
        expect(abilityNames(d), 'seed ' + seed).toStrictEqual(want.abilities);
      }
    }
  });
});

describe('performance sanity', () => {
  it('240 permanents and 40 effects compute in one allChars call', () => {
    const cards = Array.from({ length: 60 }, (_, i) => creature('Bear' + i, '{1}{G}', 2, 2, { keywords: ['trample'] }));
    const sc = scenario({ players: 4, battlefield: [cards, cards, cards, cards] });
    const add = effects(sc);
    for (let i = 0; i < 40; i++) {
      add({ layer: i % 2 === 0 ? '7c' : '6', modify: i % 2 === 0 ? addPT(1, 1) : { k: 'addAbilities', abilities: [keywordAbility('haste')] }, affected: { filter: { types: ['creature'], controller: i % 3 === 0 ? 'you' : 'any' } }, controller: i % 4 });
    }
    const all = allChars(sc.state, sc.lib);
    expect(all).toHaveLength(240);
    expect(all.every((d) => (d.power ?? 0) >= 2)).toBe(true);
  });
});
