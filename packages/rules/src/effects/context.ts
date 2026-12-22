// What every executor shares (effects.ts drives, effects/*.ts carry out): the instruction queue and
// the resolution in progress (Run, Memo), asking a question, and the lookups that work out what an
// instruction speaks of: objects, players, numbers, conditions.
import { ask } from '../agenda.js';
import { effectSteps, isLegalTarget, sourceDerivedOf, targetSlots } from '../casting.js';
import { allChars, chars, controllerOf } from '../characteristics.js';
import { emit } from '../events.js';
import type { Duration, EffectIR, ObjectFilter, PlayerRef, Quantity, Ref, StepIR } from '../ir.js';
import { matchesObjectFilter } from '../layers.js';
import type { CardLibrary } from '../library.js';
import type { Answer, Prompt, PromptGroup } from '../prompts.js';
import { newId } from '../rng.js';
import type { Binding, ContinuousEffect, Derived, EffectDuration, GameObject, GameState, Json, Modification, MoveRequest, ObjId, RuleEffect, Seat, StackData, Target, TaskOf, ZoneName } from '../state.js';
import { apnapOrder, findObject, getObject, isPlaying, makeMoveRequest, opponentsOf, happened, stamp, zoneList } from '../state.js';
import * as zones from '../zones.js';
import type { ResultLog } from './results.js';
import { resultAmount, resultObjects } from './results.js';

/** An instruction in the queue: the IR's own, or the reflexive trigger a "when you do" leaves behind (CR 603.12). */
export type QStep = StepIR | { op: '_reflexive'; effect: EffectIR; text: string };

export interface Memo {
  obj: ObjId | null;
  started: boolean;
  q: QStep[];
  sub: number;
  scr: Json;
  /** The game as it was when the first instruction began (fingerprint), to tell a resolution that changed nothing; null: no instructions. */
  mark: number | null;
  asked: number | null;
  them: ObjId[];
  /** While the next instruction asks "if you can't": the game as it was before this one (fingerprint). */
  pre?: number | null;
  /** Whether the instruction just carried out changed anything; null or absent when nobody watched. */
  did?: boolean | null;
  /** Whether the payment the last "counter ... unless" offered was made; null or absent when none was offered. */
  paid?: boolean | null;
  /** What the instructions so far really did, for "this way" (results.ts). */
  res?: ResultLog;
}

/** Everything one instruction needs. */
export interface Run {
  state: GameState;
  lib: CardLibrary;
  /** Set by a lookup that could not tell who or what the instruction speaks of (not: found nobody): whom it could not tell. */
  blind?: string | null;
  t: TaskOf<'resolveTop'>;
  memo: Memo;
  obj: GameObject;
  st: StackData;
  you: Seat;
  /** What "~" is: the spell itself, or the source of the ability if it still exists. */
  self: ObjId | null;
}

export type Out = 'next' | 'asked' | QStep[];

/** The instruction of an op (the IR member that has it; some members carry several ops), as a switch on op narrows it. */
type Having<S, K> = S extends { op: infer O } ? (Extract<O, K> extends never ? never : S) : never;
export type StepOf<K extends QStep['op']> = Having<QStep, K> & { op: K };

/** Carries out one instruction (effects.ts has the table of them): 'next', 'asked', or the instructions that replace it. */
export type Executor<K extends QStep['op']> = (run: Run, step: StepOf<K>, answers: Answer[] | null) => Out;

export const MANUAL = (text: string): QStep[] => [{ op: 'manual', text }];

/** Asks, and queues this task to come back with the answers. */
export function askFor(run: Run, prompts: Prompt | Prompt[], order: PromptGroup['order'] = 'sequential'): 'asked' {
  run.memo.asked = run.t.stage + 1;
  ask(run.state, prompts, { ...run.t, stage: run.t.stage + 1, memo: run.memo as unknown as Record<string, Json> }, order);
  return 'asked';
}

// ---------------------------------------------------------------------------------------------
// What an instruction speaks of
// ---------------------------------------------------------------------------------------------

/** The source of the resolving object as it is, or as it last was (CR 113.7a, 608.2h). */
export function sourceDerived(run: Run): Derived | null {
  return sourceDerivedOf(run.state, run.lib, run.obj);
}

export function bindingObj(b: Binding | undefined): ObjId | null {
  return b && 'obj' in b ? b.obj : null;
}

/** The targets chosen for requirement i that are still legal (CR 608.2b: the others are left out). */
export function legalTargets(run: Run, i: number): Target[] {
  // The chosen targets are listed in the order of the requirements of the chosen modes (CR 700.2).
  const slots = targetSlots(effectSteps(run.state, run.lib, run.obj), run.st.modes);
  return chosenAt(run, slots.findIndex((slot) => slot.i === i));
}

/** The same by place in the list of chosen targets, for code that looks through all of them. */
export function chosenAt(run: Run, at: number): Target[] {
  const req = targetSlots(effectSteps(run.state, run.lib, run.obj), run.st.modes)[at]?.req ?? null;
  return (run.st.targets[at] ?? []).filter((target) => isLegalTarget(run.state, run.lib, run.obj, req, target));
}

/** The objects a reference names right now, in a stable order. */
export function objectsOf(run: Run, ref: Ref): ObjId[] {
  const { state, lib } = run;
  switch (ref.t) {
    case 'self': return run.self !== null ? [run.self] : [];
    case 'target': return legalTargets(run, ref.i).flatMap((t) => ('obj' in t ? [t.obj] : []));
    case 'it': return run.memo.them.filter((id) => findObject(state, id) !== undefined);
    case 'bound': {
      const b = run.st.bindings[ref.name];
      if (b === undefined) run.blind = 'which object the text means';
      const id = bindingObj(b);
      return id !== null && findObject(state, id) ? [id] : [];
    }
    case 'each': {
      const seen = spokenOf(run, ref.filter);
      if (seen === null) return [];
      const zone = seen.filter.zone ?? 'battlefield';
      return allChars(state, lib, zone).filter((d) => (seen.seat === undefined || d.controller === seen.seat) && matchesObjectFilter(state, seen.filter, d, run.you, run.self)).map((d) => d.id);
    }
    case 'enchanted': case 'equipped': {
      const src = run.self !== null ? findObject(state, run.self) : undefined;
      const to = src ? src.attachedTo : run.st.sourceLki?.attachedTo ?? null;
      return to && 'obj' in to && findObject(state, to.obj) ? [to.obj] : [];
    }
    case 'player': return [];
    case 'result': return resultObjects(run, ref.of, ref.only, ref.yours);
  }
}

/**
 * A filter about "defending player" or "that player" with that player worked out: the filter
 * without the word and the seat it means, or null when nobody is meant right now.
 */
export function spokenOf(run: Run, f: ObjectFilter): { filter: ObjectFilter; seat?: Seat } | null {
  if (f.controller !== 'defendingPlayer' && f.controller !== 'thatPlayer') return { filter: f };
  const seat = players(run, f.controller)[0];
  if (seat === undefined) return null;
  const { controller: _c, ...rest } = f;
  return { filter: rest, seat };
}

/** The players a reference names: a player target, a bound player, a PlayerRef. */
export function playersOfRef(run: Run, ref: Ref): Seat[] {
  switch (ref.t) {
    case 'target': return legalTargets(run, ref.i).flatMap((t) => ('player' in t ? [t.player] : []));
    case 'bound': {
      const b = run.st.bindings[ref.name];
      return b && 'player' in b && isPlaying(run.state, b.player) ? [b.player] : [];
    }
    case 'player': return players(run, ref.p);
    default: return [];
  }
}

/** The players a who names, in APNAP order; only players still in the game (CR 800.4a). */
export function players(run: Run, who: PlayerRef, whoRef?: Ref): Seat[] {
  const { state } = run;
  if (whoRef) return playersOfRef(run, whoRef);
  const alive = (seats: Seat[]): Seat[] => seats.filter((s) => isPlaying(state, s));
  switch (who) {
    case 'you': return alive([run.you]);
    case 'eachOpponent': return opponentsOf(state, run.you);
    case 'eachPlayer': return apnapOrder(state);
    case 'targetPlayer': case 'targetOpponent': {
      // Without a whoRef (IR written by hand): the first player among the targets.
      for (let i = 0; i < run.st.targets.length; i++) {
        const seats = chosenAt(run, i).flatMap((t) => ('player' in t ? [t.player] : []));
        if (seats.length > 0) return seats;
      }
      return [];
    }
    case 'defendingPlayer': {
      const b = run.st.bindings.defender;
      if (b && 'player' in b) return alive([b.player]);
      const src = run.self ?? run.st.source;
      const a = state.turn.combat?.attackers.find((x) => x.id === src);
      if (!a) run.blind = 'who the defending player is';
      return a ? alive([a.defender]) : [];
    }
    case 'thatPlayer': {
      const b = run.st.bindings.player;
      if (b && 'player' in b) return alive([b.player]);
      // No event named a player: the player an earlier instruction targeted (the compiler lets nothing else through).
      for (let i = 0; i < run.st.targets.length; i++) {
        const seats = chosenAt(run, i).flatMap((t) => ('player' in t ? [t.player] : []));
        if (seats.length > 0) return seats;
      }
      // A player was targeted and is no longer a legal target: nobody, by the rules (CR 608.2b).
      if (!run.st.targets.some((ts) => ts.some((t) => 'player' in t))) run.blind = 'which player "that player" is';
      return [];
    }
    case 'controllerOfIt': case 'ownerOfIt': {
      const id = run.memo.them.find((x) => findObject(state, x) !== undefined);
      if (id !== undefined) {
        const o = getObject(state, id);
        return alive([who === 'ownerOfIt' ? o.owner : controllerOf(state, run.lib, o)]);
      }
      const lki = run.st.bindings.itLki;
      return lki && 'lki' in lki ? alive([who === 'ownerOfIt' ? lki.lki.owner : lki.lki.controller]) : [];
    }
  }
}

/** The characteristics a reference speaks of, also for an object that is gone (CR 608.2h). */
export function derivedOf(run: Run, ref: Ref): Derived | null {
  const id = objectsOf(run, ref)[0];
  const here = id === undefined ? undefined : findObject(run.state, id);
  // What left the battlefield is spoken of as it last was there (CR 603.10a, 608.2h), not as the card it is now.
  const itLki = run.st.bindings.itLki;
  const past = ref.t === 'self' ? run.st.sourceLki : ref.t === 'it' && itLki && 'lki' in itLki ? itLki.lki : null;
  if (past && (!here || here.zone !== 'battlefield')) return past;
  if (id !== undefined) return chars(run.state, run.lib, id);
  return past;
}

/** A number, worked out now (CR 608.2h); null when the engine cannot tell. */
export function quantity(run: Run, q: Quantity): number | null {
  if (typeof q === 'number') return q;
  if ('x' in q) return run.st.x ?? 0;
  if ('count' in q) {
    const seen = spokenOf(run, q.count);
    if (seen === null) return null;
    const zone = seen.filter.zone ?? 'battlefield';
    return allChars(run.state, run.lib, zone).filter((d) => (seen.seat === undefined || d.controller === seen.seat) && matchesObjectFilter(run.state, seen.filter, d, run.you, run.self)).length;
  }
  if ('times' in q) {
    const n = quantity(run, q.of);
    return n === null ? null : n * q.times;
  }
  if ('happened' in q) return happened(run.state, q.happened, q.who, run.you);
  if ('result' in q) return resultAmount(run, q);
  if ('total' in q) {
    const seen = spokenOf(run, q.of);
    if (seen === null) return null;
    const of = allChars(run.state, run.lib, seen.filter.zone ?? 'battlefield').filter((d) => (seen.seat === undefined || d.controller === seen.seat) && matchesObjectFilter(run.state, seen.filter, d, run.you, run.self));
    const each = of.map((d) => (q.total === 'manaValue' ? d.manaValue : (q.total === 'power' ? d.power : d.toughness) ?? 0));
    return q.greatest ? each.reduce((a, b) => Math.max(a, b), 0) : each.reduce((a, b) => a + b, 0);
  }
  if ('cards' in q) {
    const seat = players(run, q.of)[0];
    return seat === undefined ? null : zoneList(run.state, q.cards, seat).length;
  }
  if ('stat' in q) {
    const d = derivedOf(run, q.of);
    if (!d) return null;
    return q.stat === 'manaValue' ? d.manaValue : (q.stat === 'power' ? d.power : d.toughness) ?? 0;
  }
  if ('lifeOf' in q) {
    const seat = players(run, q.lifeOf)[0];
    return seat === undefined ? null : run.state.players[seat]?.life ?? null;
  }
  if ('countersOn' in q) {
    const d = derivedOf(run, q.countersOn);
    return d ? d.counters[q.kind] ?? 0 : null;
  }
  if ('targets' in q) return Math.max(0, run.st.targets.reduce((n, ts) => n + ts.length, 0) - 1);
  const b = run.st.bindings[q.bound];
  return b && 'n' in b ? b.n : null;
}

export const whole = (n: number | null): number | null => (n === null ? null : Math.max(0, Math.floor(n)));

export function durationOf(run: Run, dur: Duration): EffectDuration {
  return dur === 'whileSource' && run.self === null ? 'untilEOT' : dur;
}

export function addEffect(run: Run, layer: ContinuousEffect['layer'], objs: ObjId[], modify: Modification, dur: Duration): void {
  const { state } = run;
  if (objs.length === 0) return;
  state.effects.push({
    id: newId(state, 'e', (id) => state.effects.some((e) => e.id === id)),
    layer, timestamp: stamp(state), source: run.self, controller: run.you,
    // CR 611.2c: the set of objects is fixed when the effect begins.
    affected: { locked: [...objs] }, modify, cda: false, duration: durationOf(run, dur), createdTurn: state.turn.number, origin: 'resolved',
  });
}

export function addRule(state: GameState, rule: RuleEffect['rule'], objs: ObjId[], controller: Seat, duration: RuleEffect['duration']): void {
  if (objs.length === 0) return;
  state.ruleEffects.push({ id: newId(state, 'r', (id) => state.ruleEffects.some((e) => e.id === id)), rule, objs: [...objs], controller, duration, createdTurn: state.turn.number });
}

/** Moves objects at the same time (CR 608.2c) and returns the new ids of those that arrived. */
export function moveAll(run: Run, ids: readonly ObjId[], to: ZoneName, cause: MoveRequest['cause'], over: Partial<MoveRequest> = {}): ObjId[] {
  const reqs = ids.filter((id) => findObject(run.state, id) !== undefined).map((id) => makeMoveRequest(id, to, cause, over));
  if (reqs.length === 0) return [];
  return zones.moveObjects(run.state, run.lib, reqs).flatMap((r) => (r.k === 'moved' && r.obj !== null ? [r.obj] : []));
}

export const topOf = (state: GameState, seat: Seat, n: number): ObjId[] => zoneList(state, 'library', seat).slice(-n).reverse();

/** Lets a seat see cards it is looking at (CR 701.20e), and says so, which also makes the action final. */
export function showTo(state: GameState, ids: readonly ObjId[], to: Seat[] | 'all'): void {
  if (ids.length === 0) return;
  for (const id of ids) {
    const o = getObject(state, id);
    if (to === 'all') o.revealedTo = 'all';
    else if (o.revealedTo !== 'all') o.revealedTo = [...new Set([...o.revealedTo, ...to])];
  }
  emit(state, to === 'all' ? 'public' : to, { k: 'reveal', to, objs: [...ids] });
}

export const chosenOf = (answers: Answer[] | null, k: number): ObjId[] => {
  const a = answers?.[k];
  return a && a.k === 'chooseObjects' ? a.objs : [];
};

/** A few words for a prompt about a group of instructions. */
export function describe(e: EffectIR): string {
  const words: Record<string, string> = {
    draw: 'draw', discard: 'discard', mill: 'mill', scry: 'scry', surveil: 'surveil', gainLife: 'gain life', loseLife: 'lose life',
    damage: 'deal damage', destroy: 'destroy', exile: 'exile', sacrifice: 'sacrifice', playerSacrifices: 'sacrifice', returnToHand: 'return to hand',
    move: 'move a card', tap: 'tap', untap: 'untap', counters: 'put or remove counters', token: 'create a token', pump: 'change power and toughness',
    grant: 'grant an ability', control: 'gain control', fight: 'fight', flip: 'flip a coin', proliferate: 'proliferate', prevent: 'prevent damage', goad: 'goad', search: 'search a library', shuffle: 'shuffle', addMana: 'add mana',
    modal: 'choose a mode', choosePlayer: 'choose a player', chooses: 'have a player choose', may: 'an optional part', delayed: 'something later', attach: 'attach', counter: 'counter a spell', pay: 'pay a cost',
    loseGame: 'a player loses the game', winGame: 'a player wins the game', playerRule: 'change what players may do',
    combatRule: 'change how a creature may attack or block', becomeBlocked: 'make an attacker blocked',
    dig: 'look at the top cards of a library', impulse: 'exile the top cards of a library', rule: 'change what a permanent may do', transform: 'transform', if: 'check a condition',
  };
  const parts = e.steps.map((s) => (s.op === 'manual' ? s.text : words[s.op] ?? s.op));
  return parts.join(', then ') || 'do nothing';
}
