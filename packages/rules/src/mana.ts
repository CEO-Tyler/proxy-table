// Mana pools and mana abilities (CR 106, 605).
//
// A mana ability is an activated ability marked mana: true in the IR. It never uses the stack
// (CR 605.3b): activating it pays its cost, adds ManaUnits to the pool and is done. This file
// also holds the small pieces the cost code shares: reading a mana ability's cost and result,
// the check of a spending restriction (CR 106.6) and a minimal ObjectFilter matcher.
//
// Supported mana abilities (Stage 1): the cost is {T}, {Q}, sacrificing the source, paying
// life and removing counters from the source; the effect is "add mana" steps with a fixed
// number. Anything else (a mana cost, "deals damage to you", "for each ...") is reported as
// unsupported and never offered or planned: the players use a fix for it.
import { chosenOf, manaOfChosen, type Chosen } from './chosen.js';
import type { Color } from '@proxytable/shared';
import { countersOf } from './filterMore.js';
import { allChars, chars, controllerOf } from './characteristics.js';
import { clone } from './clone.js';
import { identity } from './commander.js';
import type { ManaSource, Outcome, Refusal } from './contracts.js';
import { emit } from './events.js';
import type { AbilityOf, ObjectFilter, Quantity, SpendRestrictionIR } from './ir.js';
import type { CardLibrary, DefKey } from './library.js';
import type { Derived, GameObject, GameState, ManaType, ManaUnit, ObjId, Seat } from './state.js';
import { COLORS, findObject, hasKeyword, isSummoningSick, makeMoveRequest, playerOf } from './state.js';
import { activateForbidden, cantBeSacrificed, lifeLocked } from './playerRules.js';
import { activationLimitProblem } from './restrictions.js';
import { condition } from './triggers.js';
import { moveObject } from './zones.js';

export function refuse(reason: string): Refusal {
  return { ok: false, reason, fix: null };
}

// ---------------------------------------------------------------------------------------------
// Reading a mana ability
// ---------------------------------------------------------------------------------------------

/** What an activated mana ability costs and makes, in the terms this module can carry out. */
export interface ManaAbilityInfo {
  /** Index in the object's Derived.abilities. */
  index: number;
  tap: boolean;
  untap: boolean;
  sacrificeSelf: boolean;
  life: number;
  removeCounters: { kind: string; n: number }[];
  /** Each entry is one possible result of one activation, in the order a choice indexes. */
  options: ManaType[][];
  restriction: SpendRestrictionIR | null;
  /** The mana stays in the pool as steps and phases end, until end of turn (CR 500.5). */
  keep?: true;
  oncePerTurn: boolean;
  /** null when this module can carry the ability out; otherwise why not. */
  unsupported: string | null;
}

/** The most mana "in any combination" a mana ability's choices are listed for (35 ways of three among five colors). */
const MAX_COMBINATION = 3;

const num = (q: Quantity): number | null => (typeof q === 'number' && Number.isInteger(q) && q >= 0 ? q : null);

/** The colors of the commander identity of a seat's commanders (the mana of "commander identity" abilities). */
function identityColors(state: GameState, lib: CardLibrary, seat: Seat): Color[] {
  const defs: DefKey[] = Object.values(state.cards).filter((c) => c.commander && c.owner === seat).map((c) => c.def);
  return identity(lib, defs);
}

/** The ways one addMana step can come out. Any color means one color, n times (CR 106.8 aside). */
function stepOptions(state: GameState, lib: CardLibrary, seat: Seat, choices: readonly (readonly string[])[] | 'anyColor' | 'commanderIdentity', n: number, combination = false): ManaType[][] {
  if (combination) {
    // "n mana in any combination": every multiset of n among the choices (CR 106.1).
    const each: ManaType[][] = choices === 'anyColor' ? COLORS.map((c) => [c]) : choices === 'commanderIdentity' ? identityColors(state, lib, seat).map((c) => [c]) : choices.map((c) => [...c] as ManaType[]);
    let out: { from: number; made: ManaType[] }[] = [{ from: 0, made: [] }];
    for (let k = 0; k < n; k++) out = out.flatMap((o) => each.slice(o.from).map((c, j) => ({ from: o.from + j, made: [...o.made, ...c] })));
    return each.length === 0 ? [[]] : out.map((o) => o.made);
  }
  const rep = (c: readonly string[]): ManaType[] => Array.from({ length: n }, () => c as readonly string[]).flat() as ManaType[];
  if (choices === 'anyColor') return COLORS.map((c) => rep([c]));
  if (choices === 'commanderIdentity') {
    const colors = identityColors(state, lib, seat);
    // No color in the identity: no mana at all (CR 106.5).
    return colors.length === 0 ? [[]] : colors.map((c) => rep([c]));
  }
  return choices.length === 0 ? [[]] : choices.map((c) => rep(c));
}

/**
 * The reading of ability index of d, or null when it is not an activated mana ability. seat is
 * the controller (commander identity depends on it).
 */
export function readManaAbility(state: GameState, lib: CardLibrary, d: Derived, index: number): ManaAbilityInfo | null {
  const entry = d.abilities[index];
  if (!entry || entry.ir.kind !== 'activated' || !entry.ir.mana) return null;
  const ir: AbilityOf<'activated'> = entry.ir;
  const info: ManaAbilityInfo = {
    index, tap: ir.cost.tap === true, untap: ir.cost.untap === true, sacrificeSelf: false, life: 0, removeCounters: [],
    options: [[]], restriction: null, oncePerTurn: ir.limit === 'oncePerTurn', unsupported: null,
  };
  const bad = (why: string): void => { info.unsupported ??= why; };
  if (ir.zone !== undefined && ir.zone !== 'battlefield') bad('it works from another zone');
  if ((ir.cost.mana?.length ?? 0) > 0) bad('it costs mana');
  if (ir.who !== undefined) bad('other players may activate it');
  for (const part of ir.cost.parts) {
    if (part.k === 'sacrifice' && part.what.t === 'self') info.sacrificeSelf = true;
    else if (part.k === 'life' && num(part.n) !== null) info.life += num(part.n) as number;
    else if (part.k === 'removeCounters' && num(part.n) !== null) info.removeCounters.push({ kind: part.kind, n: num(part.n) as number });
    else bad('its cost has a part the engine cannot pay by itself');
  }
  let options: ManaType[][] = [[]];
  let steps = 0;
  for (const step of ir.effect.steps) {
    if (step.op !== 'addMana') { bad('it does more than add mana'); continue; }
    // "Add {R} for each charge counter on ~": counted as the ability is activated, before its cost is paid (CR 605.3b, 608.2h).
    const counted = typeof step.n === 'object' && 'countersOn' in step.n && step.n.countersOn.t === 'self' ? countersOf(d.counters, step.n.kind) : null;
    const n = num(step.n) ?? counted;
    if (n === null) { bad('the amount of mana depends on the game'); continue; }
    // More ways than a list of choices can show: the players add it with a fix.
    if (step.combination && n > MAX_COMBINATION) { bad('it adds ' + n + ' mana in any combination'); continue; }
    if (step.restriction) info.restriction = restrictionWith(step.restriction, chosenOf(d));
    if (step.keep) info.keep = true;
    const here = stepOptions(state, lib, d.controller, step.choices === 'chosenColor' ? manaOfChosen(d) : step.choices, n, step.combination === true);
    const next = new Map<string, ManaType[]>();
    for (const a of options) for (const b of here) next.set([...a, ...b].join(','), [...a, ...b]);
    options = [...next.values()];
    steps++;
  }
  if (steps === 0) bad('it adds no mana');
  info.options = options;
  return info;
}

// ---------------------------------------------------------------------------------------------
// Filters and spending restrictions (CR 106.6)
// ---------------------------------------------------------------------------------------------

const compare = (cmp: string, a: number, b: number): boolean =>
  cmp === '<' ? a < b : cmp === '<=' ? a <= b : cmp === '=' ? a === b : cmp === '>=' ? a >= b : cmp === '>' ? a > b : a !== b;

/**
 * Whether d fits the description. A deliberately small matcher for Stage 1 (types, subtypes,
 * supertypes, colors, numbers, name, keyword, token, commander); the fields that need the
 * ability's source or controller (controller, other, nameIsSelf) are checked only when ctx
 * gives them. Unknown fields are ignored, never a reason to refuse.
 */
export function matchesFilter(f: ObjectFilter, d: Derived, ctx: { controller?: Seat; source?: ObjId | null } = {}): boolean {
  if (f.types && !f.types.some((t) => d.types.includes(t))) return false;
  if (f.subtypes && !f.subtypes.some((s) => d.subtypes.some((x) => x.toLowerCase() === s.toLowerCase()))) return false;
  if (f.allTypes && !f.allTypes.every((t) => d.types.includes(t))) return false;
  if (f.allSubtypes && !f.allSubtypes.every((s) => d.subtypes.some((x) => x.toLowerCase() === s.toLowerCase()))) return false;
  if (f.supertypes && !f.supertypes.some((s) => d.supertypes.includes(s))) return false;
  if (f.colors && !f.colors.some((c) => d.colors.includes(c))) return false;
  if (f.colorless && d.colors.length > 0) return false;
  // "multicolored spells", "spells with three or more colors" (CR 105.2).
  if (f.colorCount && !({ '<': d.colors.length < f.colorCount[1], '<=': d.colors.length <= f.colorCount[1], '=': d.colors.length === f.colorCount[1], '>=': d.colors.length >= f.colorCount[1], '>': d.colors.length > f.colorCount[1], '!=': d.colors.length !== f.colorCount[1] })[f.colorCount[0]]) return false;
  // "a creature with a +1/+1 counter on it", "a damaged creature" (CR 122.1, 120.3).
  if (f.counters && !((n: number) => (f.counters?.n ? ({ '<': n < f.counters.n[1], '<=': n <= f.counters.n[1], '=': n === f.counters.n[1], '>=': n >= f.counters.n[1], '>': n > f.counters.n[1], '!=': n !== f.counters.n[1] })[f.counters.n[0]] : n >= 1))(countersOf(d.counters, f.counters.kind))) return false;
  if (f.damaged && d.damage <= 0) return false;
  if (f.not && matchesFilter(f.not, d, ctx)) return false;
  if (f.controller && ctx.controller !== undefined && f.controller !== 'any') {
    if ((f.controller === 'you') !== (d.controller === ctx.controller)) return false;
  }
  if (f.tapped !== undefined && d.tapped !== f.tapped) return false;
  if (f.other && ctx.source !== undefined && ctx.source !== null && d.id === ctx.source) return false;
  if (f.token !== undefined && (d.kind === 'token') !== f.token) return false;
  if (f.commander !== undefined && d.commander !== f.commander) return false;
  if (f.keyword && !hasKeyword(d, f.keyword)) return false;
  if (f.power && (d.power === null || !compare(f.power[0], d.power, f.power[1]))) return false;
  if (f.toughness && (d.toughness === null || !compare(f.toughness[0], d.toughness, f.toughness[1]))) return false;
  if (f.manaValue && !compare(f.manaValue[0], d.manaValue, f.manaValue[1])) return false;
  if (f.nameIsSelf && ctx.source !== undefined && ctx.source !== null && d.id !== ctx.source) return false;
  if (f.name !== undefined && d.name !== f.name) return false;
  return true;
}

/**
 * The fields of a description that maySpend can tell of a spell, or of an ability's source, with
 * nothing but its values. Any other field (one that needs the source, the battlefield or the turn)
 * is not understood there.
 */
const SPEND_FIELDS: ReadonlySet<string> = new Set([
  'types', 'subtypes', 'allTypes', 'allSubtypes', 'supertypes', 'colors', 'colorless', 'colorCount', 'not', 'token', 'commander',
  'keyword', 'power', 'toughness', 'manaValue', 'name',
]);

/** Whether every field of f (and of what it excludes) is one maySpend can tell. */
function spendUnderstood(f: ObjectFilter): boolean {
  for (const [key, value] of Object.entries(f)) {
    if (value === undefined) continue;
    if (!SPEND_FIELDS.has(key)) return false;
  }
  return f.not === undefined || spendUnderstood(f.not);
}

/**
 * A spending restriction as the mana carries it (CR 106.6): "of the chosen type" (color, name) is
 * what was chosen for the source as the mana was made (CR 607.2d, chosen.ts), written into the
 * description, so that the mana keeps it when its source leaves or its choice is changed. With no
 * such choice the field stays, and maySpend then lets the mana pay for nothing it describes.
 */
export function restrictionWith(r: SpendRestrictionIR, c: Chosen): SpendRestrictionIR {
  if (r.k === 'manual' || r.filter === undefined) return r;
  const fill = (f: ObjectFilter): ObjectFilter => {
    const out: ObjectFilter = { ...f };
    if (out.chosenType && out.subtypes === undefined && c.types !== undefined && c.types.length > 0) { delete out.chosenType; out.subtypes = [...c.types]; }
    if (out.chosenColor && out.colors === undefined && c.color !== undefined) { delete out.chosenColor; out.colors = [c.color]; }
    if (out.chosenName && out.name === undefined && c.name !== undefined) { delete out.chosenName; out.name = c.name; }
    if (out.not) out.not = fill(out.not);
    return out;
  };
  return { ...r, filter: fill(r.filter) };
}

/** What a payment is for: the object on the stack and the thing it counts as for a restriction. */
export interface PayTarget { kind: 'spell' | 'ability'; d: Derived | null }

/** The target for forObj: a spell is itself, an ability is its source as it was (CR 113.7a). null: not known. */
export function payTargetOf(state: GameState, lib: CardLibrary, forObj: ObjId | null): PayTarget | null {
  if (forObj === null) return null;
  const obj = findObject(state, forObj);
  if (!obj) return null;
  if (obj.stack && obj.stack.kind !== 'spell') return { kind: 'ability', d: obj.stack.sourceLki };
  return { kind: 'spell', d: obj.kind === 'ability' ? null : chars(state, lib, forObj) };
}

/**
 * Whether this unit may be spent on target (CR 106.6). Unrestricted mana always may. A
 * restriction the engine cannot read ('manual') is shown to the player, not enforced. With no
 * target (a cost not tied to a stack object) only unrestricted and manual mana may be spent.
 */
export function maySpend(unit: ManaUnit, target: PayTarget | null): boolean {
  const r = unit.restriction;
  if (r === null || r.k === 'manual') return true;
  if (target === null) return false;
  // A description with a part that cannot be told here fits nothing: what the engine cannot check must
  // not let the mana pay for more than its text allows (CR 106.6). The players can add mana with a fix.
  const fits = (filter: ObjectFilter | undefined): boolean => filter === undefined || (target.d !== null && spendUnderstood(filter) && matchesFilter(filter, target.d));
  if (r.k === 'spells') return target.kind === 'spell' && fits(r.filter);
  if (r.k === 'abilities') return target.kind === 'ability' && fits(r.filter);
  // "to cast artifact spells or activate abilities": the abilities may be anything's.
  if (r.anyAbility && target.kind === 'ability') return true;
  return fits(r.filter);
}

// ---------------------------------------------------------------------------------------------
// Activating
// ---------------------------------------------------------------------------------------------

/** Whether the creature may use {T} or {Q} (CR 302.6). */
export function sickForTap(state: GameState, obj: GameObject, d: Derived): boolean {
  return d.types.includes('creature') && !hasKeyword(d, 'haste') && isSummoningSick(state, obj);
}

/**
 * Whether seat could activate this ability now, ignoring timing (priority): the source's
 * condition (CR 605.1, 302.6, 118.3). On success gives what the caller needs.
 */
export function checkActivation(state: GameState, lib: CardLibrary, seat: Seat, id: ObjId, index: number): { ok: true; obj: GameObject; d: Derived; info: ManaAbilityInfo } | Refusal {
  const obj = findObject(state, id);
  if (!obj || obj.zone !== 'battlefield') return refuse('That is not on the battlefield.');
  if (controllerOf(state, lib, obj) !== seat) return refuse('You do not control that.');
  const d = chars(state, lib, id);
  const info = readManaAbility(state, lib, d, index);
  if (!info) return refuse(d.name + ' has no mana ability with that number.');
  if (info.unsupported) return refuse('The engine cannot activate this mana ability by itself (' + info.unsupported + '). Use a fix to add the mana.');
  if (info.tap && obj.status.tapped) return refuse(d.name + ' is already tapped.');
  if (info.untap && !obj.status.tapped) return refuse(d.name + ' is not tapped.');
  if ((info.tap || info.untap) && sickForTap(state, obj, d)) return refuse(d.name + ' came under your control this turn, so it cannot use {T} yet.');
  if (info.oncePerTurn && obj.usedAbilities.includes(index)) return refuse('That ability was already used this turn.');
  // CR 602.5b: "Activate only during combat", "only twice each turn", "only if ..." hold for mana abilities too (CR 605.1a).
  const ir = d.abilities[index]?.ir;
  if (ir && ir.kind === 'activated') {
    const limit = activationLimitProblem(state, ir, index, obj.usedAbilities);
    if (limit !== null) return refuse(limit);
    if (ir.cond && condition(state, lib, ir.cond, { controller: seat, source: id }) === false) return refuse('That ability cannot be activated now: its condition does not hold.');
  }
  if (info.life > playerOf(state, seat).life) return refuse('You do not have enough life.');
  // CR 602.5, 605.1a, 101.2: rules in force about activating, paying life (CR 119.8) and sacrificing (CR 614.17b).
  const banned = activateForbidden(state, lib, seat, d);
  if (banned !== null) return refuse(banned);
  if (info.life > 0 && lifeLocked(state, lib, seat, 'lose', 'payment')) return refuse("Your life total can't change, so you can't pay life.");
  if (info.sacrificeSelf && cantBeSacrificed(state, lib, id)) return refuse(d.name + " can't be sacrificed.");
  for (const c of info.removeCounters) if ((obj.counters[c.kind] ?? 0) < c.n) return refuse(d.name + ' does not have enough ' + c.kind + ' counters.');
  return { ok: true, obj, d, info };
}

/** The index in info.options a choice names; refuses when it is needed and missing or out of range. */
export function pickOption(info: ManaAbilityInfo, choice: number | null): number | Refusal {
  if (choice === null) return info.options.length === 1 ? 0 : refuse('Choose which mana this ability adds.');
  if (!Number.isInteger(choice) || choice < 0 || choice >= info.options.length) return refuse('That is not one of the choices this ability offers.');
  return choice;
}

/** The index of the option that adds exactly these types (in any order), or -1. */
export function optionFor(info: ManaAbilityInfo, produce: readonly ManaType[]): number {
  const key = [...produce].sort().join('');
  return info.options.findIndex((o) => [...o].sort().join('') === key);
}

/** The mana one activation adds, without adding it. */
export function unitsOf(d: Derived, info: ManaAbilityInfo, option: number): ManaUnit[] {
  const snow = d.supertypes.includes('snow');
  return (info.options[option] as ManaType[]).map((type) => ({
    type, snow, source: d.id, restriction: info.restriction === null ? null : clone(info.restriction), ...(info.keep ? { keep: true as const } : {}),
  }));
}

/**
 * Activates without the timing check: payment calls this while the 'pay' prompt is answered
 * (the prompt is already gone by then). CR 605.3b: resolves at once.
 */
export function activateNow(state: GameState, lib: CardLibrary, seat: Seat, id: ObjId, index: number, choice: number | null): Outcome {
  const checked = checkActivation(state, lib, seat, id, index);
  if (!checked.ok) return checked;
  const { obj, d, info } = checked;
  const option = pickOption(info, choice);
  if (typeof option !== 'number') return option;
  // Costs (CR 602.2b, 118.3), then the mana.
  if (info.tap) { obj.status.tapped = true; emit(state, 'public', { k: 'tap', obj: id }); }
  if (info.untap) { obj.status.tapped = false; emit(state, 'public', { k: 'untap', obj: id }); }
  const ir = d.abilities[index]?.ir;
  // Once a turn, or so many times a turn (restrictions.ts counts the entries).
  if (info.oncePerTurn || (ir?.kind === 'activated' && ir.perTurn !== undefined)) obj.usedAbilities.push(index);
  if (info.life > 0) {
    playerOf(state, seat).life -= info.life;
    emit(state, 'public', { k: 'life', seat, delta: -info.life, cause: 'payment' });
  }
  for (const c of info.removeCounters) {
    const left = (obj.counters[c.kind] ?? 0) - c.n;
    if (left > 0) obj.counters[c.kind] = left; else delete obj.counters[c.kind];
    emit(state, 'public', { k: 'counters', on: { obj: id }, kind: c.kind, delta: -c.n, by: seat });
  }
  const units = unitsOf(d, info, option);
  if (info.sacrificeSelf) moveObject(state, lib, makeMoveRequest(id, 'graveyard', 'sacrifice'));
  addMana(state, seat, units);
  emit(state, 'public', { k: 'mana', seat, source: id, added: units.map((u) => u.type), activated: true });
  return { ok: true };
}

/** Whether seat has a 'pay' prompt open (CR 605.3a). */
function payingNow(state: GameState, seat: Seat): boolean {
  const group = state.pending;
  return group !== null && group.prompts.some((p, i) => group.answers[i] === null && p.seat === seat && p.body.k === 'pay');
}

export function activateManaAbility(state: GameState, lib: CardLibrary, seat: Seat, obj: ObjId, ability: number, choice: number | null): Outcome {
  if (state.turn.priority !== seat && !payingNow(state, seat)) return refuse('You can activate a mana ability when you have priority or are paying a cost.');
  return activateNow(state, lib, seat, obj, ability, choice);
}

// ---------------------------------------------------------------------------------------------
// What could be activated
// ---------------------------------------------------------------------------------------------

/** A ManaSource with what the planner also needs. */
export interface ManaSourceDetail extends ManaSource {
  snow: boolean;
  creature: boolean;
  restriction: SpendRestrictionIR | null;
  tap: boolean;
  life: number;
}

export function manaSourcesDetailed(state: GameState, lib: CardLibrary, seat: Seat): ManaSourceDetail[] {
  const found: ManaSourceDetail[] = [];
  for (const d of allChars(state, lib, 'battlefield')) {
    if (d.controller !== seat) continue;
    d.abilities.forEach((_a, index) => {
      const checked = checkActivation(state, lib, seat, d.id, index);
      if (!checked.ok) return;
      const { info } = checked;
      const produces = info.options.filter((o) => o.length > 0);
      if (produces.length === 0) return;
      found.push({
        source: d.id, ability: index, produces,
        costly: info.sacrificeSelf || info.life > 0 || info.removeCounters.length > 0,
        isLand: d.types.includes('land'),
        snow: d.supertypes.includes('snow'), creature: d.types.includes('creature'),
        restriction: info.restriction, tap: info.tap || info.untap, life: info.life,
      });
    });
  }
  return found;
}

export function manaSources(state: GameState, lib: CardLibrary, seat: Seat): ManaSource[] {
  return manaSourcesDetailed(state, lib, seat);
}

// ---------------------------------------------------------------------------------------------
// The pool
// ---------------------------------------------------------------------------------------------

export function addMana(state: GameState, seat: Seat, units: readonly ManaUnit[]): void {
  const pool = playerOf(state, seat).pool;
  for (const u of units) pool.push({ type: u.type, snow: u.snow, source: u.source, restriction: u.restriction === null ? null : clone(u.restriction), ...(u.keep ? { keep: true as const } : {}) });
}

export function emptyPools(state: GameState, all = true): void {
  for (const p of state.players) p.pool = all ? [] : p.pool.filter((u) => u.keep === true);
}

