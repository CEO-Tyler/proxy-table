// Replacement effects the engine applies by itself (CR 614): how a permanent enters the
// battlefield (tapped, with counters), and "if it would die, exile it instead".
//
// They are read from the abilities of the object the event is about (CR 614.12: its own
// abilities count as it enters) and from the static and replacement abilities of permanents on
// the battlefield. Only the simple shapes are applied; with more than one applicable the engine
// applies them all in timestamp order instead of asking the affected player (CR 616.1), which
// for "tapped" and "counters" gives the same result.
import { allChars, chars } from './characteristics.js';
import type { AbilityIR, Quantity, ReplacementIR } from './ir.js';
import { matchBody } from './layers.js';
import type { CardLibrary } from './library.js';
import type { Derived, GameObject, GameState, MoveRequest, ObjId, Seat, StatValue } from './state.js';
import { findObject } from './state.js';
import { condition } from './triggers.js';
import { vanishingCounters } from './keywordEnters.js';

function amount(state: GameState, q: Quantity, obj: GameObject | null): number {
  if (typeof q === 'number') return Math.max(0, Math.floor(q));
  // CR 107.3m: X is the value chosen as the spell was cast.
  if ('x' in q) return obj?.stack?.x ?? 0;
  if ('count' in q) return 0;
  return 0;
}

/** Whether "unless ..." lets the replacement off (CR 614.1c). Unknown: it applies, and the table corrects. */
function excused(state: GameState, lib: CardLibrary, rep: ReplacementIR, controller: Seat, source: ObjId | null): boolean {
  return rep.unless !== undefined && condition(state, lib, rep.unless, { controller, source }) === true;
}

interface Entering { tapped: boolean; counters: Record<string, number> }

/**
 * The loyalty counters a planeswalker enters with (CR 306.5b): its printed loyalty. A printed X
 * is the X announced as the spell was cast (CR 107.3m). 'ask' when the engine cannot tell: no
 * loyalty is printed, it could not be read, or it has an X or a star nobody announced a value
 * for. The caller then asks its controller (zones.askLoyalty) instead of guessing.
 */
export function enteringLoyalty(printed: StatValue | null, x: number | null): number | 'ask' {
  if (printed === null) return 'ask';
  if (!printed.star) return Math.max(0, printed.n);
  return x === null ? 'ask' : Math.max(0, printed.n + x);
}

/**
 * What the replacement effects make of a permanent entering the battlefield (CR 614.1c-d,
 * 614.12). d: the object as it is before it enters (on the stack, in a graveyard) or the
 * token's values; controller: who it enters under.
 */
export function enteringChanges(
  state: GameState, lib: CardLibrary, d: Pick<Derived, 'id' | 'types' | 'subtypes' | 'supertypes' | 'colors' | 'name' | 'abilities'> & Partial<Derived>,
  own: readonly AbilityIR[], controller: Seat, from: GameObject | null,
): Entering {
  const out: Entering = { tapped: false, counters: {} };
  const applyOne = (rep: ReplacementIR, src: ObjId | null, srcController: Seat): void => {
    if (excused(state, lib, rep, srcController, src)) return;
    if (rep.apply.k === 'entersTapped') out.tapped = true;
    else if (rep.apply.k === 'entersWithCounters') {
      const n = amount(state, rep.apply.n, from);
      if (n > 0) out.counters[rep.apply.kind] = (out.counters[rep.apply.kind] ?? 0) + n;
    }
  };
  // CR 714.3a: a Saga enters with a lore counter.
  if (d.subtypes.includes('Saga')) out.counters.lore = 1;
  // CR 702.63a: vanishing N is, among other things, "enters with N time counters".
  const time = vanishingCounters(own);
  if (time > 0) out.counters.time = (out.counters.time ?? 0) + time;
  // Its own "enters tapped", "enters with N counters".
  for (const a of own) {
    if (a.kind !== 'replacement' || a.rep.event !== 'enter') continue;
    if (a.rep.match.what !== undefined && a.rep.match.what !== 'self') continue;
    applyOne(a.rep, null, controller);
  }
  // Other permanents': "creatures your opponents control enter tapped".
  for (const src of allChars(state, lib, 'battlefield')) {
    for (const entry of src.abilities) {
      const ir = entry.ir;
      if (ir.kind !== 'replacement' || ir.rep.event !== 'enter') continue;
      const what = ir.rep.match.what;
      if (what === undefined || what === 'self') continue;
      const as = { ...(d as Derived), controller, zone: 'battlefield' as const };
      if (!matchBody(state, what, as, src.controller, src.id)) continue;
      applyOne(ir.rep, src.id, src.controller);
    }
  }
  return out;
}

/** The move request of a permanent about to enter, after the replacement effects (CR 614.12). */
export function replaceEntering(state: GameState, lib: CardLibrary, obj: GameObject, req: MoveRequest): MoveRequest {
  if (req.to !== 'battlefield' || obj.zone === 'battlefield' || req.cause === 'fix') return req;
  const d = chars(state, lib, obj.id);
  const controller = req.controller ?? obj.owner;
  const changes = enteringChanges(state, lib, d, d.abilities.map((a) => a.ir), controller, obj);
  if (!changes.tapped && Object.keys(changes.counters).length === 0) return req;
  const counters = { ...req.counters };
  for (const [kind, n] of Object.entries(changes.counters)) counters[kind] = (counters[kind] ?? 0) + n;
  return { ...req, tapped: req.tapped || changes.tapped, counters };
}

/**
 * "If ~ would die, exile it instead" and its like (CR 614.1a, 614.6): the zone a permanent
 * leaving the battlefield really goes to. Only the object's own replacement abilities and
 * filters of other permanents that name a destination are read.
 */
export function replaceLeaving(state: GameState, lib: CardLibrary, obj: GameObject, req: MoveRequest): MoveRequest {
  if (obj.zone !== 'battlefield' || req.to === 'battlefield' || req.cause === 'fix' || req.cause === 'left') return req;
  const me = findObject(state, obj.id) ? chars(state, lib, obj.id) : null;
  if (!me) return req;
  for (const src of allChars(state, lib, 'battlefield')) {
    for (const entry of src.abilities) {
      const ir = entry.ir;
      if (ir.kind !== 'replacement' || ir.rep.event !== 'zoneChange' || ir.rep.apply.k !== 'moveInstead') continue;
      const m = ir.rep.match;
      if (m.card !== undefined) continue;   // the commander rule has its own path (zones.ts)
      if (m.what === undefined) continue;
      if (m.what === 'self' ? src.id !== me.id : !matchBody(state, m.what, me, src.controller, src.id)) continue;
      if (m.to && !m.to.includes(req.to)) continue;
      if (m.from && !m.from.includes('battlefield')) continue;
      if (excused(state, lib, ir.rep, src.controller, src.id)) continue;
      if (ir.rep.apply.to === req.to) continue;
      return { ...req, to: ir.rep.apply.to };
    }
  }
  return req;
}
