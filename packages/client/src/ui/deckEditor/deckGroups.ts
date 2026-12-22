// How the deck list is laid out: zones, groups inside a zone, and the order of cards in a group.
//
// The groupings, their names and the sort rules follow Cockatrice
// (https://github.com/Cockatrice/Cockatrice), licensed GPL-2.0:
//   libcockatrice_models/libcockatrice/models/deck_list/deck_list_model.cpp (group criteria and group names)
//   libcockatrice_models/libcockatrice/models/deck_list/deck_list_sort_filter_proxy_model.cpp (the order)
//   cockatrice/src/interface/widgets/visual_deck_editor/visual_deck_editor_widget.cpp (the sort criteria of the picture view)
import type { Card, DeckEntry, DeckZone } from '@proxytable/shared';

export const GROUP_BYS = ['Main Type', 'Mana Cost', 'Colors'] as const;
export type GroupBy = (typeof GROUP_BYS)[number];

/** The criteria cards are sorted by inside a group, in the order of Cockatrice's default. */
export const SORT_KEYS = ['Colors', 'Mana Cost', 'Name', 'Main Type'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type FindCard = (entry: DeckEntry) => Card | undefined;

export interface DeckRow {
  entry: DeckEntry;
  card: Card | undefined;
}
export interface DeckGroup {
  name: string;
  /** Every copy. */
  count: number;
  rows: DeckRow[];
}
export interface DeckSection {
  zone: DeckZone;
  /** The name of a zone of the deck's own nested in the zone, if this section is one. */
  customZone?: string;
  title: string;
  count: number;
  groups: DeckGroup[];
}

const ZONE_ORDER: DeckZone[] = ['main', 'side', 'maybe', 'tokens'];
const ZONE_TITLE: Record<DeckZone, string> = { main: 'Maindeck', side: 'Sideboard', maybe: 'Maybeboard', tokens: 'Tokens', commander: 'Commander' };

/** The group a card falls in. A card the database does not have is "unknown". */
export function groupName(card: Card | undefined, by: GroupBy): string {
  if (!card) return 'unknown';
  if (by === 'Main Type') return card.mainType.trim() === '' ? 'unknown' : card.mainType;
  if (by === 'Mana Cost') return String(Math.trunc(card.cmc));
  return card.colors.length === 0 ? 'Colorless' : card.colors.join('');
}

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function sortValue(row: DeckRow, key: SortKey): string | number {
  const card = row.card;
  if (key === 'Name') return row.entry.name;
  if (!card) return key === 'Mana Cost' ? 0 : '';
  if (key === 'Mana Cost') return Math.trunc(card.cmc);
  if (key === 'Colors') return card.colors.join('');
  return card.mainType;
}

/** Compares two rows by the criteria in turn. */
export function compareRows(a: DeckRow, b: DeckRow, keys: readonly SortKey[]): number {
  for (const key of keys) {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    const diff = typeof x === 'number' && typeof y === 'number' ? x - y : byCodePoint(String(x), String(y));
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * The deck as the list shows it: the zones in Cockatrice's order, each split in groups, the groups
 * in name order (mana values by number), the cards by the sort criteria. A zone of the deck's own
 * (Commander) comes after its parent zone's groups, not grouped. Empty zones are left out.
 */
export function groupDeck(entries: readonly DeckEntry[], findCard: FindCard, by: GroupBy, sort: readonly SortKey[] = ['Name']): DeckSection[] {
  const sections: DeckSection[] = [];
  for (const zone of ZONE_ORDER) {
    const inZone = entries.filter((e) => (e.zone === zone || (zone === 'main' && e.zone === 'commander')) && e.count > 0);
    if (inZone.length === 0) continue;
    const plain = inZone.filter((e) => e.customZone === undefined && e.zone !== 'commander');
    const groups = new Map<string, DeckRow[]>();
    for (const entry of plain) {
      const row: DeckRow = { entry, card: findCard(entry) };
      const name = groupName(row.card, by);
      const list = groups.get(name);
      if (list) list.push(row);
      else groups.set(name, [row]);
    }
    const names = [...groups.keys()].sort(by === 'Mana Cost' ? (a, b) => (Number(a) || 0) - (Number(b) || 0) || byCodePoint(a, b) : byCodePoint);
    const total = (rows: readonly DeckRow[]): number => rows.reduce((sum, r) => sum + r.entry.count, 0);
    const made: DeckGroup[] = names.map((name) => {
      const rows = (groups.get(name) ?? []).sort((a, b) => compareRows(a, b, sort) || byCodePoint(a.entry.name, b.entry.name));
      return { name, count: total(rows), rows };
    });
    if (made.length > 0) {
      sections.push({ zone, title: ZONE_TITLE[zone], count: inZone.reduce((sum, e) => sum + e.count, 0), groups: made });
    }
    const customNames = [...new Set(inZone.filter((e) => e.customZone !== undefined || e.zone === 'commander').map((e) => e.customZone ?? 'Commander'))];
    for (const customZone of customNames) {
      const rows = inZone.filter((e) => (e.customZone ?? (e.zone === 'commander' ? 'Commander' : undefined)) === customZone).map((entry) => ({ entry, card: findCard(entry) }));
      const first = rows[0];
      if (!first) continue;
      sections.push({ zone: first.entry.zone, customZone, title: customZone, count: total(rows), groups: [{ name: '', count: total(rows), rows }] });
    }
  }
  return sections;
}
