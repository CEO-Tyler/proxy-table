// Reading the printed type line, power/toughness and loyalty of a card (CR 205, 208, 209).
//
// The custom sets are typed by hand, so the dash between types and subtypes may be a long dash,
// a short one, a hyphen or two, with or without spaces, and capitals vary.
import type { CardType, StatValue, Supertype } from './state.js';

/** CR 205.2a. */
const CARD_TYPES: ReadonlySet<string> = new Set<CardType>([
  'artifact', 'battle', 'conspiracy', 'creature', 'dungeon', 'enchantment', 'instant', 'kindred', 'land',
  'phenomenon', 'plane', 'planeswalker', 'scheme', 'sorcery', 'vanguard',
]);
/** CR 205.4a. */
const SUPERTYPES: ReadonlySet<string> = new Set<Supertype>(['basic', 'legendary', 'ongoing', 'snow', 'world']);
/** Older printed words for a current card type: "Tribal" became kindred (CR 308). */
const TYPE_ALIASES: Readonly<Record<string, CardType>> = { tribal: 'kindred' };
/** The creature types that are two words long (CR 205.3m), lower case. */
const TWO_WORD_SUBTYPES: readonly (readonly [string, string])[] = [['time', 'lord']];

export interface TypeLine {
  supertypes: Supertype[];
  types: CardType[];
  /** In title case, in printed order, without repeats. */
  subtypes: string[];
  /** Words before the dash that are neither a supertype nor a card type ("Token", "Elite"), as written. */
  unknown: string[];
}

/** Dashes that always separate: em dash, en dash, horizontal bar, figure dash, minus sign. */
const LONG_DASH = /[\u{2014}\u{2013}\u{2015}\u{2012}\u{2212}]/u;
/** A plain hyphen separates only with white space on a side, or doubled. */
const HYPHEN_DASH = /\s-+\s*|-+\s+|--+/;

/**
 * Splits a type line at its dash. "Assembly-Worker" and "Power-Plant" stay whole, because their
 * hyphen has no space beside it.
 */
function splitAtDash(line: string): [string, string | null] {
  const long = LONG_DASH.exec(line);
  const hyphen = HYPHEN_DASH.exec(line);
  const first = long && (!hyphen || long.index <= hyphen.index) ? long : hyphen;
  if (!first) return [line, null];
  return [line.slice(0, first.index), line.slice(first.index + first[0].length)];
}

/** "assembly-worker" to "Assembly-Worker", "URZA'S" to "Urza's". */
function titleCase(word: string): string {
  return word.toLowerCase().replace(/(^|-)([a-z])/g, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
}

function words(text: string): string[] {
  // Curly apostrophes become straight; stray dashes and punctuation around words are dropped.
  return text
    .replace(/[\u{2018}\u{2019}]/gu, "'")
    .split(/[\s,\u{2014}\u{2013}\u{2015}\u{2012}\u{2212}]+/u)
    .map((w) => w.replace(/^[-.;:]+|[-.;:]+$/g, ''))
    .filter((w) => w !== '');
}

function cardType(word: string): CardType | null {
  const lower = word.toLowerCase();
  return TYPE_ALIASES[lower] ?? (CARD_TYPES.has(lower) ? (lower as CardType) : null);
}

function subtypesFrom(list: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const word = (list[i] as string).toLowerCase();
    const next = list[i + 1]?.toLowerCase();
    const pair = TWO_WORD_SUBTYPES.find(([a, b]) => a === word && b === next);
    const subtype = pair ? titleCase(pair[0]) + ' ' + titleCase(pair[1]) : titleCase(word);
    if (pair) i++;
    if (!out.includes(subtype)) out.push(subtype);
  }
  return out;
}

/**
 * Reads a type line into supertypes, card types and subtypes (CR 205.1, 205.3b, 205.4a).
 *  - Everything after the dash is a subtype, one per word (two for "Time Lord").
 *  - Before the dash, each word is a supertype, a card type, or unknown.
 *  - With no dash at all, unrecognised words after the first card type are read as subtypes
 *    ("Creature Bird Witch"), since a missing dash is a common slip.
 *  - A two-faced line ("A // B") is read up to the "//": each face has its own card entry.
 *  - mainType (Cockatrice's own field) is used when the line names no card type.
 */
export function parseTypeLine(line: string, mainType?: string): TypeLine {
  const face = (line.split('//')[0] ?? '').trim();
  const [left, right] = splitAtDash(face);
  const result: TypeLine = { supertypes: [], types: [], subtypes: [], unknown: [] };
  const loose: string[] = [];

  for (const word of words(left)) {
    const lower = word.toLowerCase();
    const type = cardType(word);
    if (SUPERTYPES.has(lower)) {
      if (!result.supertypes.includes(lower as Supertype)) result.supertypes.push(lower as Supertype);
    } else if (type !== null) {
      if (!result.types.includes(type)) result.types.push(type);
    } else if (right === null && result.types.length > 0) {
      loose.push(word);
    } else {
      result.unknown.push(word);
    }
  }
  result.subtypes = subtypesFrom([...loose, ...(right === null ? [] : words(right))]);

  if (result.types.length === 0 && mainType !== undefined) {
    for (const word of words(mainType)) {
      const type = cardType(word);
      if (type !== null && !result.types.includes(type)) result.types.push(type);
    }
  }
  return result;
}

/** One side of a P/T box, or a loyalty box: "3", "-1", "*", "1+*", "*+1", "2-*", "X". */
function parseStat(text: string): StatValue | null {
  const s = text.replace(/\s+/g, '').replace(/\u{2212}/gu, '-').toUpperCase();
  if (s === '') return null;
  if (/^[+-]?\d+$/.test(s)) return { n: Number(s), star: false };
  if (s === '*' || s === 'X') return { n: 0, star: true };
  // A fixed part with a star after or before it.
  let m = /^([+-]?\d+)[+-][*X]$/.exec(s);
  if (m) return { n: Number(m[1]), star: true };
  m = /^[*X]([+-]\d+)$/.exec(s);
  if (m) return { n: Number(m[1]), star: true };
  return null;
}

/**
 * Reads a printed power/toughness box (CR 208.1, 208.2): "2/3", "* / 1+*", " 0 / 4 ", "-1/2".
 * null when the text is missing, empty or not a P/T. A star (or X) sets star and leaves the
 * fixed part in n, which is the whole value until an ability defines the star (CR 208.2a).
 */
export function parsePT(text: string | undefined | null): { power: StatValue; toughness: StatValue } | null {
  if (text === undefined || text === null) return null;
  const parts = text.split('/');
  if (parts.length !== 2) return null;
  const power = parseStat(parts[0] as string);
  const toughness = parseStat(parts[1] as string);
  return power && toughness ? { power, toughness } : null;
}

/** Reads a printed loyalty (CR 209.1): "4", or "X" or "*" (star). null when missing or unreadable. */
export function parseLoyalty(text: string | undefined | null): StatValue | null {
  if (text === undefined || text === null) return null;
  const stat = parseStat(text);
  return stat && stat.n >= 0 ? stat : null;
}
