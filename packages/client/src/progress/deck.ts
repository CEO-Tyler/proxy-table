// Boils the equipped deck down to what the challenge board deals from.
import type { CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import type { CardKind, DeckProfile } from './challenges.js';
import { MANA, type Mana } from './stats.js';

const KINDS: readonly CardKind[] = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'];

export function profileOf(name: string, cards: readonly CardRef[], index: CardIndex): DeckProfile {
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
