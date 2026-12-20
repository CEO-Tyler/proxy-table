// Durations of one-shot continuous effects (CR 611.2a, 514.2).
import type { Duration } from '../../ir.js';
import type { P } from './kit.js';
import { alt, lit, map } from './kit.js';

export const duration: P<Duration> = alt<P<Duration>[]>(
  map(lit('until end of turn'), () => 'untilEOT' as const),
  map(lit('until the end of turn'), () => 'untilEOT' as const),
  map(lit('until the end of the turn'), () => 'untilEOT' as const),
  map(lit('this turn'), () => 'untilEOT' as const),
  map(lit('until your next turn'), () => 'untilYourNextTurn' as const),
  map(lit('for as long as you control ~'), () => 'whileSource' as const),
  map(lit('for as long as ~ remains on the battlefield'), () => 'whileSource' as const),
);

export const DURATION_WORDS: Readonly<Record<Duration, string>> = {
  untilEOT: 'until end of turn', untilYourNextTurn: 'until your next turn',
  whileSource: 'for as long as you control ~', permanent: '',
};
