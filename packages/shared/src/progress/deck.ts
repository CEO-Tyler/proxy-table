// Boils the equipped deck down to what the challenge board deals from.
import type { CardRef } from '../protocol.js';
import type { CardKind, DeckProfile } from './challenges.js';
import { MANA, type Mana } from './stats.js';

/** The part of a card index used here: the client's whole one, or the server's card data of a seat. */
export interface DeckCards {
  byName: { get(name: string): { colorIdentity: readonly string[]; typeLine: string } | undefined };
}

const KINDS: readonly CardKind[] = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'];

export function profileOf(name: string, cards: readonly CardRef[], index: DeckCards): DeckProfile {
  const names = new Set<string>();
  const colors = new Set<Mana>();
  const types: DeckProfile['types'] = {};
  for (const ref of cards) {
    const card = index.byName.get(ref.name);
    if (!card) continue;
    for (const c of card.colorIdentity) if ((MANA as readonly string[]).includes(c)) colors.add(c as Mana);
    const type = card.typeLine.toLowerCase();
    for (const kind of KINDS) if (type.includes(kind)) types[kind] = (types[kind] ?? 0) + 1;
    if (!type.includes('land')) names.add(ref.name);
  }
  return { name, cards: [...names], colors: colors.size ? [...colors] : ['C'], types };
}
