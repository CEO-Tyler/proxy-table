// Targets chosen for several requirements of one spell or ability (CR 601.2c, 115.3).
//
// The same object or player may be chosen for two different instances of the word "target", but
// not where the text says "another target" or "other target": that requirement is marked apart
// (TargetReq.apart), and its targets may be none of those chosen for the requirements before it.
// Within one requirement no target is ever chosen twice (answers.ts).
import type { TargetReq } from './ir.js';
import type { Target } from './state.js';
import { sameTarget } from './state.js';

/** What is wrong with these choices between the requirements; null when nothing is. */
export function apartProblem(reqs: readonly TargetReq[], chosen: readonly (readonly Target[] | undefined)[]): string | null {
  for (const [i, req] of reqs.entries()) {
    if (!req.apart) continue;
    const before = chosen.slice(0, i).flatMap((list) => list ?? []);
    if ((chosen[i] ?? []).some((t) => before.some((b) => sameTarget(b, t)))) return 'Choose a different target for ' + req.text + ': it says "another target".';
  }
  return null;
}

/** The search gives up after this many tries: far more than any text needs. */
const MAX_TRIES = 20000;

/**
 * The least each requirement needs (its min), from what is legal for it, with every "another
 * target" kept apart; the first such choice in the order offered. null when there is none: the
 * spell or ability then has no legal set of targets (CR 601.2c, 603.3d).
 */
export function firstTargets(reqs: readonly TargetReq[], legal: readonly (readonly Target[])[]): Target[][] | null {
  if (reqs.some((req, i) => (legal[i] ?? []).length < req.min)) return null;
  const plain = reqs.map((req, i) => (legal[i] ?? []).slice(0, req.min));
  if (!reqs.some((r) => r.apart)) return plain;
  let tries = 0;
  const out: Target[][] = [];
  const fill = (i: number): boolean => {
    if (i === reqs.length) return true;
    const req = reqs[i] as TargetReq;
    const before = req.apart ? out.flat() : [];
    const open = (legal[i] ?? []).filter((t) => !before.some((b) => sameTarget(b, t)));
    if (open.length < req.min) return false;
    // Every way of taking min of them, in the order offered.
    const take = (from: number, picked: Target[]): boolean => {
      if (picked.length === req.min) {
        if (++tries > MAX_TRIES) return false;
        out[i] = picked;
        if (fill(i + 1)) return true;
        out.length = i;
        return false;
      }
      for (let k = from; k < open.length && tries <= MAX_TRIES; k++) if (take(k + 1, [...picked, open[k] as Target])) return true;
      return false;
    };
    return take(0, []);
  };
  return fill(0) ? out.map((list) => [...list]) : null;
}
