// The card database as the editor shows it: every card of the player's folder once, with what the
// columns, the search and the filters need worked out a single time, and each sort order kept once
// it has been asked for.
//
// The column set, what each column sorts by and the P/T comparison follow Cockatrice
// (https://github.com/Cockatrice/Cockatrice), licensed GPL-2.0:
//   libcockatrice_models/libcockatrice/models/database/card_database_model.cpp
//   libcockatrice_models/libcockatrice/models/database/card_database_display_model.cpp
import type { CardRef } from '@proxytable/shared';
import type { CardIndex, IndexCard } from '../../data/cardIndex.js';

/** Cockatrice's database columns, in its order. */
export const DB_COLUMNS = ['Name', 'Sets', 'Mana cost', 'P/T', 'Card type', 'Color(s)'] as const;
export type DbColumn = (typeof DB_COLUMNS)[number];

/** The separator between a type line's types and its subtypes. */
const TYPE_SEPARATOR = /\s[\u{2014}-]\s/u;

export interface DbCard {
  card: IndexCard;
  name: string;
  nameLower: string;
  textLower: string;
  /** The colours as Cockatrice writes them: "WU", empty for colourless. */
  colors: string;
  colorIdentity: string;
  /** Mana value as a whole number. */
  cmc: number;
  /** Set codes, sorted, each once. */
  setCodes: string[];
  /** The Sets column: the codes joined with ", ". */
  sets: string;
  /** The type line before and after the dash. */
  mainTypes: string;
  subTypes: string;
}

function toDbCard(card: IndexCard): DbCard {
  const setCodes = [...new Set(card.printings.map((p) => p.set.trim()).filter((s) => s !== ''))].sort();
  const at = card.typeLine.search(TYPE_SEPARATOR);
  return {
    card,
    name: card.name,
    nameLower: card.name.toLowerCase(),
    textLower: card.text.toLowerCase(),
    colors: card.colors.join(''),
    colorIdentity: card.colorIdentity.join(''),
    cmc: Math.trunc(Number.isFinite(card.cmc) ? card.cmc : 0),
    setCodes,
    sets: setCodes.join(', '),
    mainTypes: at < 0 ? card.typeLine : card.typeLine.slice(0, at),
    subTypes: at < 0 ? '' : card.typeLine.slice(at).replace(TYPE_SEPARATOR, ''),
  };
}

/** The printing a card is added with: its first one (custom cards have one; Cockatrice would ask its set order). */
export function preferredRef(card: IndexCard): CardRef {
  const printing = card.printings.find((p) => p.set.trim() !== '');
  return { name: card.name, set: printing?.set ?? '', num: printing?.num ?? '' };
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Cockatrice's lessThanNumerically for one side of a P/T, as a comparison: numbers by value, then text. */
export function compareNumerically(left: string, right: string): number {
  if (left === right) return 0;
  const l = Number(left);
  const r = Number(right);
  const lOk = left.trim() !== '' && Number.isFinite(l);
  const rOk = right.trim() !== '' && Number.isFinite(r);
  if (lOk && rOk) return l - r;
  const lDigits = /^\d+/.exec(left)?.[0];
  const rDigits = /^\d+/.exec(right)?.[0];
  if (lDigits !== undefined && rDigits !== undefined) {
    if (Number(lDigits) !== Number(rDigits)) return Number(lDigits) - Number(rDigits);
    return collator.compare(left.slice(lDigits.length), right.slice(rDigits.length));
  }
  // The side that reads as a number sorts first.
  if (lDigits !== undefined) return -1;
  if (rDigits !== undefined) return 1;
  return collator.compare(left, right);
}

/** P/T against P/T: power first, then toughness, when both have exactly one slash; otherwise as text. */
export function comparePt(left: string, right: string): number {
  const l = left.split('/');
  const r = right.split('/');
  if (l.length === 2 && r.length === 2) {
    return compareNumerically(l[0] ?? '', r[0] ?? '') || compareNumerically(l[1] ?? '', r[1] ?? '');
  }
  return collator.compare(left, right);
}

/** What a column sorts by. Mana cost goes by mana value first, as Cockatrice's sort key does. */
function comparer(column: DbColumn): (a: DbCard, b: DbCard) => number {
  switch (column) {
    case 'Name':
      return (a, b) => collator.compare(a.name, b.name);
    case 'Sets':
      return (a, b) => collator.compare(a.sets, b.sets);
    case 'Mana cost':
      return (a, b) => a.cmc - b.cmc || collator.compare(a.card.manaCost, b.card.manaCost);
    case 'P/T':
      return (a, b) => comparePt(a.card.pt ?? '', b.card.pt ?? '');
    case 'Card type':
      return (a, b) => collator.compare(a.card.typeLine, b.card.typeLine);
    case 'Color(s)':
      return (a, b) => collator.compare(a.colors, b.colors);
  }
}

export interface DbSort {
  column: DbColumn;
  descending: boolean;
}

export class CardDb {
  readonly cards: DbCard[];
  private readonly byCard = new Map<IndexCard, DbCard>();
  private readonly orders = new Map<DbColumn, DbCard[]>();
  private readonly memo = new Map<string, [string, number][]>();

  constructor(index: Pick<CardIndex, 'byName' | 'bySetNum'>) {
    const seen = new Set<IndexCard>();
    const cards: DbCard[] = [];
    // Every card once: a real card shadowed by a custom card of the same name is still found by its printing.
    for (const source of [index.byName.values(), index.bySetNum.values()]) {
      for (const card of source) {
        if (seen.has(card)) continue;
        seen.add(card);
        const row = toDbCard(card);
        cards.push(row);
        this.byCard.set(card, row);
      }
    }
    // Names sort once. Plain names compare as lower-case text, which is many times faster than the
    // collator and gives the same order; a name with a digit or an accent goes through the collator.
    const plain = (c: DbCard): boolean => /^[\x20-\x2f\x3a-\x7e]*$/.test(c.name);
    cards.sort((a, b) => (plain(a) && plain(b) ? (a.nameLower < b.nameLower ? -1 : a.nameLower > b.nameLower ? 1 : 0) || collator.compare(a.name, b.name) : collator.compare(a.name, b.name)));
    this.cards = cards;
    this.orders.set('Name', cards);
  }

  rowOf(card: IndexCard): DbCard | undefined {
    return this.byCard.get(card);
  }

  /** Every card in a column's ascending order (kept after the first call). Equal values stay in name order. */
  private ordered(column: DbColumn): DbCard[] {
    let order = this.orders.get(column);
    if (!order) {
      order = [...this.cards].sort(comparer(column));
      this.orders.set(column, order);
    }
    return order;
  }

  /** The cards a filter accepts, in the asked order. One pass over the database, no sorting. */
  search(accept: ((card: DbCard) => boolean) | null, sort: DbSort = { column: 'Name', descending: false }): DbCard[] {
    const order = this.ordered(sort.column);
    const out: DbCard[] = [];
    if (sort.descending) {
      for (let i = order.length - 1; i >= 0; i--) {
        const card = order[i] as DbCard;
        if (!accept || accept(card)) out.push(card);
      }
    } else {
      for (const card of order) if (!accept || accept(card)) out.push(card);
    }
    return out;
  }

  private tally(key: string, valuesOf: (card: DbCard) => readonly string[]): [string, number][] {
    let value = this.memo.get(key);
    if (!value) {
      const counts = new Map<string, number>();
      for (const card of this.cards) for (const v of new Set(valuesOf(card))) counts.set(v, (counts.get(v) ?? 0) + 1);
      value = [...counts].sort((a, b) => collator.compare(a[0], b[0]));
      this.memo.set(key, value);
    }
    return value;
  }

  /** Every word left of the dash in a type line, with the number of cards that have it. */
  mainTypeCounts(): [string, number][] {
    return this.tally('main', (c) => c.mainTypes.split(' ').filter(Boolean));
  }
  subTypeCounts(): [string, number][] {
    return this.tally('sub', (c) => c.subTypes.split(' ').filter(Boolean));
  }
  setCounts(): [string, number][] {
    return this.tally('sets', (c) => c.setCodes);
  }
}
