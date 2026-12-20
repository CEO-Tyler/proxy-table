import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openPrompts, recordAnswer } from './agenda.js';
import type { Answer } from './prompts.js';
import { keywordAbility } from './ir.js';
import * as sba from './sba.js';
import type { GameState, RulesSettings, TaskOf } from './state.js';
import { makeObject, stamp } from './state.js';
import { mockState, expectDefaultsValid } from './testing/mocksE.js';
import type { Scenario } from './testing/scenario.js';
import {
  artifact, commander, creature, enchantment, expectInvariants, land, placed, planeswalker, scenario, token,
} from './testing/scenario.js';

vi.mock('./zones.js', async () => (await import('./testing/mocksE.js')).zonesMock);
vi.mock('./characteristics.js', async () => (await import('./testing/mocksE.js')).characteristicsMock);
vi.mock('./combat.js', async () => (await import('./testing/mocksE.js')).combatMock);

beforeEach(() => { mockState.deferCommanders = false; });

const bear = creature('Grove Bear', '{1}{G}', 2, 2);
const wall = creature('Stone Wall', '{2}{W}', 0, 5, { keywords: ['indestructible'] });
const giant = creature('Hill Giant', '{3}{R}', 5, 5);
const rock = creature('Unbreaking Rock', '{2}', 2, 2, { keywords: ['indestructible'] });
const walker = planeswalker('Spark Mage', '{2}{U}', 3);
const sword = artifact('Plain Sword', '{2}', { subtypes: ['Equipment'] });
const charm = enchantment('Leaf Charm', '{G}', { subtypes: ['Aura'], keywords: [], abilities: [keywordAbility('enchant', { filter: { types: ['creature'] } })] });
const forest = land('Wood Grove', ['G']);
const captain = commander('Captain Vale', '{W}{U}', 3, 3);
const mate = commander('Mate Corin', '{R}', 2, 2);
const sprout = token('Sprout', 1, 1);

function check(sc: Scenario): void {
  expectInvariants(sc.state, sc.lib);
}

/** Runs the sbaChoice task on top of the agenda. */
function runChoice(sc: Scenario): void {
  const t = sc.state.agenda.pop();
  if (!t || t.k !== 'sbaChoice') throw new Error('expected an sbaChoice task, found ' + t?.k);
  sba.runTask(sc.state, sc.lib, t as TaskOf<'sbaChoice'>);
  check(sc);
}

function answer(sc: Scenario, seat: number, a: Answer): void {
  const p = openPrompts(sc.state, seat)[0];
  if (!p) throw new Error('no open prompt for seat ' + seat);
  expect(sba.checkAnswer(sc.state, sc.lib, p, a)).toBeNull();
  expect(recordAnswer(sc.state, seat, p.id, a)).toBeNull();
}

/** One pass, the invariants, and the names left on the battlefield. */
function pass(sc: Scenario): boolean {
  const did = sba.performSBAs(sc.state, sc.lib);
  check(sc);
  return did;
}

const onField = (sc: Scenario, name: string): boolean => sc.all(name, { zone: 'battlefield' }).length > 0;
const inGrave = (sc: Scenario, name: string): boolean => sc.all(name, { zone: 'graveyard' }).length > 0;

describe('one state-based action at a time (CR 704.5, 704.6)', () => {
  it.each<[string, () => Scenario, (sc: Scenario) => void, boolean?]>([
    ['704.5a a player at 0 life loses', () => scenario({ players: 3, life: [0, 40, 40] }), (sc) => {
      expect(sc.state.players[0]).toMatchObject({ status: 'lost', lossReason: 'life' });
    }],
    ['704.5a a player below 0 life loses', () => scenario({ players: 3, life: [40, -3, 40] }), (sc) => {
      expect(sc.state.players[1]).toMatchObject({ status: 'lost', lossReason: 'life' });
    }],
    ['704.5b a player who drew from an empty library loses, and the flag is cleared', () => {
      const sc = scenario({ players: 3 });
      sc.state.players[2]!.drewFromEmpty = true;
      return sc;
    }, (sc) => {
      expect(sc.state.players[2]).toMatchObject({ status: 'lost', lossReason: 'drewFromEmpty', drewFromEmpty: false });
    }],
    ['704.5c ten poison counters', () => {
      const sc = scenario({ players: 3 });
      sc.state.players[1]!.poison = 10;
      return sc;
    }, (sc) => {
      expect(sc.state.players[1]).toMatchObject({ status: 'lost', lossReason: 'poison' });
    }],
    ['704.5d a token outside the battlefield ceases to exist', () => {
      const sc = scenario({ battlefield: [[sprout]] });
      const t = sc.find('Sprout');
      sc.state.zones.battlefield = sc.state.zones.battlefield.filter((id) => id !== t.id);
      sc.state.zones.exile.push(t.id);
      t.zone = 'exile';
      return sc;
    }, (sc) => {
      expect(sc.all('Sprout')).toHaveLength(0);
    }],
    ['704.5f a creature with toughness 0 goes to the graveyard', () => scenario({ battlefield: [[placed(bear, { counters: { '-1/-1': 2 } })]] }), (sc) => {
      expect(inGrave(sc, 'Grove Bear')).toBe(true);
    }],
    ['704.5f indestructible does not save a creature with toughness 0', () => scenario({ battlefield: [[placed(rock, { counters: { '-1/-1': 2 } })]] }), (sc) => {
      expect(inGrave(sc, 'Unbreaking Rock')).toBe(true);
    }],
    ['704.5f printed toughness 0', () => scenario({ battlefield: [[creature('Hollow Shade', '{B}', 1, 0)]] }), (sc) => {
      expect(inGrave(sc, 'Hollow Shade')).toBe(true);
    }],
    ['704.5g lethal damage destroys', () => scenario({ battlefield: [[placed(bear, { damage: 2 })]] }), (sc) => {
      expect(inGrave(sc, 'Grove Bear')).toBe(true);
    }],
    ['704.5g damage below toughness does nothing', () => scenario({ battlefield: [[placed(giant, { damage: 4 })]] }), (sc) => {
      expect(onField(sc, 'Hill Giant')).toBe(true);
    }, false],
    ['704.5g indestructible survives lethal damage', () => scenario({ battlefield: [[placed(rock, { damage: 7 })]] }), (sc) => {
      expect(onField(sc, 'Unbreaking Rock')).toBe(true);
    }, false],
    ['704.5h deathtouch damage destroys', () => {
      const sc = scenario({ battlefield: [[placed(giant, { damage: 1 })]] });
      sc.find('Hill Giant').deathtouched = true;
      return sc;
    }, (sc) => {
      expect(inGrave(sc, 'Hill Giant')).toBe(true);
    }],
    ['704.5h indestructible survives deathtouch, and the mark is cleared', () => {
      const sc = scenario({ battlefield: [[placed(rock, { damage: 1 })]] });
      sc.find('Unbreaking Rock').deathtouched = true;
      return sc;
    }, (sc) => {
      expect(sc.find('Unbreaking Rock', { zone: 'battlefield' }).deathtouched).toBe(false);
    }, false],
    ['704.5i a planeswalker with no loyalty goes to the graveyard', () => scenario({ battlefield: [[walker]] }), (sc) => {
      expect(inGrave(sc, 'Spark Mage')).toBe(true);
    }],
    ['704.5i a planeswalker with loyalty stays', () => scenario({ battlefield: [[placed(walker, { counters: { loyalty: 3 } })]] }), (sc) => {
      expect(onField(sc, 'Spark Mage')).toBe(true);
    }, false],
    ['704.5m an Aura attached to nothing goes to the graveyard', () => scenario({ battlefield: [[charm]] }), (sc) => {
      expect(inGrave(sc, 'Leaf Charm')).toBe(true);
    }],
    ['704.5m an Aura on what its enchant ability forbids goes to the graveyard', () => scenario({ battlefield: [[forest, placed(charm, { attachedTo: 'Wood Grove' })]] }), (sc) => {
      expect(inGrave(sc, 'Leaf Charm')).toBe(true);
    }],
    ['704.5m an Aura on a legal creature stays', () => scenario({ battlefield: [[bear, placed(charm, { attachedTo: 'Grove Bear' })]] }), (sc) => {
      expect(onField(sc, 'Leaf Charm')).toBe(true);
    }, false],
    ['704.5n an Equipment on a land becomes unattached and stays', () => scenario({ battlefield: [[forest, placed(sword, { attachedTo: 'Wood Grove' })]] }), (sc) => {
      expect(sc.find('Plain Sword', { zone: 'battlefield' }).attachedTo).toBeNull();
      expect(sc.state.events.some((e) => e.e.k === 'attach' && e.e.to === null)).toBe(true);
    }],
    ['704.5n an Equipment on a creature stays attached', () => scenario({ battlefield: [[bear, placed(sword, { attachedTo: 'Grove Bear' })]] }), (sc) => {
      expect(sc.find('Plain Sword').attachedTo).toStrictEqual({ obj: sc.id('Grove Bear') });
    }, false],
    ['704.5q +1/+1 and -1/-1 counters cancel', () => scenario({ battlefield: [[placed(giant, { counters: { '+1/+1': 2, '-1/-1': 3 } })]] }), (sc) => {
      expect(sc.find('Hill Giant').counters).toStrictEqual({ '-1/-1': 1 });
    }],
    ['704.6c 21 combat damage from one commander', () => {
      const sc = scenario({ players: 3, command: [[], [captain], []] });
      sc.state.players[0]!.commanderDamage[sc.card('Captain Vale').key] = 21;
      return sc;
    }, (sc) => {
      expect(sc.state.players[0]).toMatchObject({ status: 'lost', lossReason: 'commanderDamage' });
    }],
  ])('%s', (_label, make, expectAfter, acts = true) => {
    const sc = make();
    check(sc);
    expect(pass(sc)).toBe(acts);
    expectAfter(sc);
    // Stable afterwards: the next pass does nothing.
    expect(pass(sc)).toBe(false);
  });

  it.each<[string, () => Scenario]>([
    ['a healthy board', () => scenario({ battlefield: [[bear, giant], [wall]] })],
    ['20 damage from one commander and 20 from another', () => {
      const sc = scenario({ players: 3, command: [[], [captain, mate], []] });
      const p = sc.state.players[0]!;
      p.commanderDamage[sc.card('Captain Vale').key] = 20;
      p.commanderDamage[sc.card('Mate Corin').key] = 20;
      return sc;
    }],
    ['two legends with one name under different controllers', () => scenario({ battlefield: [[captain], [captain]] })],
  ])('does nothing for %s', (_label, make) => {
    const sc = make();
    expect(pass(sc)).toBe(false);
    expect(sc.state.players.every((p) => p.status === 'playing')).toBe(true);
  });

  it('704.6c counts each commander separately: 21 from one loses, 11 and 10 from two does not', () => {
    const sc = scenario({ players: 4, command: [[], [captain, mate], [], []] });
    const a = sc.card('Captain Vale').key;
    const b = sc.card('Mate Corin').key;
    sc.state.players[0]!.commanderDamage = { [a]: 11, [b]: 10 };
    sc.state.players[2]!.commanderDamage = { [a]: 21 };
    sc.state.players[3]!.commanderDamage = { [b]: 20 };
    expect(pass(sc)).toBe(true);
    expect(sc.state.players.map((p) => p.status)).toStrictEqual(['playing', 'playing', 'lost', 'playing']);
  });

  it('uses the settings for the commander damage limit', () => {
    const sc = scenario({ players: 3, command: [[], [captain], []], settings: { commanderDamageLoss: 10 } });
    sc.state.players[0]!.commanderDamage[sc.card('Captain Vale').key] = 10;
    expect(pass(sc)).toBe(true);
    expect(sc.state.players[0]!.status).toBe('lost');
  });
});

describe('several state-based actions in one pass (CR 704.3)', () => {
  it('does them all at once, then is stable', () => {
    const sc = scenario({
      players: 3,
      life: [40, 0, 40],
      battlefield: [[
        placed(bear, { damage: 2 }),
        placed(creature('Thin Imp', '{B}', 1, 1), { counters: { '-1/-1': 1 } }),
        placed(giant, { counters: { '+1/+1': 1, '-1/-1': 1 } }),
        walker,
        charm,
        placed(rock, { damage: 9 }),
      ], [], []],
    });
    const before = sc.state.eventSeq;
    expect(pass(sc)).toBe(true);
    for (const name of ['Grove Bear', 'Thin Imp', 'Spark Mage', 'Leaf Charm']) expect(inGrave(sc, name), name).toBe(true);
    expect(onField(sc, 'Unbreaking Rock')).toBe(true);
    expect(sc.find('Hill Giant').counters).toStrictEqual({});
    expect(sc.state.players[1]!.status).toBe('lost');
    // The four moves were one simultaneous batch: their zone events are back to back.
    const kinds = sc.state.events.filter((e) => e.seq >= before).map((e) => e.e.k);
    const zoneRun = kinds.join(',').match(/zone(,zone)*/)?.[0].split(',').length;
    expect(zoneRun).toBe(4);
    expect(pass(sc)).toBe(false);
  });

  it('makes everyone who loses at once lose together: a draw when nobody is left (CR 104.4a)', () => {
    const sc = scenario({ players: 2, life: [0, -1] });
    expect(pass(sc)).toBe(true);
    expect(sc.state.result).toStrictEqual({ winners: [], draw: true });
    expect(sc.state.stage).toBe('over');
    expect(pass(sc)).toBe(false);
  });

  it('a 0-toughness creature and lethal damage on another in the same pass', () => {
    const sc = scenario({ battlefield: [[placed(bear, { counters: { '-1/-1': 2 } })], [placed(giant, { damage: 5 })]] });
    expect(pass(sc)).toBe(true);
    expect(inGrave(sc, 'Grove Bear') && inGrave(sc, 'Hill Giant')).toBe(true);
  });
});

describe('switching an action off for a homemade card (704.5i)', () => {
  const zeroWalker = planeswalker('Blank Oracle', '{1}', 0);

  it('the settings switch keeps a planeswalker with no loyalty', () => {
    const sc = scenario({ battlefield: [[zeroWalker]], settings: { sbaOff: ['704.5i'] } as unknown as Partial<RulesSettings> });
    expect(pass(sc)).toBe(false);
    expect(onField(sc, 'Blank Oracle')).toBe(true);
  });

  it('the per-object marker keeps that one planeswalker only', () => {
    const sc = scenario({ battlefield: [[zeroWalker, walker]] });
    sc.find('Blank Oracle').chosen[sba.SBA_EXEMPT_MARK] = ['704.5i'];
    expect(pass(sc)).toBe(true);
    expect(onField(sc, 'Blank Oracle')).toBe(true);
    expect(inGrave(sc, 'Spark Mage')).toBe(true);
  });

  it('the marker for one rule does not switch off another', () => {
    const sc = scenario({ battlefield: [[placed(bear, { damage: 3 })]] });
    sc.find('Grove Bear').chosen[sba.SBA_EXEMPT_MARK] = ['704.5i'];
    expect(pass(sc)).toBe(true);
    expect(inGrave(sc, 'Grove Bear')).toBe(true);
  });
});

describe('the legend rule (CR 704.5j)', () => {
  const twin = (sc: Scenario): GameState => {
    // A second copy of the same card for the same player: two objects with one name.
    const first = sc.find('Captain Vale');
    const id = 'o' + 'twin00000001';
    const obj = makeObject({ id, kind: 'card', owner: 0, zone: 'battlefield', card: null, timestamp: stamp(sc.state) });
    const card = sc.card('Captain Vale');
    const key = card.key + 'b';
    sc.state.cards[key] = { ...card, key, obj: id, commander: false };
    obj.card = key;
    obj.controlSinceTurn = first.controlSinceTurn;
    sc.state.objects[id] = obj;
    sc.state.zones.battlefield.push(id);
    return sc.state;
  };

  it.each<[string, 'newest' | 'oldest']>([['the default keeps the newest', 'newest'], ['the player may keep the oldest', 'oldest']])('%s', (_label, which) => {
    const sc = scenario({ players: 3, battlefield: [[captain], [], []] });
    twin(sc);
    check(sc);
    const [oldest, newest] = sc.all('Captain Vale', { zone: 'battlefield' }).map((o) => o.id) as [string, string];
    expect(pass(sc)).toBe(true);
    // Queued, not yet asked; a second pass does not queue it again.
    expect(sc.state.agenda.map((t) => t.k)).toStrictEqual(['sbaChoice']);
    expect(pass(sc)).toBe(false);
    expect(sc.state.agenda).toHaveLength(1);
    runChoice(sc);
    const prompt = openPrompts(sc.state, 0)[0]!;
    expect(prompt.body).toStrictEqual({ k: 'legend', objs: [oldest, newest] });
    expect(prompt.default).toStrictEqual({ k: 'legend', keep: newest });
    expectDefaultsValid(sc.state, sc.lib, sba.checkAnswer);
    const keep = which === 'newest' ? newest : oldest;
    answer(sc, 0, { k: 'legend', keep });
    runChoice(sc);
    expect(sc.all('Captain Vale', { zone: 'battlefield' }).map((o) => o.id)).toStrictEqual([keep]);
    expect(sc.all('Captain Vale', { zone: 'graveyard' })).toHaveLength(1);
  });

  it('refuses to keep something not offered', () => {
    const sc = scenario({ battlefield: [[captain]] });
    twin(sc);
    pass(sc);
    runChoice(sc);
    const p = openPrompts(sc.state, 0)[0]!;
    expect(sba.checkAnswer(sc.state, sc.lib, p, { k: 'legend', keep: 'onothing' })).toMatch(/Choose one/);
  });

  it('asks nothing when one of the pair has already left before the task runs', () => {
    const sc = scenario({ battlefield: [[captain]] });
    twin(sc);
    pass(sc);
    const t = sc.state.agenda[0] as TaskOf<'sbaChoice'>;
    const gone = t.objs[0]!;
    sc.state.zones.battlefield = sc.state.zones.battlefield.filter((id) => id !== gone);
    const card = sc.state.objects[gone]!.card!;
    delete sc.state.objects[gone];
    sc.state.cards[card]!.obj = null;
    runChoice(sc);
    expect(sc.state.pending).toBeNull();
  });
});

describe('a commander in a graveyard or exile (CR 704.6d, 903.9a)', () => {
  it.each<[string, 'graveyard' | 'exile', boolean]>([
    ['graveyard, yes', 'graveyard', true],
    ['graveyard, no', 'graveyard', false],
    ['exile, yes', 'exile', true],
    ['exile, no', 'exile', false],
  ])('%s', (_label, zone, move) => {
    const sc = scenario({ players: 3, [zone === 'graveyard' ? 'graveyards' : 'exile']: [[], [captain], []] });
    expect(pass(sc)).toBe(true);
    expect(pass(sc)).toBe(false);
    runChoice(sc);
    const p = openPrompts(sc.state, 1)[0]!;
    expect(p.body).toMatchObject({ k: 'commanderToCommand', from: zone, to: 'command' });
    expect(p.default).toStrictEqual({ k: 'commanderToCommand', move: true });
    expectDefaultsValid(sc.state, sc.lib, sba.checkAnswer);
    answer(sc, 1, { k: 'commanderToCommand', move });
    runChoice(sc);
    expect(sc.find('Captain Vale').zone).toBe(move ? 'command' : zone);
    // Not asked again for the same object (it has not been put there since).
    expect(pass(sc)).toBe(false);
  });

  it('asks again after the commander comes back and is put there again', () => {
    const sc = scenario({ graveyards: [[captain]] });
    pass(sc);
    runChoice(sc);
    answer(sc, 0, { k: 'commanderToCommand', move: false });
    runChoice(sc);
    // A new object (CR 400.7) is a new question.
    const old = sc.find('Captain Vale');
    sc.state.zones.graveyard[0] = [];
    delete sc.state.objects[old.id];
    const id = 'onewgrave0001';
    sc.state.objects[id] = { ...old, id, chosen: {} };
    sc.state.zones.graveyard[0] = [id];
    sc.state.cards[old.card!]!.obj = id;
    check(sc);
    expect(pass(sc)).toBe(true);
  });

  it('asks the owners of several commanders in one sequential group, APNAP', () => {
    const sc = scenario({ players: 3, turn: { active: 1 }, graveyards: [[captain], [], [mate]] });
    pass(sc);
    runChoice(sc);
    expect(sc.state.pending?.prompts.map((p) => p.seat)).toStrictEqual([2, 0]);
    expect(sc.state.pending?.order).toBe('sequential');
    answer(sc, 2, { k: 'commanderToCommand', move: true });
    answer(sc, 0, { k: 'commanderToCommand', move: false });
    runChoice(sc);
    expect(sc.find('Mate Corin').zone).toBe('command');
    expect(sc.find('Captain Vale').zone).toBe('graveyard');
  });

  it('moves it in the same pass when the owner answers yes automatically', () => {
    const sc = scenario({ graveyards: [[captain]] });
    sc.state.players[0]!.stops.autoCommanderToCommand = true;
    expect(pass(sc)).toBe(true);
    expect(sc.find('Captain Vale').zone).toBe('command');
    expect(sc.state.agenda).toHaveLength(0);
  });

  it('a commander destroyed this pass is asked about in the next', () => {
    const sc = scenario({ battlefield: [[placed(captain, { damage: 3 })]] });
    expect(pass(sc)).toBe(true);
    expect(sc.find('Captain Vale').zone).toBe('graveyard');
    expect(sc.state.agenda).toHaveLength(0);
    expect(pass(sc)).toBe(true);
    expect(sc.state.agenda.map((t) => t.k)).toStrictEqual(['sbaChoice']);
  });
});
