// The per-seat view (the hidden-information boundary): tables per zone and viewer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makePrompt } from './agenda.js';
import { hashState } from './clone.js';
import type { SeatView } from './contracts.js';
import { keywordAbility } from './ir.js';
import type { ObjId, Seat } from './state.js';
import { makeMoveRequest, makeStackData, task, zoneList } from './state.js';
import { engineHooks } from './testing/mocksA.js';
import { commander, creature, expectInvariants, land, placed, scenario } from './testing/scenario.js';
import type { Scenario } from './testing/scenario.js';
import { canSee, viewFor } from './view.js';
import { createStackAbility, moveObject } from './zones.js';

vi.mock('./characteristics.js', async () => (await import('./testing/mocksA.js')).characteristicsMock);
vi.mock('./combat.js', async () => (await import('./testing/mocksA.js')).combatMock);
vi.mock('./stack.js', async () => (await import('./testing/mocksA.js')).stackMockWith(await import('./zones.js')));
vi.mock('./engine.js', async () => (await import('./testing/mocksA.js')).engineMock);

afterEach(() => {
  engineHooks.legalActions = () => [];
});

const c = (name: string) => creature(name, '{1}', 1, 1, { keywords: ['haste'] });

/**
 * A three-player table with a card of every kind of visibility: named after where it is, so the
 * serialised view can be searched for names.
 */
function table(): Scenario {
  const sc = scenario({
    players: 3,
    hands: [[c('HandZero')], [c('HandOne')], [c('HandTwo')]],
    libraries: [[c('LibZero'), c('LibZeroDeep')], [c('LibOne')], [c('LibTwo')]],
    graveyards: [[c('GraveZero')], [], [c('GraveTwo')]],
    exile: [[c('ExileZero')], [], [c('ExileDownTwo')]],
    command: [[commander('BossZero', '{W}', 2, 2)], [], []],
    battlefield: [[c('FieldZero'), land('LandZero', ['G'])], [c('FieldDownOne')], [c('FieldTwo')]],
  });
  sc.find('FieldDownOne').status.faceDown = true;
  sc.find('ExileDownTwo').status.faceDown = true;
  expectInvariants(sc.state, sc.lib);
  return sc;
}

const text = (v: SeatView): string => JSON.stringify(v);

// [card, seats (0..2, null for a spectator) that may know it]
const WHO: [string, (Seat | null)[]][] = [
  ['HandZero', [0]],
  ['HandOne', [1]],
  ['HandTwo', [2]],
  ['LibZero', []],
  ['LibZeroDeep', []],
  ['LibOne', []],
  ['LibTwo', []],
  ['GraveTwo', [0, 1, 2, null]],
  ['LandZero', [0, 1, 2, null]],
  ['GraveZero', [0, 1, 2, null]],
  ['ExileZero', [0, 1, 2, null]],
  ['ExileDownTwo', [2]],
  ['BossZero', [0, 1, 2, null]],
  ['FieldZero', [0, 1, 2, null]],
  ['FieldDownOne', [1]],
  ['FieldTwo', [0, 1, 2, null]],
];
const VIEWERS: (Seat | null)[] = [0, 1, 2, null];

describe('viewFor: who sees which card', () => {
  const sc = table();
  const views = new Map(VIEWERS.map((v) => [v, viewFor(sc.state, sc.lib, v)]));
  const rows = WHO.flatMap(([name, who]) => VIEWERS.map((v) => [name, v, who.includes(v)] as const));
  it.each(rows)('%s to viewer %s: %s', (name, viewer, sees) => {
    const json = text(views.get(viewer)!);
    expect(json.includes('"' + name + '"')).toBe(sees);
    // A hidden object does not appear even by id.
    const id = sc.find(name).id;
    const inHiddenZone = ['hand', 'library'].includes(sc.find(name).zone);
    if (inHiddenZone && !sees) expect(json.includes(id)).toBe(false);
  });

  it('agrees with canSee, the rule zones.ts and fix.ts use, for every object and viewer', () => {
    for (const obj of Object.values(sc.state.objects)) {
      const name = sc.lib.defs[sc.state.cards[obj.card!]!.def]!.name;
      const who = WHO.find(([n]) => n === name)![1];
      for (const v of VIEWERS) expect([name, v, canSee(sc.state, obj, v)]).toStrictEqual([name, v, who.includes(v)]);
    }
  });
});

describe('viewFor: per zone', () => {
  it('shows each zone in zone order, hidden zones as counts', () => {
    const sc = table();
    const v = viewFor(sc.state, sc.lib, 0);
    expect(v.viewer).toBe(0);
    expect(v.hand.map((o) => o.def?.name)).toStrictEqual(['HandZero']);
    expect(v.players.map((p) => [p.handCount, p.libraryCount])).toStrictEqual([[1, 2], [1, 1], [1, 1]]);
    expect(v.battlefield.map((o) => o.def?.name ?? null)).toStrictEqual(['FieldZero', 'LandZero', null, 'FieldTwo']);
    expect(v.graveyards.map((g) => g.map((o) => o.def!.name))).toStrictEqual([['GraveZero'], [], ['GraveTwo']]);
    expect(v.exile.map((o) => o.def?.name ?? null)).toStrictEqual(['ExileZero', null]);
    expect(v.command.map((o) => o.def!.name)).toStrictEqual(['BossZero']);
    expect(v.revealed).toStrictEqual([]);
  });

  it('a face-down object it may not look at keeps its public facts but has no def, card or rules', () => {
    const sc = table();
    const down = sc.find('FieldDownOne');
    down.status.tapped = true;
    down.counters = { '+1/+1': 1 };
    const seen = viewFor(sc.state, sc.lib, 0).battlefield.find((o) => o.id === down.id)!;
    expect(seen).toStrictEqual({
      id: down.id, kind: 'card', zone: 'battlefield', owner: 1, controller: 1, def: null, card: null,
      tapped: true, faceDown: true, counters: { '+1/+1': 1 }, rules: null,
    });
    // Its controller may look at it (CR 708.5).
    expect(viewFor(sc.state, sc.lib, 1).battlefield.find((o) => o.id === down.id)!.def!.name).toBe('FieldDownOne');
  });

  it.each([null, -1, 3, 99, 0.5])('viewer %s is a spectator: no hand, no stops, no prompt, no actions', (seat) => {
    const sc = table();
    engineHooks.legalActions = () => [{ action: { t: 'pass' }, obj: null, label: 'Pass' }];
    const v = viewFor(sc.state, sc.lib, seat as Seat | null);
    expect(v.viewer).toBeNull();
    expect(v.hand).toStrictEqual([]);
    expect(v.players.every((p) => p.stops === null)).toBe(true);
    expect(v.myActions).toStrictEqual([]);
    expect(v.myPrompt).toBeNull();
    expect(text(v)).not.toMatch(/HandZero|HandOne|HandTwo|FieldDownOne|ExileDownTwo|LibZero/);
  });

  it('honours reveals: to one seat, to everyone, of a library card', () => {
    const sc = table();
    sc.find('HandOne').revealedTo = [0];
    sc.find('LibTwo').revealedTo = 'all';
    sc.find('LibZeroDeep').revealedTo = [0];
    sc.find('FieldDownOne').revealedTo = [2];
    const names = (seat: Seat | null) => viewFor(sc.state, sc.lib, seat).revealed.map((o) => o.def!.name).sort();
    expect(names(0)).toStrictEqual(['HandOne', 'LibTwo', 'LibZeroDeep']);
    expect(names(1)).toStrictEqual(['LibTwo']);
    expect(names(2)).toStrictEqual(['LibTwo']);
    expect(names(null)).toStrictEqual(['LibTwo']);
    expect(viewFor(sc.state, sc.lib, 2).battlefield.find((o) => o.faceDown)!.def!.name).toBe('FieldDownOne');
    expect(viewFor(sc.state, sc.lib, 0).battlefield.find((o) => o.faceDown)!.def).toBeNull();
  });

  it('gives the card key of commanders only, so other cards cannot be followed across hidden zones', () => {
    const sc = table();
    const v = viewFor(sc.state, sc.lib, 0);
    expect(v.command[0]!.card).toBe(sc.card('BossZero').key);
    expect([...v.battlefield, ...v.hand, ...v.graveyards.flat()].every((o) => o.card === null)).toBe(true);
  });

  it('shows mana pools to all and stops only to their owner', () => {
    const sc = scenario({ pools: ['GG', 'R'] });
    sc.state.players[0]!.pool[0]!.restriction = { k: 'spells' };
    const v = viewFor(sc.state, sc.lib, 1);
    expect(v.players[0]!.pool).toStrictEqual([{ type: 'G', snow: false, restricted: true }, { type: 'G', snow: false, restricted: false }]);
    expect(v.players[0]!.stops).toBeNull();
    expect(v.players[1]!.stops).toStrictEqual(sc.state.players[1]!.stops);
  });

  it('does not change the state', () => {
    const sc = table();
    const before = hashState(sc.state);
    for (const v of [...VIEWERS, -1]) viewFor(sc.state, sc.lib, v);
    expect(hashState(sc.state)).toBe(before);
  });
});

describe('viewFor: rules readings', () => {
  it('fills rules from characteristics, with usable abilities from legalActions', () => {
    const sc = scenario({ battlefield: [[placed(land('Grove', ['G']), {}), placed(creature('Ape', '{G}', 2, 3, { keywords: ['trample'] }), { sick: true, counters: { '+1/+1': 1 }, damage: 1 })]] });
    const grove = sc.id('Grove');
    engineHooks.legalActions = (_s, _l, seat) => (seat === 0 ? [{ action: { t: 'manaAbility', obj: grove, ability: 0, choice: null }, obj: grove, label: '{T}: Add {G}' }] : []);
    const v = viewFor(sc.state, sc.lib, 0);
    const g = v.battlefield.find((o) => o.id === grove)!;
    expect(g.rules!.abilities).toStrictEqual([{ i: 0, text: '{T}: Add {G}.', conf: 'understood', usable: true }]);
    const ape = v.battlefield.find((o) => o.def!.name === 'Ape')!.rules!;
    expect(ape).toMatchObject({ pt: [3, 4], basePt: [2, 3], damage: 1, sick: true, keywords: ['trample'], token: false, commander: false, types: ['creature'] });
    expect(v.myActions).toHaveLength(1);
    expect(viewFor(sc.state, sc.lib, 1).battlefield.find((o) => o.id === grove)!.rules!.abilities[0]!.usable).toBe(false);
    expect(v.readings['0/ape']).toStrictEqual({ name: 'Ape', conf: 'understood', lines: [{ text: 'trample', conf: 'understood', reads: null }] });
  });

  it('a creature with haste is not sick', () => {
    const sc = scenario({ battlefield: [[placed(creature('Hare', '{R}', 1, 1, { abilities: [keywordAbility('haste')] }), { sick: true })]] });
    expect(viewFor(sc.state, sc.lib, 0).battlefield[0]!.rules!.sick).toBe(false);
  });

  it('gives readings only for cards the viewer can see', () => {
    const sc = table();
    const keys = (seat: Seat | null) => Object.keys(viewFor(sc.state, sc.lib, seat).readings).sort();
    expect(keys(0)).toContain('0/handzero');
    expect(keys(1)).not.toContain('0/handzero');
    expect(keys(0)).not.toContain('1/fielddownone');
    expect(keys(1)).toContain('1/fielddownone');
    expect(keys(null).some((k) => /hand|lib|down/.test(k))).toBe(false);
  });

  it('shows combat as it is', () => {
    const sc = scenario({ battlefield: [[c('Runner')], [c('Wall')]] });
    sc.state.turn.combat = {
      attackers: [{ id: sc.id('Runner'), target: { player: 1 }, blockedBy: [sc.id('Wall')], blocked: true }],
      blockers: [{ id: sc.id('Wall'), blocking: [sc.id('Runner')] }], attackersDeclared: true, blockersDeclared: true, firstStrikeStep: false, dealtFirstStrike: [],
    };
    const v = viewFor(sc.state, sc.lib, null);
    expect(v.combat).toStrictEqual(sc.state.turn.combat);
    expect(v.battlefield.find((o) => o.id === sc.id('Runner'))!.rules!.attacking).toStrictEqual({ player: 1 });
    expect(v.battlefield.find((o) => o.id === sc.id('Wall'))!.rules!.blocking).toStrictEqual([sc.id('Runner')]);
  });
});

describe('viewFor: the stack', () => {
  function withStack(): { sc: Scenario; spell: ObjId; down: ObjId; ability: ObjId; hiddenTarget: ObjId } {
    const sc = scenario({ players: 3, hands: [[c('Bolt'), c('Morph')], [c('Secret')]], battlefield: [[c('Source')]] });
    const hiddenTarget = sc.id('Secret');
    const cast = (name: string, faceDown: boolean): ObjId => {
      const r = moveObject(sc.state, sc.lib, makeMoveRequest(sc.id(name), 'stack', 'cast', { faceDown }));
      const id = (r as { obj: ObjId }).obj;
      sc.state.objects[id]!.stack = makeStackData({ kind: 'spell', text: name + ' text', confidence: 'none', castFrom: 'hand', complete: true, targets: [[{ player: 1 }, { obj: hiddenTarget }]] });
      return id;
    };
    const spell = cast('Bolt', false);
    const down = cast('Morph', true);
    const source = sc.id('Source');
    const ability = createStackAbility(sc.state, sc.lib, { kind: 'activated', controller: 0, source, ability: null, abilityIndex: 0, text: 'Source does a thing.', confidence: 'partial', bindings: {} });
    expectInvariants(sc.state, sc.lib);
    return { sc, spell, down, ability, hiddenTarget };
  }

  it('lists the stack top first, with sources and progress', () => {
    const { sc, spell, down, ability } = withStack();
    const v = viewFor(sc.state, sc.lib, 1);
    expect(v.stack.map((s) => s.id)).toStrictEqual([ability, down, spell]);
    expect(v.stack[0]).toMatchObject({ kind: 'activated', controller: 0, source: { key: '0/source', name: 'Source' }, text: 'Source does a thing.', confidence: 'partial', inProgress: true });
    expect(v.stack[2]).toMatchObject({ kind: 'spell', source: { key: '0/bolt', name: 'Bolt' }, text: 'Bolt text', inProgress: false });
    expect(Object.keys(v.readings)).toContain('0/bolt');
    expect(Object.keys(v.readings)).not.toContain('0/morph');
  });

  it('hides a face-down spell from everyone but its controller (CR 708.4-708.5)', () => {
    const { sc, down } = withStack();
    for (const seat of [1, 2, null]) {
      const item = viewFor(sc.state, sc.lib, seat).stack.find((s) => s.id === down)!;
      expect(item.source).toBeNull();
      expect(item.text).toBe('');
    }
    expect(viewFor(sc.state, sc.lib, 0).stack.find((s) => s.id === down)!.source!.name).toBe('Morph');
  });

  it('drops targets the viewer cannot see, keeping players and the list shape', () => {
    const { sc, spell, hiddenTarget } = withStack();
    expect(viewFor(sc.state, sc.lib, 0).stack.find((s) => s.id === spell)!.targets).toStrictEqual([[{ player: 1 }]]);
    expect(viewFor(sc.state, sc.lib, 1).stack.find((s) => s.id === spell)!.targets).toStrictEqual([[{ player: 1 }, { obj: hiddenTarget }]]);
  });

  it('does not name the source of an ability whose source was face down', () => {
    const sc = scenario({ battlefield: [[c('Masked')]] });
    sc.find('Masked').status.faceDown = true;
    const ab = createStackAbility(sc.state, sc.lib, { kind: 'triggered', controller: 0, source: sc.id('Masked'), ability: null, abilityIndex: null, text: 'It triggers.', confidence: 'none', bindings: {} });
    expect(viewFor(sc.state, sc.lib, 1).stack.find((s) => s.id === ab)!.source).toBeNull();
  });
});

describe('viewFor: prompts and waiting', () => {
  function asking(sc: Scenario, seat: Seat, privately: boolean): void {
    const p = makePrompt(sc.state, { seat, title: 'choosing a card to discard', body: { k: 'chooseObjects', from: zoneList(sc.state, 'hand', seat), min: 1, max: 1, text: 'Discard a card.' }, default: { k: 'chooseObjects', objs: [zoneList(sc.state, 'hand', seat)[0]!] }, private: privately });
    sc.state.agenda.push(task({ k: 'endStep' }));
    sc.state.pending = { order: 'parallel', prompts: [p], answers: [null] };
  }

  it('gives the prompt in full to its seat only; others see its public title', () => {
    const sc = scenario({ players: 3, hands: [[], [c('Mine')], []] });
    asking(sc, 1, true);
    expectInvariants(sc.state, sc.lib);
    const mine = viewFor(sc.state, sc.lib, 1);
    expect(mine.myPrompt!.body).toMatchObject({ k: 'chooseObjects', from: [sc.id('Mine')] });
    for (const seat of [0, 2, null]) {
      const v = viewFor(sc.state, sc.lib, seat);
      expect(v.myPrompt).toBeNull();
      expect(v.waiting).toStrictEqual([{ seat: 1, what: 'choosing a card to discard' }]);
      expect(text(v)).not.toContain(sc.id('Mine'));
    }
  });

  it('says who has priority when nothing is asked', () => {
    const sc = scenario({ turn: { priority: 1 } });
    expect(viewFor(sc.state, sc.lib, 0)).toMatchObject({ waiting: [{ seat: 1, what: 'has priority' }], turn: { priority: 1, active: 0, step: 'main1' } });
  });

  it('carries v, stage and result', () => {
    const sc = scenario();
    sc.state.v = 12;
    sc.state.stage = 'over';
    sc.state.result = { winners: [1], draw: false };
    expect(viewFor(sc.state, sc.lib, 0)).toMatchObject({ v: 12, stage: 'over', result: { winners: [1], draw: false } });
  });
});

