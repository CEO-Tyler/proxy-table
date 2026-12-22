// The layer system (CR 613): continuous effects applied to derived characteristics.
//
// Stage 1 scope: the stored effects in GameState.effects (resolved spells and abilities, and fixes).
// Statics derived from permanents arrive in Stage 5 and plug in at planEffects(). Supported:
// layer 1 copy and face-down (CR 613.2), 2 control, 4 types, 5 colors, 6 abilities, 7a-7d power and
// toughness with counters. Layer 3 (text changes) has no Modification and is skipped.
//
// Dependency (CR 613.8) is NOT implemented: effects of one layer apply in timestamp order. Where
// that order could be wrong, the objects the effects touch get Derived.partial = true (see "suspect").
import type { Color } from '@proxytable/shared';
import type { LayersModule } from './contracts.js';
import type { AbilityIR, Comparison, KeywordId, ObjectFilter, Quantity } from './ir.js';
import { BASIC_LAND_MANA, tapForMana } from './ir.js';
import { clone } from './clone.js';
import { laterEnds } from './later.js';
import { manaValueOf } from './library.js';
import type { ContinuousEffect, CopiableValues, Derived, DerivedAbility, GameState, Layer, Modification, ObjId, Seat } from './state.js';
import { findObject, hasSubtype, LAYERS, STEPS } from './state.js';
import { staticEffects } from './statics.js';
import type { FilterEnv } from './filterMore.js';
import { hasMore, matchesMore } from './filterMore.js';
import { keywordCounterAbilities } from './keywordCounters.js';

// ---------------------------------------------------------------------------------------------
// Building blocks shared with characteristics.ts
// ---------------------------------------------------------------------------------------------

const COLOR_ORDER: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];
const sortColors = (colors: readonly Color[]): Color[] => COLOR_ORDER.filter((c) => colors.includes(c));

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/** The intrinsic mana ability of each basic land type (CR 305.6), built once and frozen: derived abilities share them. */
const INTRINSIC: Readonly<Record<string, DerivedAbility>> = deepFreeze(Object.fromEntries(
  Object.entries(BASIC_LAND_MANA).map(([subtype, color]) => [subtype, { ir: tapForMana(color), origin: { k: 'intrinsic', subtype } } as DerivedAbility]),
));

/** The intrinsic abilities of a land's basic land types, once each, in subtype order (CR 305.6). */
export function intrinsicAbilities(d: Pick<Derived, 'types' | 'subtypes'>): DerivedAbility[] {
  if (!d.types.includes('land')) return [];
  const out: DerivedAbility[] = [];
  for (const subtype of d.subtypes) {
    const ability = Object.hasOwn(INTRINSIC, subtype) ? INTRINSIC[subtype] : undefined;
    if (ability && !out.includes(ability)) out.push(ability);
  }
  return out;
}

/** The keywords among a list of abilities, once each, in order. */
export function keywordsOf(abilities: readonly DerivedAbility[]): KeywordId[] {
  const out: KeywordId[] = [];
  for (const a of abilities) if (a.ir.kind === 'keyword' && !out.includes(a.ir.kw)) out.push(a.ir.kw);
  return out;
}

/**
 * Sets the copiable characteristics of d from values (CR 707.2): name, cost, colors, types,
 * printed power, toughness and loyalty, and the abilities: printed, then the intrinsic ones.
 * Never changes the arrays it is given; the arrays it stores are new.
 */
export function setCopiable(d: Derived, v: CopiableValues): void {
  d.name = v.name;
  d.manaCost = v.manaCost.slice();
  d.manaValue = manaValueOf(v.manaCost);
  d.colors = v.colors.slice();
  d.supertypes = v.supertypes.slice();
  d.types = v.types.slice();
  d.subtypes = v.subtypes.slice();
  d.power = v.power?.n ?? null;
  d.toughness = v.toughness?.n ?? null;
  d.basePower = d.power;
  d.baseToughness = d.toughness;
  d.loyalty = v.loyalty?.n ?? null;
  d.abilities = [...v.abilities.map((ir, index): DerivedAbility => ({ ir, origin: { k: 'printed', index } })), ...intrinsicAbilities(d)];
  d.keywords = keywordsOf(d.abilities);
}

/** A face-down permanent or spell has only the characteristics of CR 708.2: a colorless, nameless 2/2 creature. */
export function applyFaceDown(d: Derived): void {
  d.name = '';
  d.manaCost = [];
  d.manaValue = 0;
  d.colors = [];
  d.supertypes = [];
  d.types = ['creature'];
  d.subtypes = [];
  d.power = d.basePower = 2;
  d.toughness = d.baseToughness = 2;
  d.loyalty = null;
  d.abilities = [];
  d.keywords = [];
}

// ---------------------------------------------------------------------------------------------
// Which effects apply: durations (CR 611.2) and sets (CR 611.2c)
// ---------------------------------------------------------------------------------------------

/**
 * Whether a stored effect still applies right now. Only data is read: the turn, the step, the
 * creator's last turn and whether the source still exists (an object that changed zones has a new
 * id, so "the same object" is "the same id", CR 400.7). The modules that end effects (turn.ts
 * at cleanup, zones.ts) may also remove them; this makes a late removal harmless.
 */
export function effectActive(state: GameState, e: ContinuousEffect): boolean {
  const dur = e.duration;
  if (typeof dur === 'object') {
    // A later turn of one player (later.ts); turn.ts ends it at the moment itself.
    if ('untilTurnOf' in dur) return !laterEnds(state, dur);
    // CR 500.4: ends as that step of that turn ends.
    if (state.turn.number !== dur.turn) return state.turn.number < dur.turn;
    return STEPS.indexOf(state.turn.step) <= STEPS.indexOf(dur.untilStep);
  }
  switch (dur) {
    case 'permanent': return true;
    // CR 514.2: it lasts through the turn it was created on.
    case 'untilEOT': return state.turn.number <= e.createdTurn;
    // CR 800.4m: until the controller's next turn begins; lastTurn is the number of their latest turn.
    case 'untilYourNextTurn': return (state.players[e.controller]?.lastTurn ?? 0) <= e.createdTurn;
    // CR 611.2b: no source, no effect.
    case 'whileSource': return e.source !== null && findObject(state, e.source) !== undefined;
    case 'whileAttached': {
      const source = e.source === null ? undefined : findObject(state, e.source);
      const to = source?.attachedTo;
      if (!to) return false;
      return !('locked' in e.affected) || ('obj' in to && e.affected.locked.includes(to.obj));
    }
  }
}

const compare = (cmp: Comparison, a: number, b: number): boolean => {
  switch (cmp) {
    case '<': return a < b;
    case '<=': return a <= b;
    case '=': return a === b;
    case '>=': return a >= b;
    case '>': return a > b;
    case '!=': return a !== b;
  }
};

/**
 * Whether a derived object matches a filter (every field given must hold). controller is who the
 * filter's "you" is; source is the object "other" and "nameIsSelf" refer to. Reads d as it is NOW,
 * which is why layers re-evaluate filters at each effect (CR 613.5). Zone defaults to the battlefield.
 */
export function matchesObjectFilter(state: GameState, f: ObjectFilter, d: Derived, controller: Seat, source: ObjId | null, env?: FilterEnv): boolean {
  if (d.zone !== (f.zone ?? 'battlefield')) return false;
  return matchBody(state, f, d, controller, source, env);
}

/** matchesObjectFilter without the zone: for objects that are judged as they would be elsewhere (a spell, a card entering). */
export function matchBody(state: GameState, f: ObjectFilter, d: Derived, controller: Seat, source: ObjId | null, env?: FilterEnv): boolean {
  if (f.types && !f.types.some((t) => d.types.includes(t))) return false;
  if (f.allTypes && !f.allTypes.every((t) => d.types.includes(t))) return false;
  if (f.allSubtypes && !f.allSubtypes.every((s) => hasSubtype(d, s))) return false;
  if (f.subtypes && !f.subtypes.some((s) => hasSubtype(d, s))) return false;
  if (f.supertypes && !f.supertypes.some((s) => d.supertypes.includes(s))) return false;
  if (f.colors && !f.colors.some((c) => d.colors.includes(c))) return false;
  if (f.colorless && d.colors.length > 0) return false;
  if (f.controller === 'you' && d.controller !== controller) return false;
  if (f.controller === 'opponent' && d.controller === controller) return false;
  // Only a spell or ability on the stack knows who "defending player" and "that player" are (casting.ts, effects.ts).
  if (f.controller === 'defendingPlayer' || f.controller === 'thatPlayer') return false;
  if (f.tapped !== undefined && d.tapped !== f.tapped) return false;
  if (f.other && d.id === source) return false;
  if (f.nameIsSelf && d.id !== source) return false;
  if (f.token !== undefined && (d.kind === 'token') !== f.token) return false;
  if (f.commander !== undefined && d.commander !== f.commander) return false;
  if (f.keyword && !d.keywords.includes(f.keyword)) return false;
  if (f.power && (d.power === null || !compare(f.power[0], d.power, f.power[1]))) return false;
  if (f.toughness && (d.toughness === null || !compare(f.toughness[0], d.toughness, f.toughness[1]))) return false;
  if (f.manaValue && !compare(f.manaValue[0], d.manaValue, f.manaValue[1])) return false;
  if (f.name !== undefined && d.name.toLowerCase() !== f.name.toLowerCase()) return false;
  if (f.attacking !== undefined && (state.turn.combat?.attackers.some((a) => a.id === d.id) ?? false) !== f.attacking) return false;
  if (f.blocking !== undefined && (state.turn.combat?.blockers.some((b) => b.id === d.id) ?? false) !== f.blocking) return false;
  if (f.blocked !== undefined && state.turn.combat?.attackers.find((a) => a.id === d.id)?.blocked !== f.blocked) return false;
  if (f.not && matchBody(state, f.not, d, controller, source, env)) return false;
  // Counters, damage, attachments, combat and comparisons with another object (filterMore.ts).
  if (hasMore(f) && !matchesMore(state, f, d, source, env, (g) => matchBody(state, g, d, controller, source, env))) return false;
  return true;
}

// ---------------------------------------------------------------------------------------------
// Dependency hook (CR 613.8, not implemented)
// ---------------------------------------------------------------------------------------------

const TYPES = 1, SUBTYPES = 2, SUPERTYPES = 4, COLORS = 8, ABILITIES = 16, POWER = 32, TOUGHNESS = 64, CONTROLLER = 128, NAME = 256, VALUE = 512;

/** The characteristics a filter looks at. */
function readsOf(f: ObjectFilter): number {
  let m = 0;
  if (f.types) m |= TYPES;
  if (f.subtypes) m |= SUBTYPES;
  if (f.supertypes) m |= SUPERTYPES;
  if (f.colors || f.colorless) m |= COLORS;
  if (f.controller === 'you' || f.controller === 'opponent') m |= CONTROLLER;
  if (f.keyword) m |= ABILITIES;
  if (f.power) m |= POWER;
  if (f.toughness) m |= TOUGHNESS;
  if (f.manaValue) m |= VALUE;
  if (f.name !== undefined) m |= NAME;
  if (f.colorCount) m |= COLORS;
  if (f.powerVs) m |= POWER | TOUGHNESS;
  for (const g of f.anyOf ?? []) m |= readsOf(g);
  if (f.not) m |= readsOf(f.not);
  return m;
}

/** The characteristics a modification changes. */
function writesOf(m: Modification): number {
  switch (m.k) {
    case 'copy': return TYPES | SUBTYPES | SUPERTYPES | COLORS | ABILITIES | POWER | TOUGHNESS | NAME | VALUE;
    case 'control': return CONTROLLER;
    case 'setTypes': return (m.types ? TYPES : 0) | (m.subtypes ? SUBTYPES : 0) | (m.supertypes ? SUPERTYPES : 0);
    case 'addTypes':
    case 'removeTypes': return (m.types.length ? TYPES : 0) | (m.subtypes.length ? SUBTYPES : 0) | (m.supertypes.length ? SUPERTYPES : 0);
    case 'setColors':
    case 'addColors': return COLORS;
    case 'addAbilities':
    case 'removeAbilities': return ABILITIES;
    case 'setPT': return (m.power !== null ? POWER : 0) | (m.toughness !== null ? TOUGHNESS : 0);
    case 'addPT':
    case 'switchPT': return POWER | TOUGHNESS;
  }
}

interface Prepared {
  e: ContinuousEffect;
  reads: number;
  writes: number;
  /** Timestamp order may be wrong for this effect, or it is in a loop (CR 613.8): objects it touches get partial. */
  suspect: boolean;
}

/** CR 613.3: characteristic-defining abilities first, then timestamp order (CR 613.7), ties by id. */
const byTimestamp = (a: Prepared, b: Prepared): number =>
  Number(b.e.cda) - Number(a.e.cda) || a.e.timestamp - b.e.timestamp || (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0);

/**
 * The active effects by layer (index in LAYERS): those from characteristic-defining abilities
 * first (ContinuousEffect.cda, CR 613.3), then timestamp order (CR 613.7), ties broken by id so
 * the order never depends on how effects are stored. A setPT with cda is filed under layer 7a
 * whatever its layer field says (CR 613.4a).
 *
 * suspect: an effect whose filter reads a characteristic that a LATER effect of the same layer
 * writes. The rules would apply it after that later effect (CR 613.8b), timestamp order does not.
 * A pair that depends on each other in both directions (a loop) is suspect too, although
 * timestamp order is then what the rules do: the contract asks to flag it.
 */
function planEffects(state: GameState, derived: readonly ContinuousEffect[]): Prepared[][] {
  const plan: Prepared[][] = LAYERS.map(() => []);
  for (const e of [...state.effects, ...derived]) {
    if (e.origin !== 'static' && !effectActive(state, e)) continue;
    const layer: Layer = e.cda && e.modify.k === 'setPT' ? '7a' : e.layer;
    const list = plan[LAYERS.indexOf(layer)];
    if (list) list.push({ e, reads: 'filter' in e.affected ? readsOf(e.affected.filter) : 0, writes: writesOf(e.modify), suspect: false });
  }
  for (const list of plan) {
    list.sort(byTimestamp);
    for (let i = 0; i < list.length; i++) {
      const early = list[i] as Prepared;
      if (early.reads === 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const late = list[j] as Prepared;
        if (early.reads & late.writes) early.suspect = late.suspect = true;
      }
    }
  }
  return plan;
}

// ---------------------------------------------------------------------------------------------
// Applying one modification
// ---------------------------------------------------------------------------------------------

const union = <T>(a: readonly T[], b: readonly T[]): T[] => [...a, ...b.filter((x, i) => !a.includes(x) && b.indexOf(x) === i)];
const without = <T>(a: readonly T[], b: readonly T[]): T[] => a.filter((x) => !b.includes(x));
const unique = <T>(a: readonly T[]): T[] => a.filter((x, i) => a.indexOf(x) === i);

/** A number from a Quantity. Stage 1 stores fixed numbers only (CR 611.2d); anything else counts as 0 and flags the object. */
function number_(q: Quantity, d: Derived): number {
  if (typeof q === 'number') return q;
  d.partial = true;
  return 0;
}

function applyMod(e: ContinuousEffect, d: Derived, abilitiesAtLayer4: Set<ObjId>): void {
  const m = e.modify;
  switch (m.k) {
    case 'copy': setCopiable(d, m.values); break;
    case 'control': d.controller = m.to; break;
    case 'setTypes':
      if (m.supertypes) d.supertypes = unique(m.supertypes);
      if (m.types) d.types = unique(m.types);
      if (m.subtypes) {
        d.subtypes = unique(m.subtypes);
        // CR 305.7: a land set to a basic land type loses the abilities of its rules text.
        if (d.types.includes('land') && d.subtypes.some((s) => Object.hasOwn(BASIC_LAND_MANA, s))) d.abilities = [];
      }
      abilitiesAtLayer4.add(d.id);
      break;
    case 'addTypes':
      d.supertypes = union(d.supertypes, m.supertypes);
      d.types = union(d.types, m.types);
      d.subtypes = union(d.subtypes, m.subtypes);
      abilitiesAtLayer4.add(d.id);
      break;
    case 'removeTypes':
      d.supertypes = without(d.supertypes, m.supertypes);
      d.types = without(d.types, m.types);
      d.subtypes = without(d.subtypes, m.subtypes);
      abilitiesAtLayer4.add(d.id);
      break;
    case 'setColors': d.colors = sortColors(m.colors); break;
    case 'addColors': d.colors = sortColors([...d.colors, ...m.colors]); break;
    case 'addAbilities':
      d.abilities = [...d.abilities, ...m.abilities.map((ir: AbilityIR): DerivedAbility => ({ ir, origin: { k: 'effect', effect: e.id } }))];
      d.keywords = keywordsOf(d.abilities);
      break;
    case 'removeAbilities':
      d.abilities = m.which === 'all' ? [] : d.abilities.filter((a) => !(a.ir.kind === 'keyword' && m.which.includes(a.ir.kw)));
      d.keywords = keywordsOf(d.abilities);
      break;
    case 'setPT':
      if (m.power !== null) d.power = number_(m.power, d);
      if (m.toughness !== null) d.toughness = number_(m.toughness, d);
      break;
    case 'addPT':
      d.power = (d.power ?? 0) + number_(m.power, d);
      d.toughness = (d.toughness ?? 0) + number_(m.toughness, d);
      break;
    case 'switchPT': {
      const p = d.power;
      d.power = d.toughness;
      d.toughness = p;
      break;
    }
  }
}

/** A counter named like "+1/+1" or "-2/-1" changes power and toughness (CR 613.4c, 122.1a). */
const PT_COUNTER = /^([+-]\d+)\/([+-]\d+)$/;

// ---------------------------------------------------------------------------------------------
// The pipeline
// ---------------------------------------------------------------------------------------------

/**
 * Applies the stored continuous effects to the battlefield objects of base, layer by layer (CR
 * 613.1), each layer in timestamp order (613.7). Other objects are left as they are, except that
 * a face-down spell gets its face-down values. An effect's affected set is a locked list (CR
 * 611.2c) or a filter, read again at each effect against the object as the earlier effects left
 * it (613.5). Changes d in place. Counters (+N/+N) are applied at the start of 7c (613.4c); P/T
 * of a noncreature permanent is null and of a creature never null (208.3, 208.5).
 */
export const applyLayers: LayersModule['applyLayers'] = (state, lib, base) => {
  const bf: Derived[] = [];
  for (const id of Object.keys(base)) {
    const d = base[id];
    if (!d) continue;
    if (d.zone === 'battlefield') bf.push(d);
    else if (d.zone === 'stack' && d.faceDown) applyFaceDown(d);
  }
  if (bf.length === 0) return;

  // CR 611.3: the effects of static abilities are read from the battlefield now, never stored.
  const derived = staticEffects(state, lib);
  const plan = state.effects.length === 0 && derived.length === 0 ? null : planEffects(state, derived);
  const env: FilterEnv = { lib };
  // CR 613.8a: "creatures with power 4 or greater have trample" depends on everything that changes
  // power. Such an effect is rare: only then are the layers run once more, on a copy, to learn the
  // power and toughness its filter should see.
  let settled: Map<ObjId, [number | null, number | null]> | null = null;
  if (plan && plan.slice(0, FIRST_PT_LAYER).some((list) => list.some((p) => (p.reads & (POWER | TOUGHNESS)) !== 0))) {
    const copy = bf.map((d) => clone(d));
    runLayers(state, copy, Object.fromEntries(copy.map((d) => [d.id, d])), plan, env, null);
    settled = new Map(copy.map((d) => [d.id, [d.power, d.toughness]]));
  }
  runLayers(state, bf, base, plan, env, settled);
  // A static ability that an effect gave a permanent, and that would itself change characteristics,
  // is not applied (statics.ts reads copiable values): the permanent says "check this".
  for (const d of bf) {
    if (d.abilities.some((a) => a.origin.k === 'effect' && a.ir.kind === 'static' && (a.ir.zone === undefined || a.ir.zone === 'battlefield') && a.ir.mods.some((m) => !('rule' in m)))) d.partial = true;
  }
};

const FIRST_PT_LAYER = LAYERS.indexOf('7a');

/** One pass over the layers for the battlefield objects bf (those of base). */
function runLayers(
  state: GameState, bf: Derived[], base: Record<ObjId, Derived | undefined>, plan: Prepared[][] | null, env: FilterEnv,
  settled: Map<ObjId, [number | null, number | null]> | null,
): void {
  const retype = new Set<ObjId>();

  for (const [index, layer] of LAYERS.entries()) {
    if (layer === '7c') {
      for (const d of bf) {
        for (const [kind, n] of Object.entries(d.counters)) {
          const m = PT_COUNTER.exec(kind);
          if (m) {
            d.power = (d.power ?? 0) + n * Number(m[1]);
            d.toughness = (d.toughness ?? 0) + n * Number(m[2]);
          }
        }
      }
    }
    if (layer === '6') {
      // CR 122.1b, 613.1f: keyword counters (keywordCounters.ts).
      for (const d of bf) {
        const given = keywordCounterAbilities(d);
        if (given.length > 0) { d.abilities = [...d.abilities, ...given]; d.keywords = keywordsOf(d.abilities); }
      }
    }
    for (const { e, suspect, reads } of plan?.[index] ?? []) {
      const affected = e.affected;
      if ('locked' in affected) {
        for (const id of affected.locked) {
          const d = base[id];
          if (d && d.zone === 'battlefield') touch(e, d, suspect, retype);
        }
      } else {
        // CR 613.8: a filter that asks about power or toughness in a layer before they are worked
        // out is judged by what they come to (settled), not by the printed numbers.
        const ahead = settled !== null && index < FIRST_PT_LAYER && (reads & (POWER | TOUGHNESS)) !== 0;
        for (const d of bf) {
          const s = ahead ? settled.get(d.id) : undefined;
          const as = s ? { ...d, power: s[0], toughness: s[1] } : d;
          if (matchesObjectFilter(state, affected.filter, as, e.controller, e.source, env)) touch(e, d, suspect, retype);
        }
      }
    }
    afterLayer(layer, bf, retype);
  }

  for (const d of bf) {
    const creature = d.types.includes('creature');
    if (creature) {
      d.power ??= 0;
      d.toughness ??= 0;
      d.basePower ??= 0;
      d.baseToughness ??= 0;
    } else {
      d.power = d.toughness = d.basePower = d.baseToughness = null;
    }
    // CR 306.5b-c: a planeswalker's loyalty is the loyalty counters on it.
    d.loyalty = d.types.includes('planeswalker') ? d.counters['loyalty'] ?? 0 : null;
  }
}

function touch(e: ContinuousEffect, d: Derived, suspect: boolean, retype: Set<ObjId>): void {
  applyMod(e, d, retype);
  if (suspect) d.partial = true;
}

/** What has to happen between layers: face-down (1b), intrinsic abilities after types (CR 305.6), base P/T after 7b (CR 208.4b). */
function afterLayer(layer: Layer, bf: Derived[], retype: Set<ObjId>): void {
  if (layer === '1') {
    for (const d of bf) if (d.faceDown) applyFaceDown(d);
  } else if (layer === '4') {
    for (const d of bf) {
      if (!retype.has(d.id)) continue;
      // Printed and effect-made abilities stay; the intrinsic ones follow the land types now.
      d.abilities = [...d.abilities.filter((a) => a.origin.k !== 'intrinsic'), ...intrinsicAbilities(d)];
      d.keywords = keywordsOf(d.abilities);
    }
  } else if (layer === '7b') {
    for (const d of bf) {
      d.basePower = d.power;
      d.baseToughness = d.toughness;
    }
  }
}
