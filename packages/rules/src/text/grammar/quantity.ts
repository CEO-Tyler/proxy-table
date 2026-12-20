// Quantities: "two", "X", "a", "that many", "for each creature you control", "equal to ~'s power"
// (CR 107.1, 107.3, 608.2h).
import type { Quantity, Ref } from '../../ir.js';
import type { P } from './kit.js';
import { alt, lit, map, number, opt, seq, word } from './kit.js';
import { filterPhrase } from './filter.js';

/** A plain amount: a number, a number word, or X. */
export const amount: P<Quantity> = alt<P<Quantity>[]>(
  number,
  map(word('x'), () => ({ x: true as const })),
);

/** How many objects a determiner names: "a", "an", "one", "two", "X". */
export const count: P<Quantity> = alt<P<Quantity>[]>(map(word('a', 'an'), () => 1), amount);

/** Whose stat: "~'s", "its", "that creature's". */
const statOwner: P<Ref> = alt<P<Ref>[]>(
  map(lit("~ 's"), () => ({ t: 'self' as const })),
  map(word('its'), () => ({ t: 'it' as const })),
  map(lit("that creature's"), () => ({ t: 'it' as const })),
);

const stat: P<'power' | 'toughness' | 'manaValue'> = alt(
  map(word('power'), () => 'power' as const),
  map(word('toughness'), () => 'toughness' as const),
  map(lit('mana value'), () => 'manaValue' as const),
);

/** "equal to ~'s power", "equal to the number of Soldiers you control", "equal to your life total". */
export const equalTo: P<Quantity> = alt<P<Quantity>[]>(
  map(seq(lit('equal to'), statOwner, stat), ([, of, s]) => ({ stat: s, of })),
  map(seq(lit('equal to the number of'), filterPhrase), ([, f]) => ({ count: f.f })),
  map(lit('equal to your life total'), () => ({ lifeOf: 'you' as const })),
);

/** "for each artifact you control": a count that multiplies the amount before it. */
export const forEach: P<Quantity> = map(seq(lit('for each'), filterPhrase), ([, f]) => ({ count: f.f }));

/** "that many", "that much": the amount the trigger or previous instruction carried. */
export const thatMany: P<Quantity> = map(seq(word('that'), word('many', 'much')), () => ({ bound: 'amount' }));

/**
 * An amount and an optional "for each" after it: "a +1/+1 counter ... for each" is
 * {count} when the amount is 1. Any other amount with "for each" is refused (no product in the IR).
 */
export function withForEach(base: Quantity, each: Quantity | undefined): Quantity | null {
  if (each === undefined) return base;
  return base === 1 ? each : null;
}

export const optForEach = opt(forEach);
