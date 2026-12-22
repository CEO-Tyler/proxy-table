import { describe, expect, it } from 'vitest';
import { analyzeDeck, deckStats, drawProbability, isLand, manaProduction, manaSymbols, pipsOf } from './deckStats.js';
import type { Card } from './types.js';

const card = (name: string, typeLine: string, manaCost: string, cmc: number, extra: Partial<Card> = {}): Card => ({
  name, typeLine, manaCost, cmc, text: '', mainType: (typeLine.split(' — ')[0] ?? '').split(' ').pop() ?? '',
  colors: [], colorIdentity: [], layout: 'normal', side: 'front', isToken: false, related: [], printings: [], ...extra,
});

// A known deck of invented cards: 10 copies in all.
const DECK = [
  { card: card('Dawn Recruit', 'Creature — Human Soldier', '{W}', 1, { colors: ['W'], pt: '1/2' }), count: 2 },
  { card: card('Tidecaller Adept', 'Creature — Merfolk Wizard', '{1}{U}{U}', 3, { colors: ['U'], pt: '2/2' }), count: 1 },
  { card: card('Twin Banner', 'Instant', '{W/U}{2/W}', 3, { colors: ['W', 'U'] }), count: 1 },
  { card: card('Amber Idol', 'Artifact', '{2}', 2, { text: '{T}: Add one mana of any color.' }), count: 1 },
  { card: card('Copper Warden', 'Artifact Creature — Golem', '4', 4, { mainType: 'Creature', pt: '3/5', text: '{T}: Add {C}.' }), count: 1 },
  { card: card('Plains', 'Basic Land — Plains', '', 0, { mainType: 'Land', text: '({T}: Add {W}.)' }), count: 3 },
  { card: card('Harbor Gate', 'Land', '', 0, { text: '{T}: Add {W} or {U}.' }), count: 1 },
];

describe('analyzeDeck (Cockatrice\'s numbers)', () => {
  const a = analyzeDeck(DECK);
  const curve = (m: Map<number, number>): [number, number][] => [...m].sort((x, y) => x[0] - y[0]);

  it('counts copies per mana value', () => {
    expect(a.totalCards).toBe(10);
    expect(curve(a.manaCurve)).toEqual([[0, 4], [1, 2], [2, 1], [3, 2], [4, 1]]);
  });

  it('splits the curve by main type, colour, subtype, power and toughness', () => {
    const cell = (group: keyof typeof a.curveBy, cat: string, mv: number) => a.curveBy[group].get(cat)?.get(mv)?.count ?? 0;
    expect(cell('type', 'Creature', 1)).toBe(2);
    expect(cell('type', 'Creature', 4)).toBe(1);
    expect(cell('type', 'Land', 0)).toBe(4);
    expect(cell('color', 'W', 3)).toBe(1);
    expect(cell('color', 'U', 3)).toBe(2);
    expect(cell('subtype', 'Soldier', 1)).toBe(2);
    expect(cell('power', '3', 4)).toBe(1);
    expect(cell('toughness', '2', 1)).toBe(2);
    expect(a.curveBy.type.get('Creature')?.get(1)?.cards).toEqual(['Dawn Recruit', 'Dawn Recruit']);
  });

  it('counts mana production from card text', () => {
    // Amber Idol makes one of each colour; Plains {W} three times; Harbor Gate only its first colour.
    expect(a.productionPips).toEqual({ W: 5, U: 1, B: 1, R: 1, G: 1, C: 1 });
    expect(a.productionCards).toEqual({ W: 5, U: 1, B: 1, R: 1, G: 1, C: 1 });
  });

  it('counts devotion from mana costs', () => {
    // {W} twice, {U}{U}, and the hybrid {W/U}; {2/W} does not count.
    expect(a.devotionPips).toEqual({ W: 3, U: 3, B: 0, R: 0, G: 0 });
    expect(a.devotionCards).toEqual({ W: 3, U: 2, B: 0, R: 0, G: 0 });
  });
});

describe('manaSymbols and manaProduction', () => {
  it('reads braced, hybrid, phyrexian and bare symbols', () => {
    expect(manaSymbols('{1}{W}{W}')).toMatchObject({ W: 2 });
    expect(manaSymbols('{B/R}{B/P}{R/2}')).toMatchObject({ B: 2, R: 2 });
    expect(manaSymbols('1WU')).toMatchObject({ W: 1, U: 1 });
    expect(manaSymbols('{2/G}')).toMatchObject({ G: 0 });
  });
  it('reads the first coloured tap ability only', () => {
    expect(manaProduction('{T}: Add {G}.\n{T}: Add {R}.')).toEqual({ W: 0, U: 0, B: 0, R: 0, G: 1, C: 0 });
    expect(manaProduction('Flying')).toEqual({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });
  });
});

describe('drawProbability', () => {
  it('is the hypergeometric distribution', () => {
    // 4 copies in 60 cards, 7 drawn.
    expect(drawProbability(60, 4, 7, 1, false)).toBeCloseTo(0.3995, 3);
    expect(drawProbability(60, 4, 7, 1, true)).toBeCloseTo(0.3363, 3);
    expect(drawProbability(60, 4, 7, 0, true)).toBeCloseTo(0.6005, 3);
    expect(drawProbability(99, 1, 7, 1, false)).toBeCloseTo(7 / 99, 6);
  });
  it('is 0 for what cannot happen and 1 for what must', () => {
    expect(drawProbability(60, 2, 7, 3, false)).toBe(0);
    expect(drawProbability(0, 0, 7, 1, false)).toBe(0);
    expect(drawProbability(10, 10, 7, 7, false)).toBeCloseTo(1, 9);
    expect(drawProbability(5, 1, 60, 1, false)).toBeCloseTo(1, 9);
  });
});

describe('deckStats (our totals)', () => {
  it('counts lands, averages mana value with and without them, and the colours the lands make', () => {
    const s = deckStats(DECK);
    expect([s.cards, s.lands, s.nonlands]).toEqual([10, 4, 6]);
    expect(s.avgManaValue).toBeCloseTo(14 / 10, 6);
    expect(s.avgManaValueNonland).toBeCloseTo(14 / 6, 6);
    expect(s.landSources).toMatchObject({ W: 4, U: 1, B: 0 });
    expect(s.otherSources).toMatchObject({ W: 1, U: 1, B: 1, R: 1, G: 1, C: 1 });
  });
  it('is all zero for an empty deck', () => {
    const s = deckStats([]);
    expect([s.cards, s.avgManaValue, s.avgManaValueNonland]).toEqual([0, 0, 0]);
  });
  it('knows a land by its front face, and counts hybrid pips for each colour', () => {
    expect(isLand({ typeLine: 'Artifact Land' })).toBe(true);
    expect(isLand({ typeLine: 'Creature — Elf // Land' })).toBe(false);
    expect(pipsOf('{W/U}{W}{C}')).toEqual({ W: 2, U: 1, B: 0, R: 0, G: 0, C: 1 });
  });
});
