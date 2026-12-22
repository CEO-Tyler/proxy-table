// "also" in front of "deals": a wording, not an instruction. effect.ts lists it among its clauses.
import type { StepIR } from '../../ir.js';
import type { P } from './kit.js';
import { clause } from './effect.js';

type Steps = StepIR[];

/**
 * "If this spell was kicked, that creature also deals damage ... to any target": "also" between
 * who deals the damage and "deals" adds nothing to the instruction (CR 608.2c), so the clause is
 * read without it.
 */
export const alsoDeals: P<Steps> = (t, i, c) => {
  for (let k = i + 1; k < Math.min(t.length - 1, i + 6); k++) {
    const tk = t[k];
    const verb = t[k + 1];
    if (!tk || tk.k !== 'word' || tk.w !== 'also' || !verb || verb.k !== 'word' || (verb.w !== 'deals' && verb.w !== 'deal')) continue;
    const r = clause([...t.slice(0, k), ...t.slice(k + 1)], i, c);
    return r && r.i > k && r.v.length === 1 && r.v[0]?.op === 'damage' ? { v: r.v, i: r.i + 1 } : null;
  }
  return null;
};

