// Counters by name (CR 122.1): the kind a "put ... counter" clause names, and amounts counted in
// counters ("for each charge counter on ~").
import type { Quantity, Ref } from '../../ir.js';
import type { Token } from '../lexer.js';
import type { P } from './kit.js';
import { alt, lit, map, seq, word } from './kit.js';

/** Words that stand before "counter" without being part of its name. */
const NOT_A_NAME: ReadonlySet<string> = new Set([
  'counter', 'counters', 'a', 'an', 'the', 'additional', 'another', 'more', 'other', 'that', 'those', 'of', 'on', 'each', 'all',
  'its', 'their', 'your', 'target', 'many', 'much', 'and', 'or', 'x',
]);

const KEYWORD_COUNTERS: ReadonlySet<string> = new Set(['double strike', 'first strike']);

const isCounterWord = (tk: Token | undefined): boolean => tk !== undefined && tk.k === 'word' && (tk.w === 'counter' || tk.w === 'counters');

/**
 * The kind of a counter, read right before "counter(s)": "+1/+1", "charge", or a name of two
 * words ("arcane enchantment"). Two words are one name only when "counter" follows them.
 */
export const counterKind: P<string> = (t, i) => {
  const a = t[i];
  if (!a) return null;
  if (a.k === 'pt') return { v: a.p + '/' + a.t, i: i + 1 };
  if (a.k !== 'word' || a.n !== undefined || ['counter', 'counters', 'a', 'an'].includes(a.w)) return null;
  const b = t[i + 1];
  if (!NOT_A_NAME.has(a.w) && b && b.k === 'word' && b.n === undefined && !NOT_A_NAME.has(b.w) && isCounterWord(t[i + 2])) {
    // A keyword counter gives its keyword (CR 122.1b), which a counter by that name alone would not: not read here.
    return KEYWORD_COUNTERS.has(a.w + ' ' + b.w) ? null : { v: a.w + ' ' + b.w, i: i + 2 };
  }
  return { v: a.w, i: i + 1 };
};

/** What holds the counters that are counted. */
const holder: P<Ref> = alt<P<Ref>[]>(
  map(lit('~'), () => ({ t: 'self' as const })),
  map(alt(word('it'), lit('that (creature|permanent)')), () => ({ t: 'it' as const })),
  map(lit('enchanted (creature|permanent)'), () => ({ t: 'enchanted' as const })),
  map(lit('equipped creature'), () => ({ t: 'equipped' as const })),
);

/** "for each +1/+1 counter on it", "for each charge counter on ~": as many as there are when the instruction runs (CR 608.2h). */
export const forEachCounter: P<Quantity> = alt<P<Quantity>[]>(
  map(seq(lit('for each'), counterKind, word('counter'), word('on'), holder), ([, kind, , , on]) => ({ countersOn: on, kind })),
  // "for each counter on it", "for each counter it had": counters of every kind together (kind '*').
  map(seq(lit('for each counter on'), holder), ([, on]) => ({ countersOn: on, kind: '*' })),
  map(seq(lit('for each counter'), alt(word('it'), lit('that (creature|permanent)')), word('had', 'has')), () => ({ countersOn: { t: 'it' as const }, kind: '*' })),
);
