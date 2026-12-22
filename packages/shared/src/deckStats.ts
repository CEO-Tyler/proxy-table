// What a deck adds up to: Cockatrice's deck analytics (mana curve by category, mana production,
// mana devotion, draw probability), and a few totals of our own. Pure, browser-safe; cards come
// from the caller.
//
// analyzeDeck, manaProduction, manaSymbols and drawProbability are ported from Cockatrice
// (https://github.com/Cockatrice/Cockatrice), licensed GPL-2.0:
//   cockatrice/src/interface/widgets/deck_analytics/deck_list_statistics_analyzer.cpp
//   cockatrice/src/interface/widgets/deck_analytics/analyzer_modules/draw_probability/draw_probability_widget.cpp
// deckStats, typeGroupOf and isLand are ours.
import { parseManaCost, type Color, type CostSymbol } from './manaCost.js';
import { parseManaSource } from './manaSources.js';
import type { Card } from './types.js';

export type ManaLetter = Color | 'C';
export const MANA_LETTERS: readonly ManaLetter[] = ['W', 'U', 'B', 'R', 'G', 'C'];
const zeroes = (): Record<ManaLetter, number> => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });

// ---- Cockatrice's analyzer ----------------------------------------------------------------------

/** The ways the mana curve can be split, as Cockatrice names them. */
export const CURVE_GROUPS = ['type', 'color', 'subtype', 'power', 'toughness'] as const;
export type CurveGroup = (typeof CURVE_GROUPS)[number];

/** Copies per mana value, with the names behind each count (one name per copy). */
export interface CurveCell {
  count: number;
  cards: string[];
}

export interface DeckAnalysis {
  /** Copies counted. */
  totalCards: number;
  /** Copies per mana value. */
  manaCurve: Map<number, number>;
  /** For each way of splitting: category, then mana value. */
  curveBy: Record<CurveGroup, Map<string, Map<number, CurveCell>>>;
  /** Mana the deck's cards can make: units per colour (times copies), and cards making that colour. */
  productionPips: Record<ManaLetter, number>;
  productionCards: Record<ManaLetter, number>;
  /** Coloured symbols in the deck's costs (times copies), and cards asking for that colour. */
  devotionPips: Record<Color, number>;
  devotionCards: Record<Color, number>;
}

/**
 * The mana one card makes, read from its text as Cockatrice reads it: one of each colour for "add one
 * mana of any color", one colourless for "{T}: Add {C}", and one of the first colour found in a
 * "{T}: Add {X}" line.
 */
export function manaProduction(text: string): Record<ManaLetter, number> {
  const production = zeroes();
  const lower = text.toLowerCase();
  if (lower.includes('{t}: add one mana of any color') || lower.includes('add one mana of any color')) {
    for (const c of ['W', 'U', 'B', 'R', 'G'] as const) production[c] += 1;
  }
  if (lower.includes('{t}: add {c}') || lower.includes('add one colorless mana')) production.C += 1;
  const match = /\{T\}:\s*Add\s*\{([WUBRG])\}/.exec(text);
  if (match) production[match[1] as Color] += 1;
  return production;
}

/**
 * The coloured symbols of a mana cost: {W} counts one white, a two-colour hybrid {W/U} one of each,
 * {W/P} and {W/2} one white; a bare colour letter outside braces counts too.
 */
export function manaSymbols(manaCost: string): Record<Color, number> {
  const counts: Record<Color, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const isColor = (ch: string | undefined): ch is Color => ch !== undefined && 'WUBRG'.includes(ch) && ch.length === 1;
  let i = 0;
  while (i < manaCost.length) {
    const ch = manaCost[i];
    if (ch === '{') {
      const end = manaCost.indexOf('}', i);
      if (end === -1) break;
      const body = manaCost.slice(i + 1, end);
      const first = body[0];
      if (body.length === 1 && isColor(first)) counts[first] += 1;
      else if (body.length === 3 && body[1] === '/' && isColor(first)) {
        counts[first] += 1;
        const second = body[2];
        if (isColor(second)) counts[second] += 1;
      }
      i = end + 1;
    } else {
      if (isColor(ch)) counts[ch] += 1;
      i += 1;
    }
  }
  return counts;
}

function bump(map: Map<string, Map<number, CurveCell>>, category: string, value: number, amount: number, name: string): void {
  const byValue = map.get(category) ?? new Map<number, CurveCell>();
  map.set(category, byValue);
  const cell = byValue.get(value) ?? { count: 0, cards: [] };
  byValue.set(value, cell);
  cell.count += amount;
  for (let copy = 0; copy < amount; copy++) cell.cards.push(name);
}

/**
 * Cockatrice's deck analysis over the given cards (the main deck, or every zone when the sideboard
 * is included): the curve, the curve split by type, subtype, colour, power and toughness, and the
 * production and devotion counts.
 */
export function analyzeDeck(entries: Iterable<{ card: Card; count: number }>): DeckAnalysis {
  const analysis: DeckAnalysis = {
    totalCards: 0,
    manaCurve: new Map(),
    curveBy: { type: new Map(), color: new Map(), subtype: new Map(), power: new Map(), toughness: new Map() },
    productionPips: zeroes(),
    productionCards: zeroes(),
    devotionPips: { W: 0, U: 0, B: 0, R: 0, G: 0 },
    devotionCards: { W: 0, U: 0, B: 0, R: 0, G: 0 },
  };
  for (const { card, count: amount } of entries) {
    if (amount < 1) continue;
    analysis.totalCards += amount;
    const cmc = Math.trunc(Number.isFinite(card.cmc) ? card.cmc : 0);
    analysis.manaCurve.set(cmc, (analysis.manaCurve.get(cmc) ?? 0) + amount);

    for (const type of card.mainType.split(' ').filter(Boolean)) bump(analysis.curveBy.type, type, cmc, amount, card.name);
    const subtypes = (card.typeLine.split(/\s[\u{2014}-]\s/u).pop() ?? '').split(' ').filter(Boolean);
    for (const subtype of subtypes) bump(analysis.curveBy.subtype, subtype, cmc, amount, card.name);
    for (const color of card.colors) bump(analysis.curveBy.color, color, cmc, amount, card.name);
    const [power = '', toughness = ''] = (card.pt ?? '').split('/');
    bump(analysis.curveBy.power, String(Number.parseInt(power, 10) || 0), cmc, amount, card.name);
    bump(analysis.curveBy.toughness, String(Number.parseInt(toughness, 10) || 0), cmc, amount, card.name);

    const production = manaProduction(card.text);
    for (const letter of MANA_LETTERS) {
      if (production[letter] > 0) {
        analysis.productionPips[letter] += production[letter] * amount;
        analysis.productionCards[letter] += amount;
      }
    }
    const devotion = manaSymbols(card.manaCost);
    for (const letter of ['W', 'U', 'B', 'R', 'G'] as const) {
      if (devotion[letter] > 0) {
        analysis.devotionPips[letter] += devotion[letter] * amount;
        analysis.devotionCards[letter] += amount;
      }
    }
  }
  return analysis;
}

function logChoose(n: number, k: number): number {
  if (k < 0 || k > n) return Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (let i = 1; i <= k; i++) sum += Math.log(n - k + i) - Math.log(i);
  return sum;
}

/**
 * The chance, from 0 to 1, of holding the wanted copies after drawing: the hypergeometric
 * distribution. deckSize cards hold copies of what is wanted, drawn are taken; exactly asks for
 * precisely quantity of them, otherwise for at least that many.
 */
export function drawProbability(deckSize: number, copies: number, drawn: number, quantity: number, exactly: boolean): number {
  const n = Math.min(drawn, deckSize);
  if (deckSize <= 0 || n <= 0) return 0;
  const at = (k: number): number => {
    if (k > copies || k > n || n - k > deckSize - copies) return 0;
    return Math.exp(logChoose(copies, k) + logChoose(deckSize - copies, n - k) - logChoose(deckSize, n));
  };
  if (exactly) return at(quantity);
  let total = 0;
  for (let k = quantity; k <= Math.min(n, copies); k++) total += at(k);
  return Math.min(1, total);
}

// ---- our own totals -----------------------------------------------------------------------------

/** The front face's types, lower case ("legendary creature" of "Legendary Creature - Elf // Land"). */
function frontTypes(card: Pick<Card, 'typeLine'>): string {
  return ((card.typeLine.split(' // ')[0] ?? '').split(/\s[\u{2014}-]\s/u)[0] ?? '').toLowerCase();
}

/** Whether the card's front face is a land. */
export function isLand(card: Pick<Card, 'typeLine'>): boolean {
  return /\bland\b/.test(frontTypes(card));
}

/** The coloured (and colourless-only) symbols one cost asks for, read with the app's own cost parser. A hybrid symbol counts for each of its colours. */
export function pipsOf(manaCost: string): Record<ManaLetter, number> {
  const pips = zeroes();
  const count = (symbol: CostSymbol): void => {
    if (symbol.kind === 'color') pips[symbol.c] += 1;
    else if (symbol.kind === 'colorless') pips.C += 1;
    else if (symbol.kind === 'hybrid' || symbol.kind === 'phyrexian') {
      if (symbol.kind === 'phyrexian' && symbol.c) pips[symbol.c] += 1;
      for (const option of symbol.options ?? []) if (typeof option === 'string') pips[option] += 1;
    }
  };
  for (const symbol of parseManaCost((manaCost.split(' // ')[0] ?? '').trim()) ?? []) count(symbol);
  return pips;
}

export interface DeckStats {
  /** Cards counted (every copy). */
  cards: number;
  lands: number;
  nonlands: number;
  /** Average mana value over every card, lands included (0 for an empty deck). */
  avgManaValue: number;
  /** Average mana value over the cards that are not lands. */
  avgManaValueNonland: number;
  /** Lands that can make each colour (a land making two colours counts for both), read with the app's mana-source reader. */
  landSources: Record<ManaLetter, number>;
  /** Other cards that can make each colour (mana rocks, mana creatures). */
  otherSources: Record<ManaLetter, number>;
  /** Lands whose mana could not be read from their text. */
  unreadLands: number;
}

/**
 * Totals Cockatrice does not show: land count, average mana value with and without lands, and the
 * colours the deck's lands make as the table's own mana reader sees them. commanderIdentity lets
 * "any colour in your commander's identity" lands count for those colours.
 */
export function deckStats(entries: Iterable<{ card: Card; count: number }>, commanderIdentity?: readonly Color[]): DeckStats {
  const stats: DeckStats = { cards: 0, lands: 0, nonlands: 0, avgManaValue: 0, avgManaValueNonland: 0, landSources: zeroes(), otherSources: zeroes(), unreadLands: 0 };
  let totalValue = 0;
  for (const { card, count } of entries) {
    if (count < 1) continue;
    const land = isLand(card);
    stats.cards += count;
    if (land) stats.lands += count;
    else {
      stats.nonlands += count;
      totalValue += (Number.isFinite(card.cmc) && card.cmc > 0 ? card.cmc : 0) * count;
    }
    const source = parseManaSource(card, commanderIdentity);
    if (source.kind === 'known') {
      const target = land ? stats.landSources : stats.otherSources;
      for (const letter of new Set<ManaLetter>(source.choices.flat())) target[letter] += count;
    } else if (land && source.kind === 'unknown') stats.unreadLands += count;
  }
  stats.avgManaValue = stats.cards > 0 ? totalValue / stats.cards : 0;
  stats.avgManaValueNonland = stats.nonlands > 0 ? totalValue / stats.nonlands : 0;
  return stats;
}
