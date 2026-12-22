// Conditions about counters of any kind (CR 122.1): "if that creature had a counter on it".
// condition.ts lists them among what an effect may ask about "it".
import type { ConditionIR } from '../../ir.js';
import type { P } from './kit.js';
import { alt, lit, map, opt, seq, word } from './kit.js';

/** "it has a counter on it", "that creature had counters on it": one or more counters, whatever their kind. */
export const anyCounterOnIt: P<ConditionIR> = map(
  seq(alt(word('it'), lit('that (creature|permanent|artifact|land)')), word('has', 'had'), alt(seq(word('a'), word('counter')), seq(opt(lit('one or more')), word('counters'))), lit('on it')),
  (): ConditionIR => ({ c: 'compare', a: { countersOn: { t: 'it' }, kind: '*' }, cmp: '>=', b: 1 }),
);
