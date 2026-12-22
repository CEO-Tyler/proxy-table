// Bringing a deck in from outside: a .cod or text file, or a pasted list. The names are matched to
// the player's card database; a name that is not there is reported with the closest names, and the
// card stays in the deck under the name it came with until the player picks one.
import { COMMANDER_ZONE_NAME, deckToPlainText, deckToSectionText, nameBook, normaliseCardName, parseCod, parseDeckText, writeCod, type DeckEntry, type DeckList, type NameBook } from '@proxytable/shared';
import type { CardIndex } from '../../data/cardIndex.js';
import { storedToDeckList, type StoredDeck } from '../../data/myDecks.js';

export interface Unmatched {
  entry: DeckEntry;
  suggestions: string[];
}

export interface Imported {
  deck: DeckList;
  unmatched: Unmatched[];
}

/** A file or pasted text as a deck list: a .cod when it looks like one, a text list otherwise. Null when there is no deck in it. */
export function readDeckText(text: string, fallbackName = ''): DeckList | null {
  if (/<cockatrice_deck[\s>]/.test(text)) {
    try {
      const deck = parseCod(text);
      return deck.name === '' ? { ...deck, name: fallbackName } : deck;
    } catch {
      return null;
    }
  }
  const parsed = parseDeckText(text, normaliseCardName);
  if (!parsed || parsed.entries.length === 0) return null;
  const deck: DeckList = {
    name: parsed.name !== '' ? parsed.name : fallbackName,
    format: parsed.entries.some((e) => e.zone === 'commander') ? 'commander' : '',
    entries: parsed.entries.map((e) => {
      const entry: DeckEntry = { name: e.name, set: e.set, num: e.num, count: e.count, zone: e.zone };
      if (e.zone === 'commander') entry.customZone = COMMANDER_ZONE_NAME;
      return entry;
    }),
  };
  if (parsed.comments !== '') deck.comments = parsed.comments;
  return deck;
}

/** The file name without its extension, for a deck that carries no name. */
export const nameFromFile = (fileName: string): string => fileName.replace(/\.[^.]+$/, '').trim();

type Lookup = Pick<CardIndex, 'findCard' | 'byName'>;

/** Matches every card of a list to the database. A loosely written name takes the database's spelling; a name with no match is listed with suggestions. */
export function matchCards(deck: DeckList, index: Lookup, book: NameBook): Imported {
  const unmatched: Unmatched[] = [];
  const merged = new Map<string, DeckEntry>();
  for (const original of deck.entries) {
    let entry = original;
    const card = index.findCard({ name: entry.name, set: entry.set, num: entry.num }) ?? index.byName.get(entry.name);
    if (!card) {
      const found = book.find(entry.name);
      if (found !== undefined) entry = { ...entry, name: found };
      else unmatched.push({ entry, suggestions: book.suggest(entry.name) });
    } else if (card.name !== entry.name && index.byName.get(card.name) === card) entry = { ...entry, name: card.name };
    const key = [entry.zone, entry.customZone ?? '', entry.name, entry.set, entry.num].join('\x01');
    const known = merged.get(key);
    if (known) known.count += entry.count;
    else merged.set(key, { ...entry });
  }
  return { deck: { ...deck, entries: [...merged.values()] }, unmatched };
}

let bookFor: WeakMap<object, NameBook> | null = null;
/** The name book of an index, made once. */
export function bookOf(index: Pick<CardIndex, 'byName'>): NameBook {
  bookFor ??= new WeakMap();
  let book = bookFor.get(index);
  if (!book) {
    book = nameBook([...index.byName.keys()]);
    bookFor.set(index, book);
  }
  return book;
}

// ---- out ----------------------------------------------------------------------------------------

export const TEXT_FORMATS = ['Annotated', 'Annotated (No set info)', 'Not Annotated', 'Not Annotated (No set info)', 'With sections (Commander, Deck, Sideboard)'] as const;
export type TextFormat = (typeof TEXT_FORMATS)[number];

/** The deck as text, in one of Cockatrice's four clipboard formats or with section headings. */
export function deckAsText(deck: StoredDeck, format: TextFormat, mainTypeOf: (name: string) => string | undefined): string {
  const list = storedToDeckList(deck);
  if (format === 'With sections (Commander, Deck, Sideboard)') return deckToSectionText(list, { addSetNameAndNumber: true });
  return deckToPlainText(list, { addComments: format.startsWith('Annotated'), addSetNameAndNumber: !format.endsWith('(No set info)'), mainTypeOf });
}

/** The deck as a .cod file's text. The maybeboard goes too: Cockatrice reads it. */
export function deckAsCod(deck: StoredDeck): string {
  return writeCod(storedToDeckList(deck));
}
