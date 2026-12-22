// Carrying out effects (CR 608.2c-m, 609, 610, 701): the executor of the ability IR.
//
// stack.ts hands a resolving spell or ability here once it is known to resolve (its targets are
// checked, its reading confirmed). The instructions run in order (CR 608.2c). Each one is a
// small resumable piece of work, because any of them may have to ask a player something in the
// middle: which card to discard, what to put on the bottom, whether they "may", which mode. The
// program counter lives in the 'resolveTop' task's memo, as plain JSON:
//   q      the instructions still to carry out, the next first; "may", "modal", "pay" and "if"
//          replace themselves by the instructions that follow from the answer
//   sub    how far into the first instruction we are; scr is that instruction's scratch data
//   asked  the task stage at which the answers to an open question arrive (agenda.ts, "the stage
//          rule": run one stage earlier, the instruction asks again for the board as it then is)
//   them   what "it" and "them" mean now: the objects the trigger or the last instruction was about
//
// What the engine cannot do never stalls and never throws: an instruction it has no executor
// for, or whose amount or object it cannot work out, becomes a 'resolveByHand' prompt for that
// part only, and the rest carries on (docs/RULES-ENGINE.md section 2.6).
import type { Color } from '@proxytable/shared';
import { ask, makePrompt, pushTask, takeAnswers } from './agenda.js';
import { PREDEFINED_TOKENS } from './builtin.js';
import { effectSteps, isLegalTarget, isPermanentSpell, modeTexts, sourceDerivedOf, targetSlots } from './casting.js';
import { allChars, chars, controllerOf } from './characteristics.js';
import { clone } from './clone.js';
import { removeFromCombat } from './combat.js';
import * as costs from './costs.js';
import type { Hit } from './damage.js';
import { dealDamage } from './damage.js';
import { emit } from './events.js';
import type {
  AbilityOf, ConditionIR, CostIR, Duration, EffectIR, ObjectFilter, PlayerRef, Quantity, Ref, StepIR, TokenSpec,
} from './ir.js';
import { dataSpan } from './ir.js';
import { matchBody, matchesObjectFilter } from './layers.js';
import type { CardLibrary } from './library.js';
import { defByName, faceValues, findDef, getDef, printedValues } from './library.js';
import type { CardDef } from './library.js';
import { tokenBaseName, tokenEntryFor } from './tokenDefs.js';
import { addMana } from './mana.js';
import { planPayment } from './payment.js';
import { givePriority } from './priority.js';
import type { Answer, Prompt, PromptGroup } from './prompts.js';
import { newId, nextInt } from './rng.js';
import { protectedFrom } from './rules.js';
import { removeFromStack } from './stack.js';
import type {
  Binding, ContinuousEffect, CopiableValues, Derived, EffectDuration, GameObject, GameState, Json, ManaType, Modification, MoveRequest,
  ObjId, RuleEffect, Seat, StackData, StatValue, Target, TaskOf, TokenDef, ZoneName,
} from './state.js';
import {
  COLORS, apnapOrder, countersOn, findObject, getObject, hasKeyword, hasType, isPlaying, makeMoveRequest, objectsIn, opponentsOf,
  happened, stamp, untapOrUnstun, zoneList,
} from './state.js';
import { condition } from './triggers.js';
import * as zones from './zones.js';

/** The most tokens one instruction makes, and the most permanents the engine will fill a battlefield to (docs section 7). */
export const MAX_TOKENS = 100;
export const MAX_BATTLEFIELD = 1000;

/** An instruction in the queue: the IR's own, or the reflexive trigger a "when you do" leaves behind (CR 603.12). */
type QStep = StepIR | { op: '_reflexive'; effect: EffectIR; text: string };

interface Memo {
  obj: ObjId | null;
  started: boolean;
  q: QStep[];
  sub: number;
  scr: Json;
  /** The game as it was when the first instruction began (fingerprint), to tell a resolution that changed nothing; null: no instructions. */
  mark: number | null;
  asked: number | null;
  them: ObjId[];
}

/** Everything one instruction needs. */
interface Run {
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

type Out = 'next' | 'asked' | QStep[];

const MANUAL = (text: string): QStep[] => [{ op: 'manual', text }];

// ---------------------------------------------------------------------------------------------
// The driver
// ---------------------------------------------------------------------------------------------

/**
 * Runs the 'effects' phase of a 'resolveTop' task: carries out the instructions of the stack
 * object from where the memo says, until they are done (then queues the 'finish' phase) or a
 * question is open.
 */
export function runEffects(state: GameState, lib: CardLibrary, t: TaskOf<'resolveTop'>): void {
  const memo = t.memo as unknown as Memo;
  const id = typeof memo.obj === 'string' ? memo.obj : null;
  const obj = id === null ? undefined : findObject(state, id);
  let answers: Answer[] | null = null;
  if (typeof memo.asked === 'number') {
    // An open question of ours: its answers, unless a fix asked for it to be put again.
    if (state.pending && t.stage >= memo.asked) answers = takeAnswers(state).answers;
    memo.asked = null;
  }
  if (!obj || obj.zone !== 'stack' || obj.stack === null) {
    // It left the stack some other way (a fix, its controller leaving): nothing more resolves.
    givePriority(state, state.turn.active);
    return;
  }
  if (memo.started !== true) {
    memo.started = true;
    memo.q = clone(effectSteps(state, lib, obj));
    memo.sub = 0;
    memo.scr = null;
    memo.asked = null;
    // A permanent spell changes the game by entering, after its instructions (an Aura's are only its target).
    memo.mark = memo.q.length > 0 && !(obj.stack.kind === 'spell' && isPermanentSpell(chars(state, lib, obj.id))) ? fingerprint(state, obj.id) : null;
    const it = obj.stack.bindings.it;
    memo.them = it && 'obj' in it ? [it.obj] : [];
  }
  const st = obj.stack;
  const run: Run = {
    state, lib, t, memo, obj, st, you: obj.controller,
    self: st.kind === 'spell' ? obj.id : st.source !== null && findObject(state, st.source) ? st.source : null,
  };
  for (;;) {
    const step = memo.q[0];
    if (!step) break;
    const below = state.agenda.length;
    run.blind = null;
    let out = exec(run, step, answers);
    answers = null;
    if (out === 'asked') return;
    // The instruction speaks of someone or something the engine could not find out (not: found
    // nothing): it is never skipped in silence, the controller does it by hand.
    if (run.blind !== null && !step.op.startsWith('_') && step.op !== 'manual' && !(Array.isArray(out) && out.some((s) => s.op === 'manual'))) {
      out = [...(out === 'next' ? [] : out), { op: 'manual', text: 'The game could not tell ' + run.blind + ' here, so it has not done this: ' + describe({ steps: [step as StepIR] }) }];
    }
    if (out === 'next') memo.q.shift();
    else memo.q.splice(0, 1, ...out);
    memo.sub = 0;
    memo.scr = null;
    if (!findObject(state, obj.id)) {
      givePriority(state, state.turn.active);
      return;
    }
    if (state.pending) {
      // Another module asked on the way (a commander's owner choosing its zone, CR 903.9b):
      // carry on beneath whatever it queued, once that is answered.
      state.agenda.splice(below, 0, { ...t, memo: memo as unknown as Record<string, Json> });
      return;
    }
    // The source may have gone meanwhile.
    run.self = st.kind === 'spell' ? obj.id : st.source !== null && findObject(state, st.source) ? st.source : null;
  }
  // Instructions that left the game exactly as it was: said in the log, so that a silent miss is seen.
  if (typeof memo.mark === 'number' && memo.mark === fingerprint(state, obj.id)) emit(state, 'public', { k: 'noEffect', obj: obj.id });
  pushTask(state, { ...t, phase: 'finish', stage: 0, memo: { obj: obj.id } });
}

/**
 * A number that changes when the game does: every object but the resolving one, the zones, the
 * players (life, counters, mana), the effects in force and what waits to happen. Questions and
 * the log are not part of it.
 */
export function fingerprint(state: GameState, self: ObjId): number {
  const text = JSON.stringify([
    Object.entries(state.objects).filter(([id]) => id !== self), { ...state.zones, stack: state.zones.stack.filter((id) => id !== self) },
    state.players, state.effects, state.replacements, state.ruleEffects, state.shields ?? [], state.delayed, state.pendingTriggers,
    state.turn.combat, state.turn.extraTurns, state.stage,
  ]);
  // FNV-1a, 32 bits.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** Asks, and queues this task to come back with the answers. */
function askFor(run: Run, prompts: Prompt | Prompt[], order: PromptGroup['order'] = 'sequential'): 'asked' {
  run.memo.asked = run.t.stage + 1;
  ask(run.state, prompts, { ...run.t, stage: run.t.stage + 1, memo: run.memo as unknown as Record<string, Json> }, order);
  return 'asked';
}

// ---------------------------------------------------------------------------------------------
// What an instruction speaks of
// ---------------------------------------------------------------------------------------------

/** The source of the resolving object as it is, or as it last was (CR 113.7a, 608.2h). */
function sourceDerived(run: Run): Derived | null {
  return sourceDerivedOf(run.state, run.lib, run.obj);
}

function bindingObj(b: Binding | undefined): ObjId | null {
  return b && 'obj' in b ? b.obj : null;
}

/** The targets chosen for requirement i that are still legal (CR 608.2b: the others are left out). */
function legalTargets(run: Run, i: number): Target[] {
  // The chosen targets are listed in the order of the requirements of the chosen modes (CR 700.2).
  const slots = targetSlots(effectSteps(run.state, run.lib, run.obj), run.st.modes);
  return chosenAt(run, slots.findIndex((slot) => slot.i === i));
}

/** The same by place in the list of chosen targets, for code that looks through all of them. */
function chosenAt(run: Run, at: number): Target[] {
  const req = targetSlots(effectSteps(run.state, run.lib, run.obj), run.st.modes)[at]?.req ?? null;
  return (run.st.targets[at] ?? []).filter((target) => isLegalTarget(run.state, run.lib, run.obj, req, target));
}

/** The objects a reference names right now, in a stable order. */
function objectsOf(run: Run, ref: Ref): ObjId[] {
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
  }
}

/**
 * A filter about "defending player" or "that player" with that player worked out: the filter
 * without the word and the seat it means, or null when nobody is meant right now.
 */
function spokenOf(run: Run, f: ObjectFilter): { filter: ObjectFilter; seat?: Seat } | null {
  if (f.controller !== 'defendingPlayer' && f.controller !== 'thatPlayer') return { filter: f };
  const seat = players(run, f.controller)[0];
  if (seat === undefined) return null;
  const { controller: _c, ...rest } = f;
  return { filter: rest, seat };
}

/** The players a reference names: a player target, a bound player, a PlayerRef. */
function playersOfRef(run: Run, ref: Ref): Seat[] {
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
function players(run: Run, who: PlayerRef, whoRef?: Ref): Seat[] {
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
function derivedOf(run: Run, ref: Ref): Derived | null {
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
function quantity(run: Run, q: Quantity): number | null {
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
  const b = run.st.bindings[q.bound];
  return b && 'n' in b ? b.n : null;
}

const whole = (n: number | null): number | null => (n === null ? null : Math.max(0, Math.floor(n)));

function durationOf(run: Run, dur: Duration): EffectDuration {
  return dur === 'whileSource' && run.self === null ? 'untilEOT' : dur;
}

function addEffect(run: Run, layer: ContinuousEffect['layer'], objs: ObjId[], modify: Modification, dur: Duration): void {
  const { state } = run;
  if (objs.length === 0) return;
  state.effects.push({
    id: newId(state, 'e', (id) => state.effects.some((e) => e.id === id)),
    layer, timestamp: stamp(state), source: run.self, controller: run.you,
    // CR 611.2c: the set of objects is fixed when the effect begins.
    affected: { locked: [...objs] }, modify, cda: false, duration: durationOf(run, dur), createdTurn: state.turn.number, origin: 'resolved',
  });
}

function addRule(state: GameState, rule: RuleEffect['rule'], objs: ObjId[], controller: Seat, duration: RuleEffect['duration']): void {
  if (objs.length === 0) return;
  state.ruleEffects.push({ id: newId(state, 'r', (id) => state.ruleEffects.some((e) => e.id === id)), rule, objs: [...objs], controller, duration, createdTurn: state.turn.number });
}

/** Moves objects at the same time (CR 608.2c) and returns the new ids of those that arrived. */
function moveAll(run: Run, ids: readonly ObjId[], to: ZoneName, cause: MoveRequest['cause'], over: Partial<MoveRequest> = {}): ObjId[] {
  const reqs = ids.filter((id) => findObject(run.state, id) !== undefined).map((id) => makeMoveRequest(id, to, cause, over));
  if (reqs.length === 0) return [];
  return zones.moveObjects(run.state, run.lib, reqs).flatMap((r) => (r.k === 'moved' && r.obj !== null ? [r.obj] : []));
}

const topOf = (state: GameState, seat: Seat, n: number): ObjId[] => zoneList(state, 'library', seat).slice(-n).reverse();

/** Lets a seat see cards it is looking at (CR 701.20e), and says so, which also makes the action final. */
function showTo(state: GameState, ids: readonly ObjId[], to: Seat[] | 'all'): void {
  if (ids.length === 0) return;
  for (const id of ids) {
    const o = getObject(state, id);
    if (to === 'all') o.revealedTo = 'all';
    else if (o.revealedTo !== 'all') o.revealedTo = [...new Set([...o.revealedTo, ...to])];
  }
  emit(state, to === 'all' ? 'public' : to, { k: 'reveal', to, objs: [...ids] });
}

const chosenOf = (answers: Answer[] | null, k: number): ObjId[] => {
  const a = answers?.[k];
  return a && a.k === 'chooseObjects' ? a.objs : [];
};

// ---------------------------------------------------------------------------------------------
// The instructions
// ---------------------------------------------------------------------------------------------

function exec(run: Run, step: QStep, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  switch (step.op) {
    case 'manual': {
      // The part that stays by hand: the controller does it with fixes, then says done.
      if (answers) return 'next';
      // Sentences in a row that stay by hand are one question, in the words of the card.
      for (let next = memo.q[1]; memo.q[0] === step && next && next.op === 'manual'; next = memo.q[1]) {
        step.text = (step.text + ' ' + next.text).trim();
        memo.q.splice(1, 1);
      }
      return askFor(run, makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'carrying out part of an effect by hand',
        body: { k: 'resolveByHand', obj: run.obj.id, text: step.text }, default: { k: 'resolveByHand', done: true },
      }));
    }
    case 'draw': {
      const n = whole(quantity(run, step.n));
      if (n === null) return MANUAL('Draw the cards (the engine could not work out how many).');
      for (const seat of players(run, step.who, step.whoRef)) zones.draw(state, lib, seat, n);
      return 'next';
    }
    case 'discard': return discard(run, step, answers);
    case 'mill': {
      const n = whole(quantity(run, step.n));
      if (n === null) return MANUAL('Mill the cards (the engine could not work out how many).');
      // CR 701.13a.
      for (const seat of players(run, step.who, step.whoRef)) memo.them = moveAll(run, topOf(state, seat, n), 'graveyard', 'mill');
      return 'next';
    }
    case 'scry': case 'surveil': return scry(run, step, answers);
    case 'gainLife': case 'loseLife': {
      const n = whole(quantity(run, step.n));
      if (n === null) return MANUAL('Change the life totals (the engine could not work out the amount).');
      if (n === 0) return 'next';
      for (const seat of players(run, step.who, step.whoRef)) {
        const p = state.players[seat];
        if (!p) continue;
        // CR 119.3.
        p.life += step.op === 'gainLife' ? n : -n;
        emit(state, 'public', { k: 'life', seat, delta: step.op === 'gainLife' ? n : -n, cause: step.op === 'gainLife' ? 'gain' : 'loss' });
      }
      return 'next';
    }
    case 'damage': {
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
    case 'destroy': {
      // CR 701.8, 702.12b.
      const ids = objectsOf(run, step.what).filter((id) => {
        const o = getObject(state, id);
        return o.zone === 'battlefield' && !hasKeyword(chars(state, lib, id), 'indestructible');
      });
      const all = objectsOf(run, step.what);
      const destroyed = moveAll(run, ids, 'graveyard', 'destroy');
      // What was not destroyed (indestructible, regenerated, replaced) is still what the text
      // goes on about: "Destroy target permanent. Its controller creates ..." (CR 608.2c).
      memo.them = [...destroyed, ...all.filter((id) => findObject(state, id)?.zone === 'battlefield')];
      return 'next';
    }
    case 'exile':
      memo.them = moveAll(run, objectsOf(run, step.what), 'exile', 'effect');
      return 'next';
    case 'sacrifice': {
      // CR 701.21a: only its controller can sacrifice a permanent.
      const ids = objectsOf(run, step.what).filter((id) => {
        const o = getObject(state, id);
        return o.zone === 'battlefield' && controllerOf(state, lib, o) === run.you;
      });
      memo.them = moveAll(run, ids, 'graveyard', 'sacrifice');
      return 'next';
    }
    case 'playerSacrifices': return playerSacrifices(run, step, answers);
    case 'proliferate': return proliferate(run, answers);
    case 'flip': {
      // CR 705.2: the seeded generator flips; the player who flips wins or loses.
      const won = nextInt(state, 2) === 1;
      emit(state, 'public', { k: 'coin', seat: run.you, won });
      return (won ? step.win : step.lose)?.steps ?? [];
    }
    case 'prevent': {
      // CR 615.1: lasts for this turn; shields of earlier turns are dropped as a new one is made.
      const objs = step.what ? objectsOf(run, step.what) : null;
      if (objs !== null && objs.length === 0) return 'next';
      state.shields = [...(state.shields ?? []).filter((s) => s.turn === state.turn.number), { turn: state.turn.number, combat: step.combat === true, objs, side: step.side ?? 'both' }];
      if (objs) memo.them = objs;
      return 'next';
    }
    case 'returnToHand':
      memo.them = moveAll(run, objectsOf(run, step.what).filter((id) => getObject(state, id).zone !== 'stack' || id !== run.obj.id), 'hand', 'effect');
      return 'next';
    case 'move': {
      const ids = objectsOf(run, step.what).filter((id) => id !== run.obj.id);
      const over: Partial<MoveRequest> = { pos: step.pos ?? 'top', tapped: step.tapped === true };
      if (step.to === 'battlefield') {
        if (step.under === 'you') over.controller = run.you;
        if (step.counters) over.counters = { [step.counters.kind]: step.counters.n };
      }
      const moved = moveAll(run, ids, step.to, 'effect', over);
      if (step.transformed) for (const id of moved) turnOver(run, id);
      memo.them = moved;
      return 'next';
    }
    case 'tap': case 'untap': {
      const ids = objectsOf(run, step.what);
      for (const id of ids) {
        const o = getObject(state, id);
        const tapped = step.op === 'tap';
        if (o.zone !== 'battlefield' || o.status.tapped === tapped) continue;
        // CR 122.1d: a stun counter is removed instead of untapping.
        if (!tapped && !untapOrUnstun(o)) { emit(state, 'public', { k: 'counters', on: { obj: id }, kind: 'stun', delta: -1 }); continue; }
        o.status.tapped = tapped;
        emit(state, 'public', { k: step.op, obj: id });
      }
      memo.them = ids;
      return 'next';
    }
    case 'counters': {
      if (step.remove && step.all) {
        const ids = objectsOf(run, step.on);
        for (const id of ids) {
          const held = getObject(state, id).counters;
          for (const kind of Object.keys(held)) if (step.kind === '*' || kind === step.kind) changeCounters(state, { obj: id }, kind, -(held[kind] ?? 0));
        }
        if (ids.length > 0) memo.them = ids;
        return 'next';
      }
      const n = whole(quantity(run, step.n));
      if (n === null) return MANUAL('Put or remove the counters (the engine could not work out how many).');
      const ids = objectsOf(run, step.on);
      for (const id of ids) changeCounters(state, { obj: id }, step.kind, step.remove ? -n : n);
      for (const seat of playersOfRef(run, step.on)) changeCounters(state, { player: seat }, step.kind, step.remove ? -n : n);
      if (ids.length > 0) memo.them = ids;
      return 'next';
    }
    case 'token': return makeTokens(run, step);
    case 'pump': {
      const p = quantity(run, step.p);
      const t = quantity(run, step.t);
      if (p === null || t === null) return MANUAL('Change the power and toughness (the engine could not work out the amount).');
      const ids = objectsOf(run, step.what).filter((id) => getObject(state, id).zone === 'battlefield');
      // CR 613.4c, 611.2c.
      addEffect(run, '7c', ids, { k: 'addPT', power: p, toughness: t }, step.dur);
      memo.them = ids;
      return 'next';
    }
    case 'grant': {
      const ids = objectsOf(run, step.what).filter((id) => getObject(state, id).zone === 'battlefield');
      addEffect(run, '6', ids, { k: 'addAbilities', abilities: clone(step.abilities) }, step.dur);
      memo.them = ids;
      return 'next';
    }
    case 'control': {
      const ids = objectsOf(run, step.what).filter((id) => getObject(state, id).zone === 'battlefield');
      for (const id of ids) {
        const o = getObject(state, id);
        const from = controllerOf(state, lib, o);
        if (from === run.you) continue;
        addEffect(run, '2', [id], { k: 'control', to: run.you }, step.dur);
        // CR 302.6, 506.4: under new control it is summoning sick and leaves combat.
        o.controlSinceTurn = state.turn.number;
        removeFromCombat(state, id);
        emit(state, 'public', { k: 'control', obj: id, from, to: run.you });
      }
      memo.them = ids;
      return 'next';
    }
    case 'fight': {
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
    case 'goad': {
      // CR 701.15: goaded creatures attack each combat if able. That they attack a player other
      // than the goading one is left to the table.
      const ids = objectsOf(run, step.what);
      addRule(state, 'mustAttack', ids, run.you, 'untilYourNextTurn');
      memo.them = ids;
      return 'next';
    }
    case 'search': return search(run, step, answers);
    case 'shuffle':
      for (const seat of players(run, step.who)) zones.shuffleLibrary(state, lib, seat);
      return 'next';
    case 'addMana': return mana(run, step, answers);
    case 'modal': {
      // CR 700.2: modes are chosen as the spell is cast; a triggered ability's are asked here.
      let modes = run.st.modes;
      if (answers) {
        const a = answers[0];
        if (a?.k === 'modes') run.st.modes = modes = [...new Set(a.modes)].sort((x, y) => x - y);
      } else if (modes.length === 0 && step.modes.length > 0) {
        const min = Math.min(step.min, step.modes.length);
        if (Math.min(step.max, step.modes.length) > 0) {
          return askFor(run, makePrompt(state, {
            seat: run.you, for: run.obj.id, title: 'choosing modes',
            body: { k: 'modes', min, max: Math.min(step.max, step.modes.length), texts: modeTexts(state, lib, run.obj, step) },
            default: { k: 'modes', modes: step.modes.slice(0, min).map((_, i) => i) },
          }));
        }
      }
      return modes.flatMap((i) => step.modes[i]?.steps ?? []);
    }
    case 'choosePlayer': return choosePlayer(run, step, answers);
    case 'chooses': return playerChooses(run, step, answers);
    case 'may': {
      const seat = players(run, step.who)[0];
      if (seat === undefined) return 'next';
      if (!answers) {
        return askFor(run, makePrompt(state, {
          seat, for: run.obj.id, title: 'deciding whether to do something optional',
          body: { k: 'yesNo', text: 'You may: ' + describe(step.body) }, default: { k: 'yesNo', yes: false },
        }));
      }
      const a = answers[0];
      if (!a || a.k !== 'yesNo' || !a.yes) return step.ifYouDont ? [...step.ifYouDont.steps] : 'next';
      const after: QStep[] = [...step.body.steps, ...(step.ifYouDo?.steps ?? [])];
      if (step.whenYouDo) after.push({ op: '_reflexive', effect: step.whenYouDo, text: describe(step.whenYouDo) });
      return after;
    }
    case '_reflexive': {
      // CR 603.12: the reflexive triggered ability goes on the stack, with targets chosen then.
      const ability: AbilityOf<'triggered'> = {
        kind: 'triggered', conf: run.st.confidence, span: dataSpan(step.text), when: { ev: 'step' }, optional: false, effect: clone(step.effect),
      };
      const bindings = clone(run.st.bindings);
      if (memo.them[0] !== undefined) bindings.it = { obj: memo.them[0] };
      const made = zones.createStackAbility(state, lib, {
        kind: 'triggered', controller: run.you, source: run.st.source ?? (run.st.kind === 'spell' ? run.obj.id : null), ability, abilityIndex: null,
        text: step.text, confidence: run.st.confidence, bindings, sourceLki: sourceDerived(run),
      });
      emit(state, 'public', { k: 'trigger', obj: made, controller: run.you });
      pushTask(state, { k: 'custom', module: 'triggers', name: 'targets', stage: 0, memo: { obj: made } });
      return 'next';
    }
    case 'delayed': {
      // CR 603.7: it triggers once, at the next such moment.
      const bindings = clone(run.st.bindings);
      if (memo.them[0] !== undefined) bindings.it = { obj: memo.them[0] };
      state.delayed.push({
        id: newId(state, 'd', (id) => state.delayed.some((d) => d.id === id)), created: state.eventSeq, controller: run.you, source: run.self,
        when: clone(step.when), effect: clone(step.body), bindings, once: true, duration: 'permanent', confidence: run.st.confidence,
        text: describe(step.body),
      });
      return 'next';
    }
    case 'attach': {
      const what = objectsOf(run, step.what)[0];
      const to = objectsOf(run, step.to)[0];
      if (what === undefined || to === undefined || what === to) return 'next';
      attach(state, lib, what, to);
      return 'next';
    }
    case 'counter': return counter(run, step, answers);
    case 'pay': return pay(run, step, answers);
    case 'dig': return dig(run, step, answers);
    case 'impulse': {
      const n = whole(quantity(run, step.n));
      const seat = players(run, step.who)[0];
      if (n === null || seat === undefined) return MANUAL('Exile the cards from the top of the library; they may be played for the time the card says.');
      const moved = moveAll(run, topOf(state, seat, n), 'exile', 'effect');
      addRule(state, 'mayPlay', moved, seat, step.dur);
      memo.them = moved;
      return 'next';
    }
    case 'rule': {
      const ids = objectsOf(run, step.what).filter((id) => getObject(state, id).zone === 'battlefield');
      addRule(state, step.rule, ids, run.you, step.dur === 'nextUntap' ? 'nextUntap' : durationOf(run, step.dur));
      memo.them = ids;
      return 'next';
    }
    case 'transform': {
      const ids = objectsOf(run, step.what);
      for (const id of ids) turnOver(run, id);
      memo.them = ids;
      return 'next';
    }
    case 'if': {
      if (answers) {
        const a = answers[0];
        return a?.k === 'yesNo' && a.yes ? step.then.steps : step.otherwise?.steps ?? [];
      }
      const holds = holdsNow(run, step.cond);
      if (holds === null) {
        // The engine cannot tell: the controller says (docs section 2.6).
        return askFor(run, makePrompt(state, {
          seat: run.you, for: run.obj.id, title: 'checking a condition',
          body: { k: 'yesNo', text: 'Is this true? ' + (step.cond.c === 'manual' ? step.cond.text : 'the condition of this effect') }, default: { k: 'yesNo', yes: false },
        }));
      }
      return holds ? step.then.steps : step.otherwise?.steps ?? [];
    }
  }
}

/**
 * "Choose an opponent", "choose a player" (CR 608.2d): the controller chooses among the players
 * still in the game (CR 800.4a), and the choice becomes "that player" for the rest of the effect
 * and for anything it sets up (the 'player' binding travels with reflexive and delayed triggers).
 * With one player to choose there is nothing to ask; with none, nobody is chosen (CR 609.3).
 */
function choosePlayer(run: Run, step: Extract<StepIR, { op: 'choosePlayer' }>, answers: Answer[] | null): Out {
  const { state } = run;
  const options = step.from === 'opponent' ? opponentsOf(state, run.you) : apnapOrder(state);
  const what = step.from === 'opponent' ? 'an opponent' : 'a player';
  if (!answers && options.length > 1) {
    return askFor(run, makePrompt(state, {
      seat: run.you, for: run.obj.id, title: 'choosing ' + what,
      body: { k: 'choosePlayer', options, text: 'Choose ' + what + '.' }, default: { k: 'choosePlayer', seat: options[0] as Seat },
    }));
  }
  const a = answers?.[0];
  const chosen = a && a.k === 'choosePlayer' && options.includes(a.seat) ? a.seat : options[0];
  if (chosen === undefined) delete run.st.bindings.player;
  else {
    run.st.bindings.player = { player: chosen };
    emit(state, 'public', { k: 'chosen', seat: run.you, player: chosen });
  }
  return 'next';
}

/**
 * "Target opponent chooses a creature they control" (CR 608.2d): that player picks among their
 * own permanents that fit; what they pick is "it" for the instructions that follow. Fewer than
 * asked for: all of them, with nothing to ask (CR 609.3).
 */
function playerChooses(run: Run, step: Extract<StepIR, { op: 'chooses' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const seat = players(run, step.who, step.whoRef)[0];
  if (n === null) return MANUAL('That player chooses (the engine could not work out how many).');
  if (seat === undefined) {
    memo.them = [];
    return 'next';
  }
  const from = allChars(state, lib, 'battlefield')
    .filter((d) => d.controller === seat && matchesObjectFilter(state, { ...step.filter, controller: 'any' }, d, seat, run.self)).map((d) => d.id);
  if (!answers && from.length > n && n > 0) {
    return askFor(run, makePrompt(state, {
      seat, for: run.obj.id, title: 'choosing for an effect',
      body: { k: 'chooseObjects', from, min: n, max: n, text: 'Choose ' + (n === 1 ? 'one of these' : n + ' of these') + '.' },
      default: { k: 'chooseObjects', objs: from.slice(0, n) },
    }));
  }
  let chosen = [...new Set(chosenOf(answers, 0))].filter((id) => from.includes(id));
  if (chosen.length < Math.min(n, from.length)) chosen = [...chosen, ...from.filter((id) => !chosen.includes(id))];
  memo.them = chosen.slice(0, n);
  return 'next';
}

function holdsNow(run: Run, cond: ConditionIR): boolean | null {
  switch (cond.c) {
    case 'is': {
      // What the instruction speaks of, as it is now or last was (CR 608.2h); nothing there, nothing true.
      const d = derivedOf(run, cond.what);
      if (!d) return false;
      const { zone: _z, ...f } = cond.filter;
      return matchBody(run.state, f, d, run.you, run.self);
    }
    case 'not': {
      const v = holdsNow(run, cond.cond);
      return v === null ? null : !v;
    }
    case 'all': case 'any': {
      const vs = cond.conds.map((x) => holdsNow(run, x));
      if (cond.c === 'all') return vs.includes(false) ? false : vs.includes(null) ? null : true;
      return vs.includes(true) ? true : vs.includes(null) ? null : false;
    }
    case 'compare': {
      const a = quantity(run, cond.a);
      const b = quantity(run, cond.b);
      if (a === null || b === null) return null;
      return { '<': a < b, '<=': a <= b, '=': a === b, '>=': a >= b, '>': a > b, '!=': a !== b }[cond.cmp];
    }
    default:
      return condition(run.state, run.lib, cond, { controller: run.you, source: run.self, lki: run.st.sourceLki });
  }
}

/** A few words for a prompt about a group of instructions. */
function describe(e: EffectIR): string {
  const words: Record<string, string> = {
    draw: 'draw', discard: 'discard', mill: 'mill', scry: 'scry', surveil: 'surveil', gainLife: 'gain life', loseLife: 'lose life',
    damage: 'deal damage', destroy: 'destroy', exile: 'exile', sacrifice: 'sacrifice', playerSacrifices: 'sacrifice', returnToHand: 'return to hand',
    move: 'move a card', tap: 'tap', untap: 'untap', counters: 'put or remove counters', token: 'create a token', pump: 'change power and toughness',
    grant: 'grant an ability', control: 'gain control', fight: 'fight', flip: 'flip a coin', proliferate: 'proliferate', prevent: 'prevent damage', goad: 'goad', search: 'search a library', shuffle: 'shuffle', addMana: 'add mana',
    modal: 'choose a mode', choosePlayer: 'choose a player', chooses: 'have a player choose', may: 'an optional part', delayed: 'something later', attach: 'attach', counter: 'counter a spell', pay: 'pay a cost',
    dig: 'look at the top cards of a library', impulse: 'exile the top cards of a library', rule: 'change what a permanent may do', transform: 'transform', if: 'check a condition',
  };
  const parts = e.steps.map((s) => (s.op === 'manual' ? s.text : words[s.op] ?? s.op));
  return parts.join(', then ') || 'do nothing';
}

/** CR 701.27: turns a two-faced permanent over; anything else stays as it is. */
function turnOver(run: Run, id: ObjId): void {
  const o = findObject(run.state, id);
  if (!o || o.card === null) return;
  const card = run.state.cards[o.card];
  if (!card || getDef(run.lib, card.def).faces.length < 2) return;
  o.face = o.face === 'front' ? 'back' : 'front';
  emit(run.state, 'public', { k: 'transform', obj: id });
  // CR 306.5b speaks only of entering: a permanent that turns into a planeswalker has no loyalty
  // counters, and its controller is asked rather than have it die at once (CR 704.5i).
  zones.loyaltyAfterTransform(run.state, run.lib, id);
}

/** Adds counters to, or removes them from, a permanent or a player (CR 122). */
export function changeCounters(state: GameState, on: Target, kind: string, delta: number): void {
  if (delta === 0) return;
  let applied = 0;
  if ('player' in on) {
    const p = state.players[on.player];
    if (!p) return;
    if (kind === 'poison') {
      const next = Math.max(0, p.poison + delta);
      applied = next - p.poison;
      p.poison = next;
    } else {
      const cur = p.counters[kind] ?? 0;
      const next = Math.max(0, cur + delta);
      applied = next - cur;
      if (next === 0) delete p.counters[kind]; else p.counters[kind] = next;
    }
  } else {
    const obj = findObject(state, on.obj);
    if (!obj) return;
    const cur = countersOn(obj, kind);
    const next = Math.max(0, cur + delta);
    applied = next - cur;
    if (next === 0) delete obj.counters[kind]; else obj.counters[kind] = next;
  }
  if (applied !== 0) emit(state, 'public', { k: 'counters', on: clone(on), kind, delta: applied });
}

/**
 * Attaches an Aura, Equipment or Fortification to a permanent (CR 701.3). Nothing happens when
 * the rules forbid it: protection (CR 702.16c-d), an Equipment on a noncreature (CR 301.5c).
 * The attachment gets a new timestamp (CR 613.7e).
 */
export function attach(state: GameState, lib: CardLibrary, what: ObjId, to: ObjId): boolean {
  const obj = findObject(state, what);
  const host = findObject(state, to);
  if (!obj || !host || obj.zone !== 'battlefield' || host.zone !== 'battlefield' || what === to) return false;
  const d = chars(state, lib, what);
  const h = chars(state, lib, to);
  if (protectedFrom(state, h, d)) return false;
  if (d.subtypes.includes('Equipment') && !hasType(h, 'creature')) return false;
  if (obj.attachedTo && 'obj' in obj.attachedTo && obj.attachedTo.obj === to) return true;   // CR 701.3b
  obj.attachedTo = { obj: to };
  obj.timestamp = stamp(state);
  emit(state, 'public', { k: 'attach', obj: what, to: { obj: to } });
  return true;
}

// --- discard, scry, surveil ------------------------------------------------------------------

type CountStep = Extract<StepIR, { op: 'draw' | 'discard' | 'mill' | 'scry' | 'surveil' }>;

function discard(run: Run, step: CountStep, answers: Answer[] | null): Out {
  const { state, memo } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Discard the cards (the engine could not work out how many).');
  const seats = players(run, step.who, step.whoRef);
  if (!answers) {
    // CR 701.9a, 101.4a: each player chooses in secret, all at once.
    const prompts: Prompt[] = [];
    const asked: Seat[] = [];
    for (const seat of seats) {
      const hand = [...zoneList(state, 'hand', seat)];
      if (hand.length <= n || n === 0) continue;
      asked.push(seat);
      prompts.push(makePrompt(state, {
        seat, title: 'choosing what to discard', private: true,
        body: { k: 'chooseObjects', from: hand, min: n, max: n, text: 'Discard ' + (n === 1 ? 'a card' : n + ' cards') + '.' },
        default: { k: 'chooseObjects', objs: hand.slice(0, n) },
      }));
    }
    if (prompts.length > 0) {
      memo.scr = asked;
      return askFor(run, prompts, 'parallel');
    }
  }
  const asked = Array.isArray(memo.scr) ? (memo.scr as Seat[]) : [];
  const all: ObjId[] = [];
  for (const seat of seats) {
    const hand = [...zoneList(state, 'hand', seat)];
    const k = asked.indexOf(seat);
    let chosen = k >= 0 ? chosenOf(answers, k).filter((id) => hand.includes(id)) : [];
    chosen = [...new Set(chosen)];
    // A hand no larger than the number, or an answer the board outgrew: from the top of the list.
    if (chosen.length < Math.min(n, hand.length)) chosen = [...chosen, ...hand.filter((id) => !chosen.includes(id))].slice(0, Math.min(n, hand.length));
    all.push(...chosen.slice(0, n));
  }
  memo.them = moveAll(run, all, 'graveyard', 'discard');
  return 'next';
}

function scry(run: Run, step: CountStep, answers: Answer[] | null): Out {
  const { state, memo } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Look at the cards (the engine could not work out how many).');
  const seats = players(run, step.who, step.whoRef);
  // One player at a time (CR 101.4): scr is how many have finished.
  let done = typeof memo.scr === 'number' ? memo.scr : 0;
  for (;;) {
    const seat = seats[done];
    if (seat === undefined) return 'next';
    const top = topOf(state, seat, n);
    if (top.length > 0) {
      if (!answers) {
        // CR 701.22a, 701.25a: look at them, then choose which leave the top.
        showTo(state, top, [seat]);
        memo.scr = done;
        const where = step.op === 'scry' ? 'on the bottom of your library' : 'into your graveyard';
        return askFor(run, makePrompt(state, {
          seat, title: step.op === 'scry' ? 'scrying' : 'surveilling', private: true,
          body: { k: 'chooseObjects', from: top, min: 0, max: top.length, text: 'Choose the cards to put ' + where + '; the rest stay on top in the same order.' },
          default: { k: 'chooseObjects', objs: [] },
        }));
      }
      const chosen = [...new Set(chosenOf(answers, 0))].filter((id) => top.includes(id));
      answers = null;
      if (step.op === 'scry') moveAll(run, chosen, 'library', 'effect', { pos: 'bottom' });
      else moveAll(run, chosen, 'graveyard', 'effect');
    }
    done += 1;
    memo.scr = done;
  }
}

// --- sacrifice by choice ---------------------------------------------------------------------

function playerSacrifices(run: Run, step: Extract<StepIR, { op: 'playerSacrifices' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Each of those players sacrifices (the engine could not work out how many).');
  const seats = players(run, step.who, step.whoRef);
  const options = (seat: Seat): ObjId[] => allChars(state, lib, 'battlefield')
    .filter((d) => d.controller === seat && matchesObjectFilter(state, { ...step.filter, controller: 'any' }, d, seat, run.self)).map((d) => d.id);
  if (!answers) {
    // CR 701.21a, 101.4: each player chooses, in APNAP order, then all are sacrificed at once.
    const prompts: Prompt[] = [];
    const asked: Seat[] = [];
    for (const seat of seats) {
      const from = options(seat);
      if (from.length <= n || n === 0) continue;
      asked.push(seat);
      prompts.push(makePrompt(state, {
        seat, title: 'choosing what to sacrifice',
        body: { k: 'chooseObjects', from, min: n, max: n, text: 'Sacrifice ' + (n === 1 ? 'one of these' : n + ' of these') + '.' },
        default: { k: 'chooseObjects', objs: from.slice(0, n) },
      }));
    }
    if (prompts.length > 0) {
      memo.scr = asked;
      return askFor(run, prompts);
    }
  }
  const asked = Array.isArray(memo.scr) ? (memo.scr as Seat[]) : [];
  const all: ObjId[] = [];
  for (const seat of seats) {
    const from = options(seat);
    const k = asked.indexOf(seat);
    let chosen = k >= 0 ? [...new Set(chosenOf(answers, k))].filter((id) => from.includes(id)) : [];
    if (chosen.length < Math.min(n, from.length)) chosen = [...chosen, ...from.filter((id) => !chosen.includes(id))].slice(0, Math.min(n, from.length));
    all.push(...chosen.slice(0, n));
  }
  memo.them = moveAll(run, all, 'graveyard', 'sacrifice');
  return 'next';
}

/** CR 701.34a: the controller chooses any number of permanents and players that have counters; each gets one more of each kind it has. */
function proliferate(run: Run, answers: readonly Answer[] | null): Out {
  const { state, memo } = run;
  const kinds = (c: Record<string, number>): string[] => Object.keys(c).filter((k) => (c[k] ?? 0) > 0);
  if (!answers) {
    const from = state.zones.battlefield.filter((id) => kinds(getObject(state, id).counters).length > 0);
    const seats = state.players.filter((p) => isPlaying(state, p.seat) && (p.poison > 0 || kinds(p.counters).length > 0)).map((p) => p.seat);
    memo.scr = { from, seats };
    const prompts: Prompt[] = [];
    if (from.length > 0) {
      prompts.push(makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'proliferating',
        body: { k: 'chooseObjects', from, min: 0, max: from.length, text: 'Choose the permanents that get one more of each kind of counter they have.' },
        default: { k: 'chooseObjects', objs: [] },
      }));
    }
    for (const seat of seats) {
      prompts.push(makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'proliferating',
        body: { k: 'yesNo', text: 'Does the player in seat ' + (seat + 1) + ' get one more of each kind of counter they have?' }, default: { k: 'yesNo', yes: false },
      }));
    }
    if (prompts.length > 0) return askFor(run, prompts);
    return 'next';
  }
  const asked = memo.scr as { from: ObjId[]; seats: Seat[] };
  const offset = asked.from.length > 0 ? 1 : 0;
  const chosen = offset === 1 ? [...new Set(chosenOf([...answers], 0))].filter((id) => asked.from.includes(id) && findObject(state, id) !== undefined) : [];
  for (const id of chosen) for (const kind of kinds(getObject(state, id).counters)) changeCounters(state, { obj: id }, kind, 1);
  asked.seats.forEach((seat, k) => {
    const a = answers[offset + k];
    if (a?.k !== 'yesNo' || !a.yes) return;
    const p = state.players[seat];
    if (!p) return;
    if (p.poison > 0) changeCounters(state, { player: seat }, 'poison', 1);
    for (const kind of kinds(p.counters)) changeCounters(state, { player: seat }, kind, 1);
  });
  memo.them = chosen;
  return 'next';
}

// --- tokens ----------------------------------------------------------------------------------

function statOf(run: Run, q: Quantity | undefined): StatValue | null {
  if (q === undefined) return null;
  const n = quantity(run, q);
  // A size the engine cannot work out is not 0: the token is made by hand (makeTokens).
  if (n === null) run.blind = 'how big the token is';
  return { n: n ?? 0, star: false };
}

/** What a token is (CR 111.4, 111.10, 707.2), or null when the engine cannot tell. */
function tokenDefOf(run: Run, spec: TokenSpec): TokenDef | null {
  const { state, lib } = run;
  if (spec.copyOf) {
    const id = objectsOf(run, spec.copyOf)[0];
    const o = id === undefined ? undefined : findObject(state, id);
    const values = o ? printedValues(state, lib, o) : null;
    if (!o || !values) return null;
    return { values: clone(values) as CopiableValues, def: o.tokenDef ? o.tokenDef.def : o.card !== null ? state.cards[o.card]?.def ?? null : null };
  }
  const given = spec.def !== undefined ? findDef(lib, spec.def) : undefined;
  // The card-database entries the creating card is linked to come first, then its owner's and its controller's.
  const maker = sourceDefOf(run);
  const how = { prefer: maker?.related ?? [], seats: [run.obj.owner, run.you] };
  if (spec.predefined !== undefined && Object.hasOwn(PREDEFINED_TOKENS, spec.predefined)) {
    // CR 111.10: the rules say what it is; an entry of the same name and types only lends its picture.
    const values = clone(PREDEFINED_TOKENS[spec.predefined]) as CopiableValues;
    return { values, def: given?.key ?? tokenEntryFor(lib, values, { ...how, abilities: false })?.key ?? null };
  }
  if (given && given.faces[0]) return { values: clone(faceValues(given.faces[0])) as CopiableValues, def: given.key };
  if (spec.types.length === 0) {
    // "a Lucky Coin token": only a name, so a card-database entry has to say what it is (CR 111.4).
    // The entry may be written "Lucky Coin Token"; a linked one first, then by name.
    if (spec.name === undefined) return null;
    const base = tokenBaseName(spec.name);
    const linked = how.prefer.map((key) => findDef(lib, key)).find((d) => d !== undefined && tokenBaseName(d.name) === base);
    const named = linked ?? [run.obj.owner, run.you].flatMap((seat) => [defByName(lib, seat, spec.name as string), defByName(lib, seat, spec.name + ' Token')]).find((d) => d !== undefined);
    return named && named.faces[0] ? { values: clone(faceValues(named.faces[0])) as CopiableValues, def: named.key } : null;
  }
  const values: CopiableValues = {
    // CR 111.4: its name is its subtypes plus "Token" unless the effect names it.
    name: spec.name ?? (spec.subtypes.length > 0 ? spec.subtypes.join(' ') : 'Token'),
    manaCost: [], colors: [...spec.colors], supertypes: [...spec.supertypes], types: [...spec.types], subtypes: [...spec.subtypes],
    power: statOf(run, spec.power), toughness: statOf(run, spec.toughness), loyalty: null, abilities: clone(spec.abilities),
  };
  // What the text says is what the token is; a card-database entry that is the very same token
  // (name, types, colours, power and toughness, abilities) names it, so its picture can be shown.
  return { values, def: tokenEntryFor(lib, values, { ...how, abilities: true })?.key ?? null };
}

/** The card definition of the spell, or of the source of the ability, that is resolving; undefined when it has none. */
function sourceDefOf(run: Run): CardDef | undefined {
  const { state, lib } = run;
  const key = run.st.sourceLki?.def ?? (run.obj.card !== null ? state.cards[run.obj.card]?.def : undefined);
  return key ? findDef(lib, key) : undefined;
}

function makeTokens(run: Run, step: Extract<StepIR, { op: 'token' }>): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const def = tokenDefOf(run, step.spec);
  if (n === null || !def || run.blind) return MANUAL('Create the token' + (step.spec.name ? ' (' + step.spec.name + ')' : '') + ': the engine could not work out what it is or how many.');
  const made: ObjId[] = [];
  for (const seat of players(run, step.under ?? 'you', step.underRef)) {
    const room = Math.max(0, MAX_BATTLEFIELD - state.zones.battlefield.length);
    let attacking: Target | null = null;
    if (step.attacking && state.turn.combat && state.turn.active === seat) {
      // CR 508.4: it attacks what the source attacks, else the first defending player.
      const src = state.turn.combat.attackers.find((a) => a.id === (run.self ?? run.st.source));
      const other = state.turn.combat.attackers[0];
      attacking = src?.target ?? (src ? { player: src.defender } : other ? { player: other.defender } : opponentsOf(state, seat)[0] !== undefined ? { player: opponentsOf(state, seat)[0] as Seat } : null);
    }
    made.push(...zones.createToken(state, lib, def, seat, { n: Math.min(n, MAX_TOKENS, room), tapped: step.tapped === true, attacking }));
  }
  memo.them = made;
  return 'next';
}

// --- search, dig -----------------------------------------------------------------------------

function search(run: Run, step: Extract<StepIR, { op: 'search' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const seat = players(run, step.who)[0];
  const n = whole(quantity(run, step.n));
  if (seat === undefined) return 'next';
  if (n === null) return MANUAL('Search the library (the engine could not work out for how many cards).');
  const library = [...zoneList(state, 'library', seat)];
  const fits = (): ObjId[] => allChars(state, lib, 'library')
    .filter((d) => d.owner === seat && matchBody(state, { ...step.filter, controller: 'any' }, d, seat, run.self)).map((d) => d.id);
  if (!answers) {
    if (library.length === 0) {
      zones.shuffleLibrary(state, lib, seat);
      dropShuffle(run);
      return 'next';
    }
    // CR 701.23a-b: the searcher looks at every card; finding one is optional when the cards
    // are described by a quality nobody else can check.
    showTo(state, library, [seat]);
    const from = fits();
    return askFor(run, makePrompt(state, {
      seat, title: 'searching their library', private: true,
      body: { k: 'chooseObjects', from, min: 0, max: Math.min(n, from.length), text: 'Choose up to ' + n + ' of these from your library.' },
      default: { k: 'chooseObjects', objs: [] },
    }));
  }
  const from = fits();
  const chosen = [...new Set(chosenOf(answers, 0))].filter((id) => from.includes(id)).slice(0, n);
  const over: Partial<MoveRequest> = step.to === 'battlefield' ? { tapped: step.tapped === true, controller: seat } : {};
  const moved = moveAll(run, chosen, step.to, 'effect', over);
  // CR 701.20a: shown to everyone when the effect says so.
  if (step.reveal && step.to !== 'battlefield' && step.to !== 'graveyard') showTo(state, moved, 'all');
  // CR 701.23: every search of a library ends with its shuffle; a "then shuffle" that follows is this one.
  if (step.to !== 'library') {
    zones.shuffleLibrary(state, lib, seat);
    dropShuffle(run);
  } else {
    // "Search, shuffle, then put the card on top": the card goes back after the shuffle.
    const back = moved.filter((id) => findObject(state, id) !== undefined);
    zones.shuffleLibrary(state, lib, seat);
    dropShuffle(run);
    void back;
  }
  memo.them = moved.filter((id) => findObject(state, id) !== undefined);
  return 'next';
}

/** Drops a "shuffle" that directly follows a search: the search has already shuffled. */
function dropShuffle(run: Run): void {
  const next = run.memo.q[1];
  if (next && next.op === 'shuffle') run.memo.q.splice(1, 1);
}

function dig(run: Run, step: Extract<StepIR, { op: 'dig' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const seat = players(run, step.who)[0];
  const n = whole(quantity(run, step.n));
  const take = whole(quantity(run, step.take));
  if (seat === undefined) return 'next';
  if (n === null || take === null) return MANUAL('Look at the top cards of the library and do what the card says with them.');
  const top = topOf(state, seat, n);
  if (top.length === 0) return 'next';
  const fits = (): ObjId[] => (step.filter
    ? allChars(state, lib, 'library').filter((d) => top.includes(d.id) && matchBody(state, { ...step.filter, controller: 'any' }, d, seat, run.self)).map((d) => d.id)
    : top);
  if (!answers) {
    showTo(state, top, step.reveal ? 'all' : [seat]);
    const from = fits();
    const max = Math.min(take, from.length);
    // Without a quality to check, the cards must be taken (CR 608.2d); with one, taking is up to the player.
    const min = step.filter ? 0 : max;
    // Asked even when nothing can be taken: the player is looking at the cards (CR 701.16a).
    const where = step.to === 'hand' ? 'into your hand' : 'onto the battlefield';
    return askFor(run, makePrompt(state, {
      seat, title: 'looking at the top of their library', private: !step.reveal,
      body: { k: 'chooseObjects', from, min, max, text: max === 0 ? 'None of these cards can be put ' + where + '.' : 'Choose ' + (min === max ? max : 'up to ' + max) + ' to put ' + where + '.' },
      default: { k: 'chooseObjects', objs: from.slice(0, min) },
    }));
  }
  const from = fits();
  let chosen = [...new Set(chosenOf(answers, 0))].filter((id) => from.includes(id)).slice(0, take);
  if (!step.filter && chosen.length < Math.min(take, from.length)) chosen = [...chosen, ...from.filter((id) => !chosen.includes(id))].slice(0, Math.min(take, from.length));
  const rest = top.filter((id) => !chosen.includes(id));
  const moved = moveAll(run, chosen, step.to, 'effect', step.to === 'battlefield' ? { controller: seat } : {});
  // "You may reveal a creature card from among them": only what was taken is shown (CR 701.16a).
  if (step.revealTaken && step.to === 'hand') showTo(state, moved, 'all');
  if (step.rest === 'bottom') moveAll(run, rest, 'library', 'effect', { pos: 'bottom' });
  else if (step.rest === 'graveyard') moveAll(run, rest, 'graveyard', 'effect');
  memo.them = moved;
  return 'next';
}

// --- mana ------------------------------------------------------------------------------------

function mana(run: Run, step: Extract<StepIR, { op: 'addMana' }>, answers: Answer[] | null): Out {
  const { state } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Add the mana (the engine could not work out how much).');
  let options: ManaType[][];
  if (step.choices === 'anyColor') options = COLORS.map((c) => [c]);
  else if (step.choices === 'commanderIdentity') {
    const colors = new Set<Color>();
    for (const card of Object.values(state.cards)) if (card.commander && card.owner === run.you) for (const c of findDef(run.lib, card.def)?.colorIdentity ?? []) colors.add(c);
    options = COLORS.filter((c) => colors.has(c)).map((c) => [c]);
  } else options = step.choices.map((c) => [...c] as ManaType[]);
  // No colour to choose from (CR 106.5) or an amount of nothing: no mana, and that is what the text says.
  if (options.length === 0 || n === 0) return 'next';
  const add = (made: ManaType[]): Out => {
    // CR 106.4.
    addMana(state, run.you, made.map((type) => ({ type, snow: false, source: run.self, restriction: step.restriction ? clone(step.restriction) : null, ...(step.keep ? { keep: true as const } : {}) })));
    emit(state, 'public', { k: 'mana', seat: run.you, source: run.self, added: made });
    return 'next';
  };
  if (step.combination && options.length > 1) {
    // "n mana in any combination of colors": asked colour by colour, how many of what is left;
    // the last colour takes the rest. The default is all of it in the first colour asked.
    const picked: number[] = Array.isArray(run.memo.scr) ? [...(run.memo.scr as number[])] : [];
    const left = (): number => n - picked.reduce((a, b) => a + b, 0);
    if (answers) {
      const a = answers[0];
      picked.push(a?.k === 'chooseNumber' ? Math.max(0, Math.min(left(), Math.floor(a.n))) : left());
    }
    while (picked.length < options.length - 1 && left() === 0) picked.push(0);
    if (picked.length < options.length - 1) {
      const i = picked.length;
      const sym = (o: ManaType[]): string => o.map((m) => '{' + m + '}').join('');
      const so = picked.flatMap((k, j) => (k > 0 ? [k + ' ' + sym(options[j] as ManaType[])] : []));
      run.memo.scr = picked;
      return askFor(run, makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'choosing which mana to add',
        body: {
          k: 'chooseNumber', min: 0, max: left(),
          text: 'Adding ' + n + ' mana in any combination' + (so.length > 0 ? ' (so far ' + so.join(', ') + ')' : '') + ': how many of the ' + left() + ' left are ' + sym(options[i] as ManaType[]) + '? Next: ' + options.slice(i + 1).map(sym).join(', ') + '.',
        },
        default: { k: 'chooseNumber', n: left() },
      }));
    }
    picked.push(left());
    return add(options.flatMap((o, j) => Array.from({ length: picked[j] ?? 0 }, () => o).flat()));
  }
  let pick = 0;
  if (options.length > 1) {
    if (!answers) {
      return askFor(run, makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'choosing which mana to add',
        body: { k: 'modes', min: 1, max: 1, texts: options.map((o) => 'Add ' + o.map((m) => '{' + m + '}').join('')) },
        default: { k: 'modes', modes: [0] },
      }));
    }
    const a = answers[0];
    pick = a?.k === 'modes' && a.modes[0] !== undefined && a.modes[0] < options.length ? a.modes[0] : 0;
  }
  return add(Array.from({ length: n }, () => options[pick] as ManaType[]).flat());
}

// --- counterspells and payments --------------------------------------------------------------

/** CR 101.2: whether the spell says it can't be countered (a rule on the spell itself). */
export function cantBeCountered(state: GameState, lib: CardLibrary, id: ObjId): boolean {
  return chars(state, lib, id).abilities.some((a) => a.ir.kind === 'static' && a.ir.mods.some((m) => 'rule' in m && m.rule.k === 'cantBeCountered'));
}

/** Whether a seat could pay a cost right now, without choosing anything (the quick check behind the question). */
function canPayNow(run: Run, seat: Seat, cost: CostIR, source: ObjId | null): boolean {
  return costs.canPay(run.state, run.lib, seat, cost, source);
}

/**
 * Pays a cost as part of an effect (CR 118.12): the engine's own plan for the mana, the first
 * candidates for anything to be chosen. False when it could not be paid; nothing is paid then.
 */
function payNow(run: Run, seat: Seat, cost: CostIR, source: ObjId | null): boolean {
  const { state, lib } = run;
  const plan = planPayment(state, lib, seat, cost, { x: null, forObj: null });
  if (plan === null && (cost.mana ?? []).length > 0) return false;
  const chosen: ObjId[][] = cost.parts.map((part) => {
    if (part.k === 'life' || part.k === 'removeCounters' || part.k === 'unread' || part.what.t === 'self') return [];
    const n = typeof part.n === 'number' ? part.n : 0;
    return costs.candidatesFor(state, lib, seat, part, source).slice(0, n);
  });
  return costs.payCost(state, lib, seat, cost, source, { plan, x: null, chosen }, null).ok;
}

function costText(cost: CostIR): string {
  const mana = (cost.mana ?? []).map((s) => {
    switch (s.kind) {
      case 'generic': return '{' + s.n + '}';
      case 'color': return '{' + s.c + '}';
      case 'colorless': return '{C}';
      case 'x': return '{X}';
      case 'snow': return '{S}';
      default: return '{?}';
    }
  }).join('');
  const parts = cost.parts.map((p) => (p.k === 'life' ? 'pay ' + (typeof p.n === 'number' ? p.n : 'some') + ' life' : p.k === 'unread' ? p.text : p.k));
  return [mana, ...parts].filter((x) => x !== '').join(', ') || 'nothing';
}

function counter(run: Run, step: Extract<StepIR, { op: 'counter' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const ids = objectsOf(run, step.what).filter((id) => findObject(state, id)?.zone === 'stack' && id !== run.obj.id);
  const id = ids[0];
  if (id === undefined) return 'next';
  const target = getObject(state, id);
  if (step.unless) {
    // CR 118.12: its controller may pay to stop it.
    const payer = target.controller;
    if (!answers && isPlaying(state, payer) && canPayNow(run, payer, step.unless, target.id)) {
      return askFor(run, makePrompt(state, {
        seat: payer, for: target.id, title: 'deciding whether to pay',
        body: { k: 'yesNo', text: 'Pay ' + costText(step.unless) + '? Otherwise your spell or ability is countered.' }, default: { k: 'yesNo', yes: false },
      }));
    }
    const a = answers?.[0];
    if (a && a.k === 'yesNo' && a.yes && payNow(run, payer, step.unless, target.id)) return 'next';
  }
  // CR 701.6a; CR 101.2 for a spell that can't be countered.
  if (target.stack?.kind === 'spell' && cantBeCountered(state, lib, id)) return 'next';
  removeFromStack(state, lib, id, 'countered', 'graveyard');
  memo.them = [];
  return 'next';
}

function pay(run: Run, step: Extract<StepIR, { op: 'pay' }>, answers: Answer[] | null): Out {
  const { state, memo } = run;
  const seats = players(run, step.who, step.whoRef);
  // One player at a time; scr is how many have answered. The first who pays decides it.
  let done = typeof memo.scr === 'number' ? memo.scr : 0;
  for (;;) {
    const seat = seats[done];
    if (seat === undefined) return step.otherwise?.steps ?? 'next';
    if (answers) {
      const a = answers[0];
      answers = null;
      if (a && a.k === 'yesNo' && a.yes && payNow(run, seat, step.cost, run.self)) return step.then?.steps ?? 'next';
    } else if (canPayNow(run, seat, step.cost, run.self)) {
      memo.scr = done;
      return askFor(run, makePrompt(state, {
        seat, for: run.obj.id, title: 'deciding whether to pay',
        body: { k: 'yesNo', text: 'Pay ' + costText(step.cost) + '?' }, default: { k: 'yesNo', yes: false },
      }));
    }
    done += 1;
    memo.scr = done;
  }
}

/** For the confirm prompt and tests: whether every instruction of an effect has an executor (none is manual). */
export function fullyAutomatic(steps: readonly StepIR[]): boolean {
  const ok = (e: EffectIR | undefined): boolean => e === undefined || fullyAutomatic(e.steps);
  return steps.every((s) => {
    switch (s.op) {
      case 'manual': return false;
      case 'may': return ok(s.body) && ok(s.ifYouDo) && ok(s.whenYouDo) && ok(s.ifYouDont);
      case 'flip': return ok(s.win) && ok(s.lose);
      case 'modal': return s.modes.every((m) => ok(m));
      case 'delayed': return ok(s.body);
      case 'pay': case 'if': return ok(s.then) && ok(s.otherwise);
      default: return true;
    }
  });
}

/** Keywords the engine knows by name but does not carry out (the table does). */
const KEYWORDS_BY_HAND: readonly string[] = ['crew', 'cascade'];

/**
 * Whether the engine carries out the whole ability with no "resolve by hand" in it: it was
 * understood, every step has an executor, every cost can be paid by the engine, and a static or
 * replacement ability is one the engine applies itself.
 */
export function isAutomatic(a: import('./ir.js').AbilityIR): boolean {
  type AbilityIR = import('./ir.js').AbilityIR;
  if (a.conf !== 'understood') return false;
  const costOk = (c: CostIR | undefined): boolean => c === undefined || c.parts.every((p) => p.k !== 'unread');
  const nested = (abs: readonly AbilityIR[]): boolean => abs.every(isAutomatic);
  const stepsOk = (steps: readonly StepIR[]): boolean => fullyAutomatic(steps) && steps.every((s) => {
    if (s.op === 'grant') return nested(s.abilities);
    if (s.op === 'token') return nested(s.spec.abilities);
    if (s.op === 'may') return stepsOk(s.body.steps) && stepsOk(s.ifYouDo?.steps ?? []) && stepsOk(s.whenYouDo?.steps ?? []) && stepsOk(s.ifYouDont?.steps ?? []);
    if (s.op === 'flip') return stepsOk(s.win?.steps ?? []) && stepsOk(s.lose?.steps ?? []);
    if (s.op === 'modal') return s.modes.every((m) => stepsOk(m.steps));
    if (s.op === 'pay' || s.op === 'if') return (s.op === 'if' ? s.cond.c !== 'manual' : costOk(s.cost)) && stepsOk(s.then?.steps ?? []) && stepsOk(s.otherwise?.steps ?? []);
    if (s.op === 'delayed') return stepsOk(s.body.steps);
    if (s.op === 'addMana') return s.restriction?.k !== 'manual';
    return true;
  });
  switch (a.kind) {
    case 'keyword': return !KEYWORDS_BY_HAND.includes(a.kw) && costOk(a.cost);
    case 'spell': return stepsOk(a.effect.steps);
    case 'activated': return costOk(a.cost) && a.cond?.c !== 'manual' && stepsOk(a.effect.steps);
    case 'triggered': return a.ifCond?.c !== 'manual' && stepsOk(a.effect.steps);
    case 'static':
      return a.cond?.c !== 'manual' && a.mods.every((m) => ('rule' in m
        ? m.rule.k !== 'manual' && m.rule.k !== 'mustBlock' && m.rule.k !== 'castFrom'
        : m.modify.k !== 'addAbilities' || nested(m.modify.abilities)));
    case 'replacement': return ['entersTapped', 'entersWithCounters', 'moveInstead', 'prevent'].includes(a.rep.apply.k) && (a.rep.event === 'enter' || a.rep.event === 'zoneChange' || a.rep.event === 'damage');
    case 'deckRule': return true;
    default: return false;
  }
}

export type { ObjectFilter };
