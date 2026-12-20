// Stage 6: wordings and rules added for breadth. As in pipeline.test.ts, every case is an invented
// card written as text, compiled, played through engine.apply and checked in the game state; and
// what the compiler read is explained and read again (the round trip).
import { describe, expect, it } from 'vitest';
import { chars } from '../characteristics.js';
import { aimAt, both, fight, playTable, readings, say, written, type Chooser, type PlayTable } from '../testing/play.js';
import { basic, type CardSpec } from '../testing/scenario.js';
import { compileText } from './compile.js';
import { explainAbility } from './explain.js';
import { withoutSpans } from './testing.js';

/** A card whose every ability the compiler understood, and whose reading survives explain and compile again. */
const card = (name: string, type: string, cost: string, text: string, pt?: string, back?: CardSpec): CardSpec => {
  const c = written(name, type, cost, text, { ...(pt === undefined ? {} : { pt }), ...(back ? { back } : {}) });
  expect(readings(c), name + ': ' + text).toStrictEqual(readings(c).map(() => 'understood'));
  if (text !== '') expect(c.extra.length, name).toBeGreaterThan(0);
  const isSpell = /Instant|Sorcery/.test(type);
  for (const ir of c.extra) {
    const english = explainAbility(ir);
    expect(withoutSpans(compileText(english, { isSpell })), name + ' explained: ' + english).toStrictEqual(withoutSpans([ir]));
  }
  return c;
};
const again = (c: CardSpec, name: string): CardSpec => ({ ...c, card: { ...c.card, name } });
const bear = card('Test Bear', 'Creature — Bear', '{1}{G}', '', '2/2');
const cub = card('Test Cub', 'Creature — Bear', '{G}', '', '1/1');
const ogre = card('Test Ogre', 'Creature — Ogre', '{3}{R}', '', '4/4');
const drake = card('Test Drake', 'Creature — Drake', '{2}{U}', 'Flying', '2/2');
const relic = card('Test Relic', 'Artifact', '{1}', '');
const bolt = card('Test Bolt', 'Instant', '{R}', 'Test Bolt deals 3 damage to any target.');
const tokens = (t: PlayTable, name: string, seat?: number): number =>
  t.sc.state.zones.battlefield.filter((id) => t.names([id])[0] === name && (seat === undefined || chars(t.sc.state, t.sc.lib, id).controller === seat)).length;
const abilityOf = (t: PlayTable, name: string): number => chars(t.sc.state, t.sc.lib, t.sc.id(name)).abilities.findIndex((a) => a.ir.kind === 'activated');
const stats = (t: PlayTable, name: string): [number | null, number | null] => { const d = chars(t.sc.state, t.sc.lib, t.sc.id(name)); return [d.power, d.toughness]; };
const counters = (t: PlayTable, name: string, kind = '+1/+1'): number => t.sc.find(name).counters[kind] ?? 0;
const floating = (t: PlayTable, seat: number): number => t.sc.state.players[seat]?.pool.length ?? 0;
const modes = (...chosen: number[]): Chooser => (prompt) => (prompt.body.k === 'modes' ? { k: 'modes', modes: chosen } : undefined);

describe('a card that misspells or lengthens its own name is still itself (CR 201.5)', () => {
  it('a slip of one letter in a long name word', () => {
    const wyvern = card('Test Frostwyvern', 'Creature — Drake', '{2}{U}', 'When Test Frostwyvren enters, draw a card.', '2/2');
    const t = playTable({ hands: [[wyvern], []], libraries: [[bear], []] });
    t.cast(0, 'Test Frostwyvern');
    expect(t.names(t.hand(0))).toStrictEqual(['Test Bear']);
  });

  it('a title after the short name', () => {
    const zog = card('Zogmar', 'Legendary Creature — Ogre', '{2}{R}', 'When Zogmar, Hungry King enters, you gain 2 life.', '3/3');
    const t = playTable({ hands: [[zog], []] });
    t.cast(0, 'Zogmar');
    expect(t.life(0)).toBe(42);
  });

  it('another card\'s name is not this card', () => {
    const c = written('Test Squire', 'Creature — Human', '{W}', 'When Test Knight enters, draw a card.', { pt: '1/1' });
    expect(readings(c)).not.toStrictEqual(['understood']);
  });
});

describe('conditions inside an effect (CR 608.2c)', () => {
  it('"Then, if you control three or more creatures, ..."', () => {
    const rally = card('Test Rally', 'Sorcery', '{1}{W}', 'Put a +1/+1 counter on each creature you control. Then, if you control three or more creatures, draw a card.');
    const few = playTable({ hands: [[rally], []], battlefield: [[bear, cub], []], libraries: [[relic], []] });
    few.cast(0, 'Test Rally');
    expect([counters(few, 'Test Bear'), few.hand(0).length]).toStrictEqual([1, 0]);
    const many = playTable({ hands: [[rally], []], battlefield: [[bear, cub, ogre], []], libraries: [[relic], []] });
    many.cast(0, 'Test Rally');
    expect([counters(many, 'Test Ogre'), many.hand(0).length]).toStrictEqual([1, 1]);
  });

  it('"..., if you control an artifact" at the end of the sentence', () => {
    const tinker = card('Test Tinker', 'Creature — Gnome', '{1}{U}', 'When Test Tinker enters, draw a card if you control an artifact.', '1/1');
    const without = playTable({ hands: [[tinker], []], libraries: [[bear], []] });
    without.cast(0, 'Test Tinker');
    expect(without.hand(0)).toHaveLength(0);
    const withOne = playTable({ hands: [[tinker], []], battlefield: [[relic], []], libraries: [[bear], []] });
    withOne.cast(0, 'Test Tinker');
    expect(withOne.hand(0)).toHaveLength(1);
  });

  it('"If that creature has flying, destroy it": what the object is, as the effect finds it', () => {
    const arrow = card('Test Arrow', 'Instant', '{G}', 'Test Arrow deals 1 damage to target creature. If that creature has flying, destroy it.');
    const t = playTable({ hands: [[arrow, again(arrow, 'Other Arrow')], []], battlefield: [[], [ogre, drake]] });
    t.cast(0, 'Test Arrow', aimAt(['Test Ogre']));
    expect(t.sc.find('Test Ogre').zone).toBe('battlefield');
    t.cast(0, 'Other Arrow', aimAt(['Test Drake']));
    expect(t.sc.find('Test Drake').zone).toBe('graveyard');
  });

  it('"If you control a Bear, you may discard a card. If you do, draw two cards": the "if you do" belongs to the "may" inside', () => {
    const lesson = card('Test Lesson', 'Sorcery', '{U}', 'If you control a Bear, you may discard a card. If you do, draw two cards.');
    const no = playTable({ hands: [[lesson, relic], []], libraries: [[cub, ogre], []] });
    no.cast(0, 'Test Lesson', say(true));
    expect(no.names(no.hand(0))).toStrictEqual(['Test Relic']);
    const yes = playTable({ hands: [[lesson, relic], []], battlefield: [[bear], []], libraries: [[cub, ogre], []] });
    yes.cast(0, 'Test Lesson', say(true));
    expect(yes.names(yes.hand(0)).sort()).toStrictEqual(['Test Cub', 'Test Ogre']);
  });

  it('"enters tapped unless you control a Forest or an Island": either will do', () => {
    const marsh = card('Test Marsh', 'Land', '', 'Test Marsh enters tapped unless you control a basic Forest land or a basic Island land.\n{T}: Add {B}.');
    const play = (lands: CardSpec[]): boolean => {
      const t = playTable({ hands: [[marsh], []], battlefield: [lands, []] });
      t.d.act(0, { t: 'playLand', obj: t.sc.id('Test Marsh'), face: 'front' });
      return t.sc.find('Test Marsh').status.tapped;
    };
    expect([play([]), play([basic('Swamp')]), play([basic('Island')]), play([basic('Forest')])]).toStrictEqual([true, true, false, false]);
  });

  it('"{T}: Add {G}. ~ enters tapped unless ..." written on one line is two abilities', () => {
    const grove = card('Test Grove', 'Land', '', '{T}: Add {G}. Test Grove enters tapped unless you control a Bear.');
    expect(grove.extra.map((a) => a.kind)).toStrictEqual(['activated', 'replacement']);
    const t = playTable({ hands: [[grove], []] });
    t.d.act(0, { t: 'playLand', obj: t.sc.id('Test Grove'), face: 'front' });
    expect(t.sc.find('Test Grove').status.tapped).toBe(true);
  });
});

describe('amounts worked out from the game (CR 107.3, 608.2h)', () => {
  it('"Create X ... tokens, where X is the number of lands you control"', () => {
    const bloom = card('Test Bloom', 'Sorcery', '{2}{G}', 'Create X 1/1 green Saproling creature tokens, where X is the number of lands you control.');
    const t = playTable({ hands: [[bloom], []], battlefield: [[basic('Forest'), basic('Island'), basic('Swamp')], [basic('Plains')]] });
    t.cast(0, 'Test Bloom');
    expect(tokens(t, 'Saproling')).toBe(3);
  });

  it('"gets -X/-X until end of turn, where X is the number of creatures you control"', () => {
    const wither = card('Test Wither', 'Instant', '{1}{B}', 'Target creature gets -X/-X until end of turn, where X is the number of creatures you control.');
    const t = playTable({ hands: [[wither], []], battlefield: [[bear, cub], [ogre]] });
    t.cast(0, 'Test Wither', aimAt(['Test Ogre']));
    expect(stats(t, 'Test Ogre')).toStrictEqual([2, 2]);
  });

  it('"deals 2 damage to any target for each artifact you control": the amount times the count', () => {
    const spark = card('Test Spark', 'Sorcery', '{2}{R}', 'Test Spark deals 2 damage to any target for each artifact you control.');
    const t = playTable({ hands: [[spark], []], battlefield: [[relic, again(relic, 'Other Relic'), again(relic, 'Third Relic')], []] });
    t.cast(0, 'Test Spark', aimAt([1]));
    expect(t.life(1)).toBe(34);
  });

  it('"where X is the number of charge counters on ~" and "the number of cards in your hand"', () => {
    const coil = card('Test Coil', 'Artifact', '{2}', '{2}: Target creature gets +X/+0 until end of turn, where X is the number of charge counters on Test Coil.\n{T}: You gain X life, where X is the number of cards in your hand.');
    const t = playTable({ battlefield: [[coil, bear], []], hands: [[cub, ogre, relic], []] });
    t.sc.find('Test Coil').counters.charge = 3;
    t.activate(0, 'Test Coil', 0, aimAt(['Test Bear']));
    expect(stats(t, 'Test Bear')).toStrictEqual([5, 2]);
    t.activate(0, 'Test Coil', 1);
    expect(t.life(0)).toBe(43);
  });

  it('"gets +1/+1 until end of turn for each artifact you control"', () => {
    const smith = card('Test Smith', 'Creature — Dwarf', '{1}{R}', 'Whenever Test Smith attacks, it gets +1/+1 until end of turn for each artifact you control.', '1/1');
    const t = playTable({ battlefield: [[smith, relic, again(relic, 'Other Relic')], []] });
    fight(t, [['Test Smith', 1]]);
    expect(t.life(1)).toBe(37);
  });
});

describe('whose things an instruction speaks of', () => {
  it('"target creature defending player controls": only theirs, in a game of three (CR 506.2, 115.1)', () => {
    const lasher = card('Test Lasher', 'Creature — Snake', '{1}{G}', 'Whenever Test Lasher attacks, tap target creature defending player controls.', '2/2');
    const t = playTable({ players: 3, battlefield: [[lasher], [bear], [ogre]] });
    fight(t, [['Test Lasher', 2]]);
    expect([t.sc.find('Test Bear').status.tapped, t.sc.find('Test Ogre').status.tapped]).toStrictEqual([false, true]);
    const other = playTable({ players: 3, battlefield: [[lasher], [bear], [ogre]] });
    fight(other, [['Test Lasher', 1]]);
    expect([other.sc.find('Test Bear').status.tapped, other.sc.find('Test Ogre').status.tapped]).toStrictEqual([true, false]);
  });

  it('"Its controller creates a ... token": the token is theirs (CR 111.2)', () => {
    const swap = card('Test Swap', 'Instant', '{W}', 'Exile target artifact. Its controller creates a 1/1 white Citizen creature token.');
    const t = playTable({ hands: [[swap], []], battlefield: [[], [relic]] });
    t.cast(0, 'Test Swap', aimAt(['Test Relic']));
    expect(t.sc.find('Test Relic').zone).toBe('exile');
    expect([tokens(t, 'Citizen', 0), tokens(t, 'Citizen', 1)]).toStrictEqual([0, 1]);
  });

  it('"Put a +1/+1 counter on each of up to three target creatures"', () => {
    const boon = card('Test Boon', 'Sorcery', '{1}{G}', 'Put a +1/+1 counter on each of up to three target creatures.');
    const t = playTable({ hands: [[boon], []], battlefield: [[bear, cub], [ogre]] });
    t.cast(0, 'Test Boon', aimAt(['Test Bear', 'Test Ogre']));
    expect([counters(t, 'Test Bear'), counters(t, 'Test Cub'), counters(t, 'Test Ogre')]).toStrictEqual([1, 0, 1]);
  });

  it('"up to two target creatures each get +1/+1 until end of turn"', () => {
    const cheer = card('Test Cheer', 'Instant', '{W}', 'Up to two target creatures each get +1/+1 until end of turn.');
    const t = playTable({ hands: [[cheer], []], battlefield: [[bear, cub], []] });
    t.cast(0, 'Test Cheer', aimAt(['Test Bear', 'Test Cub']));
    expect([stats(t, 'Test Bear'), stats(t, 'Test Cub')]).toStrictEqual([[3, 3], [2, 2]]);
  });
});

describe('trigger events (CR 603.2)', () => {
  it('"attacks or blocks": either event', () => {
    const guard = card('Test Guard', 'Creature — Soldier', '{1}{W}', 'Whenever Test Guard attacks or blocks, you gain 1 life.', '1/4');
    const attacking = playTable({ battlefield: [[guard], []] });
    fight(attacking, [['Test Guard', 1]]);
    expect(attacking.life(0)).toBe(41);
    const blocking = playTable({ battlefield: [[bear], [guard]] });
    fight(blocking, [['Test Bear', 1]], [['Test Guard', 'Test Bear']]);
    expect(blocking.life(1)).toBe(41);
  });

  it('"deals combat damage to a creature": not to a player', () => {
    const biter = card('Test Biter', 'Creature — Wolf', '{1}{G}', 'Whenever Test Biter deals combat damage to a creature, put a +1/+1 counter on Test Biter.', '2/3');
    const unblocked = playTable({ battlefield: [[biter], [cub]] });
    fight(unblocked, [['Test Biter', 1]]);
    expect(counters(unblocked, 'Test Biter')).toBe(0);
    const blocked = playTable({ battlefield: [[biter], [cub]] });
    fight(blocked, [['Test Biter', 1]], [['Test Cub', 'Test Biter']]);
    expect(counters(blocked, 'Test Biter')).toBe(1);
  });

  it('"Whenever an opponent casts a spell during your turn": only then', () => {
    const snare = card('Test Snare', 'Enchantment', '{1}{U}', 'Whenever an opponent casts a spell during your turn, draw a card.');
    const mine = playTable({ battlefield: [[snare], []], hands: [[], [bolt]], libraries: [[bear], []], turn: { priority: 1 } });
    mine.cast(1, 'Test Bolt', aimAt([0]));
    expect(mine.hand(0)).toHaveLength(1);
    const theirs = playTable({ battlefield: [[], [snare]], hands: [[bolt], []], libraries: [[], [bear]] });
    theirs.cast(0, 'Test Bolt', aimAt([1]));
    expect(theirs.hand(1)).toHaveLength(0);
  });
});

describe('a creature that comes back as its other face', () => {
  it('"... transformed. If it\'s an Equipment, attach it to target creature you control"', () => {
    const axe = card('Test Axe', 'Artifact — Equipment', '', 'Equipped creature gets +2/+0.\nEquip {1}');
    const text = "When Test Raider dies, return it to the battlefield transformed under its owner's control. If it's an Equipment, attach it to target creature you control.";
    const raider = card('Test Raider', 'Creature — Human', '{1}{R}', text, '2/1', axe);
    const t = playTable({ hands: [[bolt], []], battlefield: [[], [raider, bear]] });
    t.cast(0, 'Test Bolt', both(aimAt(['Test Raider']), (p, tt) => (p.body.k === 'targets' && p.seat === 1 ? { k: 'targets', chosen: [[{ obj: tt.sc.id('Test Bear') }]] } : undefined)));
    const back = t.sc.state.zones.battlefield.map((id) => chars(t.sc.state, t.sc.lib, id)).find((d) => d.name === 'Test Axe');
    expect(back).toMatchObject({ controller: 1, types: ['artifact'] });
    expect(stats(t, 'Test Bear')).toStrictEqual([4, 2]);
  });
});

describe('modes with an additional cost each, as an invented keyword explains them (CR 601.2b, 700.2)', () => {
  const text = 'Wyrmcall (Choose one and pay the additional cost. If you control a Dragon, cast it without paying the additional cost.)\n• Roar — {1} — Draw a card.\n• Flame — {3} — Test Shout deals 3 damage to any target.';
  const shout = card('Test Shout', 'Sorcery', '{R}', text);
  const dragon = card('Test Dragon', 'Creature — Dragon', '{4}{R}', 'Flying', '4/4');

  it('the chosen mode\'s cost is paid with the spell', () => {
    const cheap = playTable({ hands: [[shout], []], libraries: [[bear], []] });
    cheap.cast(0, 'Test Shout', modes(0));
    expect([cheap.hand(0).length, floating(cheap, 0)]).toStrictEqual([1, 13]);
    const dear = playTable({ hands: [[shout], []], libraries: [[bear], []] });
    dear.cast(0, 'Test Shout', both(modes(1), aimAt([1])));
    expect([dear.life(1), floating(dear, 0)]).toStrictEqual([37, 11]);
  });

  it('with the creature the keyword names, the additional cost is not paid', () => {
    const t = playTable({ hands: [[shout], []], battlefield: [[dragon], []] });
    t.cast(0, 'Test Shout', both(modes(1), aimAt([1])));
    expect([t.life(1), floating(t, 0)]).toStrictEqual([37, 14]);
  });

  it('reads as one modal spell with a cost per mode', () => {
    expect(shout.extra).toHaveLength(1);
    expect(shout.extra[0]).toMatchObject({ kind: 'spell', effect: { steps: [{ op: 'modal', min: 1, max: 1, costs: [{ mana: [{ kind: 'generic', n: 1 }] }, { mana: [{ kind: 'generic', n: 3 }] }], freeIf: { c: 'controls' } }] } });
  });
});
