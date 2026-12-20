// Whole games for tests: a table made by engine.newGame from decks of invented cards, and the
// stock decks the end-to-end, replay and property tests share.
import type { GameSetup } from '../contracts.js';
import { newGame } from '../engine.js';
import type { AbilityIR } from '../ir.js';
import { dataSpan, tapForMana } from '../ir.js';
import { defKey } from '../library.js';
import type { RulesSettings, Seat } from '../state.js';
import { seedFrom } from '../rng.js';
import type { Table } from './harness.js';
import type { BasicLandType, CardSpec } from './scenario.js';
import { artifact, basic, commander, creature, instant, libraryOf, sorcery } from './scenario.js';

/** The library and the newGame setup for one list of cards per seat (commanders marked with commander()). */
export function setupOf(bySeat: readonly (readonly CardSpec[])[], over: Partial<Omit<GameSetup, 'decks'>> = {}): { lib: Table['lib']; setup: GameSetup } {
  // One definition per seat and name, however many copies the deck holds.
  const unique = bySeat.map((cards) => cards.filter((c, i) => cards.findIndex((o) => o.card.name === c.card.name) === i));
  return {
    lib: libraryOf(unique),
    setup: {
      decks: bySeat.map((cards, seat) => ({
        commanders: cards.filter((c) => c.commander).map((c) => defKey(seat, c.card.name)),
        cards: cards.filter((c) => !c.commander).map((c) => defKey(seat, c.card.name)),
      })),
      settings: {},
      startingPlayer: null,
      ...over,
    },
  };
}

/** A new game of these decks, waiting for the first mulligan decision. */
export function newTable(bySeat: readonly (readonly CardSpec[])[], seed: number, over: { startingPlayer?: Seat | null; settings?: Partial<RulesSettings> } = {}): Table {
  const { lib, setup } = setupOf(bySeat, over);
  return { state: newGame(lib, setup, seedFrom([seed])), lib };
}

/** A triggered ability given as data, whose effect the players carry out by hand. */
export function triggerByHand(text: string, when: Extract<AbilityIR, { kind: 'triggered' }>['when']): AbilityIR {
  return { kind: 'triggered', conf: 'understood', span: dataSpan(text), when, optional: false, effect: { steps: [{ op: 'manual', text }] } };
}

const COLORS: { land: BasicLandType; pip: string; word: string }[] = [
  { land: 'Forest', pip: 'G', word: 'Moss' },
  { land: 'Mountain', pip: 'R', word: 'Slag' },
  { land: 'Swamp', pip: 'B', word: 'Murk' },
  { land: 'Plains', pip: 'W', word: 'Chalk' },
];

/**
 * A stock deck for a seat: one colour, a commander, 15 basic lands and 24 spells that between
 * them use every Stage 1 combat keyword, a triggered ability given as data, a mana rock, a
 * legendary permanent (two copies, for the legend rule) and spells that resolve by hand.
 * Names carry the seat number, so no two seats share a card name.
 */
export function stockDeck(seat: Seat): CardSpec[] {
  const c = COLORS[seat % COLORS.length] as (typeof COLORS)[number];
  const p = '{' + c.pip + '}';
  const n = (name: string): string => c.word + ' ' + name + ' ' + seat;
  const relic = artifact(n('Relic'), '{1}', { supertypes: ['legendary'] });
  return [
    commander(n('Chief'), '{2}' + p, 4, 4, { keywords: ['trample'] }),
    ...Array.from({ length: 15 }, () => basic(c.land)),
    creature(n('Scout'), p, 1, 1, { keywords: ['flying'] }),
    creature(n('Scout'), p, 1, 1, { keywords: ['flying'] }),
    creature(n('Lancer'), '{1}' + p, 2, 1, { keywords: ['firstStrike'] }),
    creature(n('Lancer'), '{1}' + p, 2, 1, { keywords: ['firstStrike'] }),
    creature(n('Asp'), p, 1, 1, { keywords: ['deathtouch'] }),
    creature(n('Medic'), '{1}' + p, 2, 2, { keywords: ['lifelink'] }),
    creature(n('Brute'), '{2}' + p, 3, 3, { keywords: ['menace'] }),
    creature(n('Tusker'), '{3}' + p, 5, 4, { keywords: ['trample'] }),
    creature(n('Sentry'), '{1}' + p, 1, 3, { keywords: ['vigilance', 'reach'] }),
    creature(n('Runner'), '{1}' + p, 2, 1, { keywords: ['haste'] }),
    creature(n('Duelist'), '{2}' + p, 2, 2, { keywords: ['doubleStrike'] }),
    creature(n('Wall'), '{1}' + p, 0, 4, { keywords: ['defender'] }),
    creature(n('Mourner'), '{1}' + p, 1, 2, { abilities: [triggerByHand('Whenever another creature dies, you gain 1 life.', { ev: 'dies', filter: { types: ['creature'], other: true } })] }),
    creature(n('Herald'), '{1}' + p, 1, 1, { abilities: [triggerByHand('When this enters, each opponent loses 1 life.', { ev: 'enters', filter: { nameIsSelf: true } })] }),
    creature(n('Bear'), '{1}' + p, 2, 2),
    creature(n('Bear'), '{1}' + p, 2, 2),
    creature(n('Giant'), '{4}' + p, 6, 6),
    relic,
    relic,
    artifact(n('Stone'), '{2}', { abilities: [tapForMana('C')] }),
    instant(n('Trick'), p, { text: 'Target creature gets +2/+2 until end of turn.' }),
    instant(n('Trick'), p, { text: 'Target creature gets +2/+2 until end of turn.' }),
    sorcery(n('Rite'), '{1}' + p, { text: 'Draw two cards.' }),
    sorcery(n('Rite'), '{1}' + p, { text: 'Draw two cards.' }),
  ];
}

/**
 * Decks for the hidden-information property: the stock deck's shapes, but every card has a
 * name of its own, 'S<seat>-C<nnn>', so that a name seen anywhere identifies one physical card.
 * No name is a prefix of another, and the hyphen keeps a random id from ever looking like one;
 * SECRET_NAME finds them in any text, whatever its case.
 */
export function secretDeck(seat: Seat): CardSpec[] {
  const c = COLORS[seat % COLORS.length] as (typeof COLORS)[number];
  return stockDeck(seat).map((spec, i) => {
    const name = 'S' + seat + '-C' + String(i).padStart(3, '0');
    if (spec.card.typeLine.startsWith('Basic Land')) return basic(c.land, name);
    return { ...spec, card: { ...spec.card, name } };
  });
}
export const SECRET_NAME = /S\d-C\d\d\d/gi;

export function secretDecks(players: number): CardSpec[][] {
  return Array.from({ length: players }, (_, seat) => secretDeck(seat));
}

/** Stock decks for a table of this many players. */
export function stockDecks(players: number): CardSpec[][] {
  return Array.from({ length: players }, (_, seat) => stockDeck(seat));
}

/** Freezes a value all the way down, to prove a function does not mutate it. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}
