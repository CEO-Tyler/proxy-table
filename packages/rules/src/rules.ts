// Rule-changing effects and keyword rules that are questions about the board (CR 613.11, 702):
// "can't block", "can't be blocked", "attacks each combat if able", "doesn't untap", extra land
// drops, hand size, protection, hexproof and shroud, and the evasion keywords beyond flying.
//
// Static rule changes are read from the permanents on the battlefield each time (CR 604), with
// their computed abilities, so one that an Aura or an Equipment grants counts; rule changes made
// by resolved effects are in GameState.ruleEffects.
import { allChars } from './characteristics.js';
import type { ObjectFilter, RuleModIR } from './ir.js';
import { evasionAllows } from './keywords.js';
import { matchBody, matchesObjectFilter } from './layers.js';
import type { CardLibrary } from './library.js';
import type { Derived, GameState, ObjId, RuleEffect, Seat } from './state.js';
import { hasType } from './state.js';
import { condition } from './triggers.js';

type ObjectRule = RuleEffect['rule'];
type AffectingRule = Extract<RuleModIR, { affected: unknown }>;

/** The rule changes in force, gathered once for a decision. */
export interface RuleBoard {
  all: Derived[];
  byId: Map<ObjId, Derived>;
  /** Static rule changes whose condition holds, with the permanent they come from. */
  mods: { rule: RuleModIR; src: Derived }[];
}

export function ruleBoard(state: GameState, lib: CardLibrary, all: Derived[] = allChars(state, lib, 'battlefield')): RuleBoard {
  const mods: RuleBoard['mods'] = [];
  for (const src of all) {
    for (const entry of src.abilities) {
      const ir = entry.ir;
      if (ir.kind !== 'static' || (ir.zone !== undefined && ir.zone !== 'battlefield')) continue;
      if (!ir.mods.some((m) => 'rule' in m)) continue;
      // CR 611.3a: a condition the engine cannot tell is left to the players, not guessed.
      if (ir.cond && condition(state, lib, ir.cond, { controller: src.controller, source: src.id }) !== true) continue;
      for (const m of ir.mods) if ('rule' in m) mods.push({ rule: m.rule, src });
    }
  }
  return { all, byId: new Map(all.map((d) => [d.id, d])), mods };
}

function affects(state: GameState, rule: AffectingRule, src: Derived, d: Derived): boolean {
  const a = rule.affected;
  if ('filter' in a) return matchesObjectFilter(state, a.filter, d, src.controller, src.id);
  if (a.t === 'self') return d.id === src.id;
  if (a.t === 'enchanted' || a.t === 'equipped') return src.attachedTo !== null && 'obj' in src.attachedTo && src.attachedTo.obj === d.id;
  return false;
}

/** Whether a rule about objects applies to d right now: from a static ability or from a resolved effect. */
export function hasRule(state: GameState, rb: RuleBoard, k: Exclude<ObjectRule, 'mayPlay'>, d: Derived): boolean {
  if (state.ruleEffects.some((e) => e.rule === k && e.objs.includes(d.id))) return true;
  return rb.mods.some((m) => m.rule.k === k && 'affected' in m.rule && affects(state, m.rule as AffectingRule, m.src, d));
}

/** Extra lands a seat may play each turn (CR 305.2) from static abilities. */
export function extraLandDrops(state: GameState, lib: CardLibrary, seat: Seat): number {
  let n = 0;
  for (const m of ruleBoard(state, lib).mods) {
    if (m.rule.k !== 'extraLandDrops') continue;
    if (playerMatches(m.rule.who, m.src.controller, seat)) n += m.rule.n;
  }
  return n;
}

/** A seat's maximum hand size (CR 402.2) after static abilities; null is no maximum. */
export function maxHandSize(state: GameState, lib: CardLibrary, seat: Seat): number | null {
  let size = state.players[seat]?.maxHandSize ?? null;
  for (const m of ruleBoard(state, lib).mods) {
    if (m.rule.k !== 'maxHandSize' || !playerMatches(m.rule.who, m.src.controller, seat)) continue;
    if (m.rule.n === null) return null;
    size = m.rule.n;
  }
  return size;
}

function playerMatches(who: string, controller: Seat, seat: Seat): boolean {
  if (who === 'you') return controller === seat;
  if (who === 'eachOpponent') return controller !== seat;
  return who === 'eachPlayer';
}

/** Whether a seat may play the card from exile by a resolved effect ("you may play it this turn"). */
export function mayPlayFromExile(state: GameState, seat: Seat, id: ObjId): boolean {
  return state.ruleEffects.some((e) => e.rule === 'mayPlay' && e.controller === seat && e.objs.includes(id));
}

// ---------------------------------------------------------------------------------------------
// Protection, hexproof, shroud (CR 702.16, 702.11, 702.18)
// ---------------------------------------------------------------------------------------------

/**
 * CR 702.16: whether d has protection from the object from (a source of damage, a spell or the
 * source of an ability that would target it, a would-be blocker, an Aura or Equipment). A
 * protection ability without a quality is "from everything" (CR 702.16j).
 */
export function protectedFrom(state: GameState, d: Derived, from: Derived): boolean {
  if (!d.keywords.includes('protection')) return false;
  for (const a of d.abilities) {
    if (a.ir.kind !== 'keyword' || a.ir.kw !== 'protection') continue;
    const f: ObjectFilter | undefined = a.ir.filter;
    if (!f || matchBody(state, f, from, d.controller, d.id)) return true;
  }
  return false;
}

/**
 * Why a permanent cannot be the target of something controlled by seat whose source is from,
 * or null (CR 702.11b hexproof, 702.18a shroud, 702.16b protection).
 */
export function untargetable(state: GameState, d: Derived, by: Seat, from: Derived | null): string | null {
  if (d.zone !== 'battlefield') return null;
  if (d.keywords.includes('shroud')) return 'shroud';
  if (d.keywords.includes('hexproof') && d.controller !== by) return 'hexproof';
  if (from && protectedFrom(state, d, from)) return 'protection';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Blocking (CR 509.1b)
// ---------------------------------------------------------------------------------------------

/** Whether blocker may block attacker, as far as keywords and rule changes say (CR 509.1b, 702). */
export function mayBlock(state: GameState, rb: RuleBoard, attacker: Derived, blocker: Derived): boolean {
  if (!evasionAllows(attacker.keywords, blocker.keywords)) return false;                       // CR 702.9b, 702.17b
  if (hasRule(state, rb, 'cantBlock', blocker) || hasRule(state, rb, 'cantBeBlocked', attacker)) return false;
  const ak = attacker.keywords;
  const artifact = hasType(blocker, 'artifact');
  // CR 702.36b: fear; CR 702.13b: intimidate.
  if (ak.includes('fear') && !artifact && !blocker.colors.includes('B')) return false;
  if (ak.includes('intimidate') && !artifact && !blocker.colors.some((c) => attacker.colors.includes(c))) return false;
  // CR 702.118b: skulk.
  if (ak.includes('skulk') && (blocker.power ?? 0) > (attacker.power ?? 0)) return false;
  // CR 702.28b: shadow, both ways. CR 702.31b: horsemanship.
  if (ak.includes('shadow') !== blocker.keywords.includes('shadow')) return false;
  if (ak.includes('horsemanship') && !blocker.keywords.includes('horsemanship')) return false;
  // CR 702.16f: protection from the would-be blocker.
  if (protectedFrom(state, attacker, blocker)) return false;
  for (const m of rb.mods) {
    if (m.rule.k === 'cantBeBlockedBy' && affects(state, m.rule, m.src, attacker) && matchesObjectFilter(state, m.rule.by, blocker, m.src.controller, m.src.id)) return false;
  }
  return true;
}
