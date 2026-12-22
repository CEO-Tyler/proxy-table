// Subjects the plain clauses do not take: "~ also gains trample until end of turn" (the word adds
// nothing) and "They gain haste until end of turn" (the objects the instruction before was about,
// CR 608.2c). Each is read by the clause it becomes once the word is out of the way; effect.ts
// lists them among its clauses.
import type { StepIR } from '../../ir.js';
import type { Token } from '../lexer.js';
import type { P } from './kit.js';
import { clause } from './effect.js';

type Steps = StepIR[];

/** "<subject> also gains ...", "<subject> also gets ...": read without the "also". */
const alsoClause: P<Steps> = (t, i, c) => {
  for (let k = i + 1; k < Math.min(t.length, i + 6); k++) {
    const tk = t[k];
    if (!tk || tk.k !== 'word' || tk.w !== 'also') continue;
    const verb = t[k + 1];
    if (!verb || verb.k !== 'word' || !['gains', 'gain', 'gets', 'get', 'has', 'have'].includes(verb.w)) return null;
    const r = clause([...t.slice(0, k), ...t.slice(k + 1)], i, c);
    return r && r.i > k ? { v: r.v, i: r.i + 1 } : null;
  }
  return null;
};

/** What "they" may be said of here: only things done to objects, never to players ("they gain 2 life" is somebody). */
const OF_OBJECTS: readonly string[] = ['pump', 'grant', 'rule'];

/** "They gain haste until end of turn", "they get +1/+1 until end of turn": "they" is "it" of more than one. */
const theyClause: P<Steps> = (t, i, c) => {
  const tk = t[i];
  if (!tk || tk.k !== 'word' || tk.w !== 'they') return null;
  const it: Token = { k: 'word', w: 'them', raw: 'them', from: tk.from, to: tk.to };
  const r = clause([...t.slice(0, i), it, ...t.slice(i + 1)], i, c);
  if (!r || r.v.length === 0 || !r.v.every((s) => OF_OBJECTS.includes(s.op) && 'what' in s && typeof s.what === 'object' && s.what.t === 'it')) return null;
  return r;
};

export const subjectClauses: P<Steps>[] = [alsoClause, theyClause];
