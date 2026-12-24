// What a player's cards wear (borders, auras, entrances, attacks), as the server keeps it for the
// length of a room. It comes from the player's own app; only its shape and the item ids are checked.
import { CARD_KINDS, itemEntry, type CardRef, type Look } from '@proxytable/shared';

/** The looks of the named cards of a deck; anything else in `raw` is left out, never refused. */
export function parseLooks(raw: unknown, cards: readonly CardRef[]): Record<string, Look> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const given = raw as Record<string, unknown>;
  const out: [string, Look][] = [];
  for (const name of new Set(cards.map((c) => c.name))) {
    const look: unknown = Object.hasOwn(given, name) ? given[name] : undefined;
    if (typeof look !== 'object' || look === null) continue;
    const kept: Look = {};
    for (const kind of CARD_KINDS) {
      const id = (look as Record<string, unknown>)[kind];
      if (typeof id === 'string' && itemEntry(id)?.category === kind) kept[kind] = id;
    }
    if (Object.keys(kept).length) out.push([name, kept]);
  }
  return out.length ? Object.fromEntries(out) : undefined;
}
