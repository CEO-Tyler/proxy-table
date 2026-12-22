// Deck lists as plain text: reading a pasted or saved list and writing one, as Cockatrice does.
//
// Ported from Cockatrice (https://github.com/Cockatrice/Cockatrice), licensed GPL-2.0:
//   libcockatrice_deck_list/libcockatrice/deck_list/deck_list_plain_text_parser.cpp (parseDeckText)
//   libcockatrice_card/libcockatrice/card/import/card_name_normalizer.cpp (normaliseCardName)
//   cockatrice/src/interface/deck_loader/deck_loader.cpp (deckToPlainText: saveToStream_Plain,
//     saveToStream_DeckHeader, saveToStream_DeckZone, saveToStream_DeckZoneCards)
// Added here, not in Cockatrice: the headings Commander, Maybeboard and Tokens (parseDeckText and
// deckToSectionText), and the name book that finds a card by a loosely written name and suggests
// close ones. Pure string logic, browser-safe.
import type { DeckEntry, DeckList, DeckZone } from './deck.js';

export interface TextEntry {
  name: string;
  set: string;
  num: string;
  count: number;
  zone: DeckZone;
  /** The line it came from, counted from 1. */
  line: number;
}

export interface ParsedDeckText {
  /** The deck name: the first comment line above the list, when there is one. */
  name: string;
  /** The other comment lines above the list. */
  comments: string;
  entries: TextEntry[];
}

/**
 * A card name as written in a list, tidied the way Cockatrice tidies it before looking the card up:
 * split cards get " // ", "(Transform)" and what follows it go, bracketed notes and set markers go,
 * and a few characters are evened out.
 */
export function normaliseCardName(cardNameString: string): string {
  let cardName = cardNameString;
  const reSplitCard = / ?\/\/ ?/;
  const reDoubleFacedMarker = / ?\(Transform\) ?/;
  if (reSplitCard.test(cardName)) cardName = cardName.split(reSplitCard).join(' // ');
  if (reDoubleFacedMarker.test(cardName)) cardName = (cardName.split(reDoubleFacedMarker)[0] ?? '').trim();
  cardName = cardName
    .replace(/ ?[\[{][^\]}]*[\]}] ?/g, '') // not nested
    .replace(/^\([^)]*\) ?/, '') // () are only matched at the start of the string
    .replace(/ ?\(\d*\) ?/g, '') // () are matched if containing digits
    .replace(/ ?\([\dA-Z]+\) *\d+$/, ''); // the set code in () and the collector number after
  return cardName
    .replace(/’/g, "'")
    .replace(/Æ/g, 'Ae')
    .replace(/æ/g, 'ae')
    .replace(/ ?[|/]+ ?/g, ' // ');
}

// Our own headings, on a line of their own. Cockatrice knows only the sideboard and deck ones.
const OWN_HEADINGS: readonly [RegExp, DeckZone][] = [
  [/^commanders?\s*:?$/i, 'commander'],
  [/^(?:maybe ?board|considering)\s*:?$/i, 'maybe'],
  [/^tokens?\s*:?$/i, 'tokens'],
];
const ownHeading = (line: string): DeckZone | null => OWN_HEADINGS.find(([pattern]) => pattern.test(line.trim()))?.[1] ?? null;

/** QString::simplified: trimmed, every run of white space one space. */
const simplified = (text: string): string => text.trim().replace(/\s+/g, ' ');

const MAX_AMOUNT = 9999;

/**
 * Reads a deck list as Cockatrice reads one. A card line is "Card Name", "3 Card Name",
 * "3x Card Name" or "3 Card Name (SET) 123"; comment lines above the list give the deck's name and
 * comments. The sideboard is the lines marked "SB:", or failing that what follows a line starting
 * with "Sideboard", or failing that what follows the one blank line in the list. A list that uses
 * the headings Commander, Maybeboard or Tokens (ours) is split by its headings instead.
 * normalise tidies each name; pass the identity to keep names as written.
 * Returns null for an empty text.
 */
export function parseDeckText(text: string, normalise: (name: string) => string = normaliseCardName): ParsedDeckText | null {
  const reCardLine = /^\s*[\p{L}\p{N}_\[({].*$/u;
  const reEmpty = /^\s*$/;
  const reComment = /[\p{L}\p{N}_\[({].*$/u;
  const reSBMark = /^\s*sb:\s*(.+)/i;
  const reSBComment = /^sideboard\b.*$/i;
  const reDeckComment = /^((main)?deck(list)?|mainboard)\b/i;
  // Advanced card parsing
  const reMultiplier = /^[xX(\[]*(\d+)[xX*)\]]* ?(.+)/;
  const reTabQuantity = /^\d+[xX]?$/;
  // Set code and collector number with attached symbols
  const reHyphenFormat = /\((\w{3,})\)\s+(\w{3,})-(\d+[^\w\s]*)/;
  const reRegularFormat = /\((\w{3,})\)\s+(\d+[^\w\s]*)/;

  const inputs = text
    .replace(/^\u{FEFF}/u, '')
    .trim()
    .split('\n')
    .map((line) => line.replace(/\r$/, ''));
  const maxLine = inputs.length;
  const indexOf = (pattern: RegExp, from = 0): number => {
    for (let i = Math.max(0, from); i < maxLine; i++) if (pattern.test(inputs[i] ?? '')) return i;
    return -1;
  };
  const lastIndexOf = (pattern: RegExp, from: number): number => {
    for (let i = Math.min(from, maxLine - 1); i >= 0; i--) if (pattern.test(inputs[i] ?? '')) return i;
    return -1;
  };

  // Start at the first empty line before the first card line
  let deckStart = indexOf(reCardLine);
  if (deckStart === -1) {
    if (indexOf(reComment) === -1) return null; // Input is empty
    deckStart = maxLine;
  } else {
    deckStart = lastIndexOf(reEmpty, deckStart);
    if (deckStart === -1) deckStart = 0;
  }

  // Ours: a list with our headings is split by headings, never by its blank lines.
  const byHeadings = inputs.some((line, i) => i >= deckStart && ownHeading(line) !== null);

  // find sideboard position, if marks are used this won't be needed
  let sbStart = -1;
  if (!byHeadings && indexOf(reSBMark, deckStart) === -1) {
    sbStart = indexOf(reSBComment, deckStart);
    if (sbStart === -1) {
      sbStart = indexOf(reEmpty, deckStart + 1);
      if (sbStart === -1) sbStart = maxLine;
      const nextCard = indexOf(reCardLine, sbStart + 1);
      if (indexOf(reEmpty, nextCard + 1) !== -1) sbStart = maxLine;
    }
  }

  const out: ParsedDeckText = { name: '', comments: '', entries: [] };
  let index = 0;

  // Parse name and comments
  while (index < deckStart) {
    const current = inputs[index++] ?? '';
    if (!reEmpty.test(current)) {
      out.name = (reComment.exec(current)?.[0] ?? '').trim();
      break;
    }
  }
  const comments: string[] = [];
  while (index < deckStart) {
    const current = inputs[index++] ?? '';
    if (!reEmpty.test(current)) comments.push((reComment.exec(current)?.[0] ?? '').trim());
  }
  out.comments = comments.join('\n');

  // Discard empty lines
  while (index < maxLine && reEmpty.test(inputs[index] ?? '')) ++index;

  // Discard line if it starts with deck or mainboard, all cards until the sideboard starts are in the mainboard
  if (index < maxLine && reDeckComment.test(inputs[index] ?? '')) ++index;

  const merged = new Map<string, TextEntry>();
  let headingZone: DeckZone = 'main';

  // Parse decklist
  for (; index < maxLine; ++index) {
    // check if line is a card
    const rawLine = reCardLine.exec(inputs[index] ?? '')?.[0];
    if (rawLine === undefined) continue;

    if (byHeadings) {
      const heading = ownHeading(rawLine) ?? (reSBComment.test(rawLine.trim()) ? 'side' : reDeckComment.test(rawLine.trim()) ? 'main' : null);
      if (heading !== null) {
        headingZone = heading;
        continue;
      }
    }

    let cardName = simplified(rawLine);
    let sideboard = false;
    let amount = 1;

    // Card names never contain tab characters, so a leading numeric field marks a tabular record
    // written by other deck tools ("2<tab>Card Name<tab>Set Name"). The first two columns are the
    // quantity and the card name; any further columns are discarded.
    let hasTabQuantity = false;
    const tabFields = rawLine.split('\t');
    let firstField = 0;
    while (firstField < tabFields.length && (tabFields[firstField] ?? '').trim() === '') ++firstField;
    if (firstField + 1 < tabFields.length) {
      const quantity = (tabFields[firstField] ?? '').trim();
      if (reTabQuantity.test(quantity)) {
        hasTabQuantity = true;
        amount = Number.parseInt(quantity, 10);
        cardName = simplified(tabFields[firstField + 1] ?? '');
      }
    }

    // Sideboard detection
    if (sbStart < 0) {
      const mark = reSBMark.exec(cardName);
      if (mark) {
        sideboard = true;
        cardName = mark[1] ?? '';
      }
    } else {
      if (index === sbStart) continue;
      sideboard = index > sbStart;
    }

    // Extract set code and collector number; a foil mark at the end of the name is dropped
    let setCode = '';
    let collectorNumber = '';
    if (/\*F\*$/i.test(cardName)) cardName = cardName.slice(0, -3);

    // Attempt to match the hyphen-separated format (PLST-2094)
    let match = reHyphenFormat.exec(cardName);
    if (match) {
      setCode = (match[2] ?? '').toUpperCase();
      collectorNumber = match[3] ?? '';
      cardName = cardName.slice(0, match.index).trim();
    } else {
      // Attempt to match the regular format (PLST) 2094
      match = reRegularFormat.exec(cardName);
      if (match) {
        setCode = (match[1] ?? '').toUpperCase();
        collectorNumber = match[2] ?? '';
        cardName = cardName.slice(0, match.index).trim();
      }
    }

    // check if a specific amount is mentioned
    if (!hasTabQuantity) {
      const multiplier = reMultiplier.exec(cardName);
      if (multiplier) {
        amount = Number.parseInt(multiplier[1] ?? '', 10);
        cardName = multiplier[2] ?? '';
      }
    }

    cardName = normalise(cardName).trim();
    if (cardName === '' || !Number.isFinite(amount) || amount <= 0) continue;
    amount = Math.min(amount, MAX_AMOUNT);

    const zone: DeckZone = sideboard ? 'side' : byHeadings ? headingZone : 'main';
    const key = [zone, cardName, setCode, collectorNumber].join('\x01');
    const known = merged.get(key);
    if (known) known.count = Math.min(MAX_AMOUNT, known.count + amount);
    else {
      const entry: TextEntry = { name: cardName, set: setCode, num: collectorNumber, count: amount, zone, line: index + 1 };
      merged.set(key, entry);
      out.entries.push(entry);
    }
  }
  return out;
}

// ---- writing ------------------------------------------------------------------------------------

export interface PlainTextOptions {
  /** Cockatrice's "annotated": the name and comments on top, a count line per zone and card type, "SB: " before sideboard cards. */
  addComments: boolean;
  /** Add "(SET) number" after each card that has them. */
  addSetNameAndNumber: boolean;
  /** A card's main type ("Creature"), for the annotated groups. Cards it does not know go under "unknown". */
  mainTypeOf?: (name: string) => string | undefined;
}

const BOARD_TEXT: readonly [DeckZone, string][] = [
  ['main', 'Maindeck'],
  ['side', 'Sideboard'],
  ['tokens', 'Tokens'],
  ['maybe', 'Maybeboard'],
];
const boardOf = (entry: DeckEntry): DeckZone => (entry.zone === 'commander' ? 'main' : entry.zone);
const nestedIn = (entry: DeckEntry): string | undefined => (entry.zone === 'commander' ? (entry.customZone ?? 'Commander') : entry.customZone);

/**
 * A deck as Cockatrice copies it to the clipboard: the main deck first, then the other zones, each
 * followed by a blank line; a zone's cards grouped by main type, and the deck's own zones (Commander)
 * after their board's cards.
 */
export function deckToPlainText(deck: Pick<DeckList, 'name' | 'comments' | 'entries'>, options: PlainTextOptions): string {
  const { addComments, addSetNameAndNumber } = options;
  let out = '';
  if (addComments) {
    if (deck.name !== '') out += '// ' + deck.name + '\n\n';
    const comments = deck.comments ?? '';
    if (comments !== '') {
      for (const row of comments.split(/\r\n|\n|\r/)) out += '// ' + row + '\n';
      out += '\n';
    }
  }
  const writeZone = (visibleName: string, cards: readonly DeckEntry[], board: DeckZone, nested: readonly [string, DeckEntry[]][]): void => {
    // group cards by card type and count the subtotals
    const byType = new Map<string, DeckEntry[]>();
    let cardTotal = 0;
    for (const card of cards) {
      const type = options.mainTypeOf?.(card.name) ?? 'unknown';
      byType.set(type, [...(byType.get(type) ?? []), card]);
      cardTotal += card.count;
    }
    if (addComments) out += '// ' + cardTotal + ' ' + visibleName + '\n';
    for (const type of [...byType.keys()].sort()) {
      const group = byType.get(type) ?? [];
      if (addComments) out += '// ' + group.reduce((sum, card) => sum + card.count, 0) + ' ' + type + '\n';
      for (const card of group) {
        if (board === 'side' && addComments) out += 'SB: ';
        out += card.count + ' ' + card.name;
        if (addSetNameAndNumber) {
          if (card.set !== '') out += ' (' + card.set + ')';
          if (card.num !== '') out += ' ' + card.num;
        }
        out += '\n';
      }
      if (addComments) out += '\n';
    }
    // Nested sub-zones come last, after the parent's own header and cards.
    for (const [name, inside] of nested) writeZone(name, inside, board, []);
  };
  for (const [board, visibleName] of BOARD_TEXT) {
    const inBoard = deck.entries.filter((e) => boardOf(e) === board && e.count >= 1);
    if (inBoard.length === 0) continue;
    const names = [...new Set(inBoard.flatMap((e) => nestedIn(e) ?? []))];
    writeZone(
      visibleName,
      inBoard.filter((e) => nestedIn(e) === undefined),
      board,
      names.map((name) => [name, inBoard.filter((e) => nestedIn(e) === name)]),
    );
    out += '\n'; // end of zone
  }
  return out;
}

const SECTIONS: readonly [DeckZone, string][] = [
  ['commander', 'Commander'],
  ['main', 'Deck'],
  ['side', 'Sideboard'],
  ['maybe', 'Maybeboard'],
  ['tokens', 'Tokens'],
];

/** Ours: a deck under the headings Commander, Deck, Sideboard, Maybeboard and Tokens, which parseDeckText reads back and deck sites understand. */
export function deckToSectionText(deck: Pick<DeckList, 'entries'>, options: { addSetNameAndNumber?: boolean } = {}): string {
  const line = (e: DeckEntry): string => {
    const printing = options.addSetNameAndNumber && e.set !== '' ? ' (' + e.set + ')' + (e.num !== '' ? ' ' + e.num : '') : '';
    return e.count + ' ' + e.name.trim() + printing;
  };
  const blocks: string[] = [];
  for (const [zone, title] of SECTIONS) {
    const entries = deck.entries.filter((e) => e.zone === zone && e.count >= 1);
    if (entries.length > 0) blocks.push([title, ...entries.map(line)].join('\n'));
  }
  return blocks.join('\n\n') + (blocks.length > 0 ? '\n' : '');
}

// ---- matching names (ours) ----------------------------------------------------------------------

/**
 * A name as people type it: lower case, accents dropped, every run of punctuation or spaces one
 * space. "Buzzer Beater_ Final" and "buzzer beater: final" come out the same.
 */
export function looseName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u{300}-\u{36f}]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Edit distance between two strings, or more than limit when it is larger than limit. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      const value = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
      current.push(value);
      if (value < best) best = value;
    }
    if (best > limit) return limit + 1;
    previous = current;
  }
  return previous[b.length] ?? limit + 1;
}

/** A list of names prepared once for lookups by loose spelling and for close suggestions. */
export interface NameBook {
  /** The exact name for a name written any way looseName evens out; undefined when unknown. */
  find(name: string): string | undefined;
  /** Up to max names closest to an unknown one, best first. */
  suggest(name: string, max?: number): string[];
}

export function nameBook(names: Iterable<string>): NameBook {
  const exact = new Set<string>();
  const byLoose = new Map<string, string>();
  const loose: [string, string][] = [];
  const halves: [string, string][] = [];
  for (const name of names) {
    exact.add(name);
    const key = looseName(name);
    if (key === '') continue;
    if (!byLoose.has(key)) {
      byLoose.set(key, name);
      loose.push([key, name]);
    }
    if (name.includes(' // ')) for (const half of name.split(' // ')) halves.push([looseName(half), name]);
  }
  // Either face of a two-part name finds the card ("Twin Paths" for "Twin Paths // Broken Vow"),
  // unless a card of its own has that name.
  for (const [key, name] of halves) if (key !== '' && !byLoose.has(key)) byLoose.set(key, name);
  return {
    find(name) {
      if (exact.has(name)) return name;
      return byLoose.get(looseName(name)) ?? byLoose.get(looseName(name.split(/\s*\/{1,2}\s*/)[0] ?? ''));
    },
    suggest(name, max = 3) {
      const wanted = looseName(name);
      if (wanted === '') return [];
      const limit = Math.max(2, Math.floor(wanted.length / 3));
      const scored: [number, string][] = [];
      for (const [key, original] of loose) {
        let score: number;
        if (key.startsWith(wanted) || wanted.startsWith(key)) score = 0.5 + Math.abs(key.length - wanted.length) / 100;
        else if (wanted.length >= 4 && key.includes(wanted)) score = 1 + Math.abs(key.length - wanted.length) / 100;
        else {
          if (Math.abs(key.length - wanted.length) > limit) continue;
          score = distance(wanted, key, limit);
          if (score > limit) continue;
        }
        scored.push([score, original]);
      }
      scored.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'en'));
      return scored.slice(0, max).map(([, original]) => original);
    },
  };
}
