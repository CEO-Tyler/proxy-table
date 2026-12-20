// Conditions: an intervening "if" (CR 603.4) and "as long as" (CR 611.3a).
import type { Comparison, ConditionIR } from '../../ir.js';
import type { P } from './kit.js';
import { alt, lit, map, number, seq, word } from './kit.js';
import { filterPhrase } from './filter.js';

const atLeast: P<[Comparison, number]> = alt(
  map(seq(number, lit('or more')), ([n]) => ['>=', n] as [Comparison, number]),
  map(seq(lit('at least'), number), ([, n]) => ['>=', n] as [Comparison, number]),
  map(seq(number, lit('or fewer')), ([n]) => ['<=', n] as [Comparison, number]),
);

/** The condition itself, after "if" or "as long as". */
export const condition: P<ConditionIR> = alt<P<ConditionIR>[]>(
  map(seq(lit('you control'), atLeast, filterPhrase), ([, n, f]) => ({ c: 'controls' as const, filter: f.f, n })),
  map(seq(lit('you control no'), filterPhrase), ([, f]) => ({ c: 'not' as const, cond: { c: 'controls' as const, filter: f.f } })),
  map(seq(lit('you control'), word('a', 'an', 'another'), filterPhrase), ([, , f]) => ({ c: 'controls' as const, filter: f.f })),
  map(seq(lit('you control'), filterPhrase), ([, f]) => (f.plural ? null : { c: 'controls' as const, filter: f.f })),
  map(lit("it's your turn"), () => ({ c: 'yourTurn' as const })),
  map(lit('it is your turn'), () => ({ c: 'yourTurn' as const })),
  map(lit("it's not your turn"), () => ({ c: 'not' as const, cond: { c: 'yourTurn' as const } })),
  map(lit('it is not your turn'), () => ({ c: 'not' as const, cond: { c: 'yourTurn' as const } })),
  map(seq(lit('you have'), number, lit('or more life')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '>=' as const, b: n })),
  map(seq(lit('you have'), number, lit('or less life')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '<=' as const, b: n })),
  map(seq(lit('your life total is'), number, lit('or greater')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '>=' as const, b: n })),
  map(seq(lit('your life total is'), number, lit('or less')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '<=' as const, b: n })),
);

/** "if <condition>" or "as long as <condition>". */
export const ifCond: P<ConditionIR> = map(seq(word('if'), condition), ([, c]) => c);
export const asLongAs: P<ConditionIR> = map(seq(lit('as long as'), condition), ([, c]) => c);
