// A card's color identity, as Commander uses it. Pure and browser-safe.
import type { Color } from './manaCost.js';
import type { Card } from './types.js';

const ORDER: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

/**
 * The database's `coloridentity`, joined with the card's colors and the mana symbols of its cost
 * and rules text (hand-written sets often leave the field out). Reminder text does not count.
 */
export function colorIdentityOf(card: Card): Color[] {
  const found = new Set<string>();
  const take = (letters: string): void => {
    for (const ch of letters.toUpperCase()) found.add(ch);
  };
  take(card.colorIdentity.join(''));
  take(card.colors.join(''));
  take((card.manaCost.match(/[WUBRG]/gi) ?? []).join(''));
  const text = card.text.replace(/\([^()]*\)/g, ' ');
  for (const m of text.matchAll(/\{([WUBRG0-9P/]+)\}/gi)) take(m[1] ?? '');
  return ORDER.filter((c) => found.has(c));
}
