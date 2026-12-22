// Life, damage, fights and prevention (CR 119, 120, 615, 701.14).
import { chars } from '../characteristics.js';
import type { Hit } from '../damage.js';
import { dealDamage } from '../damage.js';
import { emit } from '../events.js';
import { lifeLocked } from '../playerRules.js';
import { hasType } from '../state.js';
import type { Out, Run, StepOf } from './context.js';
import { MANUAL, derivedOf, objectsOf, players, playersOfRef, quantity, sourceDerived, whole } from './context.js';

export function life(run: Run, step: StepOf<'gainLife' | 'loseLife'>): Out {
  const { state } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Change the life totals (the engine could not work out the amount).');
  if (n === 0) return 'next';
  for (const seat of players(run, step.who, step.whoRef)) {
    const p = state.players[seat];
    if (!p) continue;
    // CR 119.7, 119.8: a player who can't gain life, or whose life total can't change, stays where they are.
    if (lifeLocked(state, run.lib, seat, step.op === 'gainLife' ? 'gain' : 'lose')) continue;
    // CR 119.3.
    p.life += step.op === 'gainLife' ? n : -n;
    emit(state, 'public', { k: 'life', seat, delta: step.op === 'gainLife' ? n : -n, cause: step.op === 'gainLife' ? 'gain' : 'loss' });
  }
  return 'next';
}

export function damage(run: Run, step: StepOf<'damage'>): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const src = step.from ? derivedOf(run, step.from) : sourceDerived(run);
  if (n === null || !src) return MANUAL('Deal the damage (the engine could not work out the amount or its source).');
  const objs = objectsOf(run, step.to);
  const hits: Hit[] = [
    ...objs.map((id) => ({ src, to: { obj: id }, n })),
    ...playersOfRef(run, step.to).map((seat) => ({ src, to: { player: seat }, n })),
  ];
  dealDamage(state, lib, hits, false);
  if (objs.length > 0) memo.them = objs;
  return 'next';
}

export function fight(run: Run, step: StepOf<'fight'>): Out {
  const { state, lib } = run;
  // CR 701.14a: each deals damage equal to its power to the other.
  const a = objectsOf(run, step.a)[0];
  const b = objectsOf(run, step.b)[0];
  if (a === undefined || b === undefined || a === b) return 'next';   // CR 701.14b
  const da = chars(state, lib, a);
  const db = chars(state, lib, b);
  if (!hasType(da, 'creature') || !hasType(db, 'creature')) return 'next';
  dealDamage(state, lib, [{ src: da, to: { obj: b }, n: Math.max(0, da.power ?? 0) }, { src: db, to: { obj: a }, n: Math.max(0, db.power ?? 0) }], false);
  return 'next';
}

export function prevent(run: Run, step: StepOf<'prevent'>): Out {
  const { state, memo } = run;
  // CR 615.1: lasts for this turn; shields of earlier turns are dropped as a new one is made.
  const objs = step.what ? objectsOf(run, step.what) : null;
  if (objs !== null && objs.length === 0) return 'next';
  state.shields = [...(state.shields ?? []).filter((s) => s.turn === state.turn.number), { turn: state.turn.number, combat: step.combat === true, objs, side: step.side ?? 'both' }];
  if (objs) memo.them = objs;
  return 'next';
}
