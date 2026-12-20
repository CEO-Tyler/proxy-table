// Triggered abilities (CR 603): finding what triggered, and putting it on the stack.
//
// Stage 1 item E. collect() reads the events since state.triggerCursor and matches each against
// the triggered abilities given as IR data (TriggerIR in ir.ts), the delayed triggers in
// state.delayed and the built-in rule triggers (none in Stage 1). putPendingTriggers() puts
// what triggered on the stack in APNAP order, asking a player with two or more to order them.
//
// Which objects see an event (CR 603.2, 603.6a, 603.10a): an ability triggers if its source was
// on the battlefield right after the event, or, for a leaves-the-battlefield event, right
// before it. collect() runs after a whole action, so it rebuilds that from the events: an
// object that entered later in the batch did not see earlier events, and an object that left
// later in the batch is read from the last known information its zone event carries. Objects
// that leave the battlefield in one run of zone events (zones.moveObjects emits them back to
// back) left at the same time and see each other leave.
import { ask, makePrompt, takeAnswer } from './agenda.js';
import * as characteristics from './characteristics.js';
import { clone } from './clone.js';
import type { AnswerChecker, TriggersModule } from './contracts.js';
import type { GameEvent } from './events.js';
import { emit, eventsSince } from './events.js';
import type { AbilityOf, Comparison, ConditionIR, Confidence, ObjectFilter, Quantity, TriggerIR } from './ir.js';
import { dataSpan, minConfidence } from './ir.js';
import type { CardLibrary } from './library.js';
import type { TriggerOption } from './prompts.js';
import type { Binding, Derived, GameState, ObjId, PendingTrigger, Seat } from './state.js';
import {
  apnapOrder, countersOn, findObject, getObject, hasKeyword, hasSubtype, hasSupertype, hasType, isPlaying, playerOf,
} from './state.js';
import { newId } from './rng.js';
import * as zones from './zones.js';

// ---------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------

/** Who and what an ability is evaluated for: its controller and its source (for "you", "another", "~"). */
interface Ctx { controller: Seat; source: ObjId | null }

function compare(a: number, cmp: Comparison, b: number): boolean {
  switch (cmp) {
    case '<': return a < b;
    case '<=': return a <= b;
    case '=': return a === b;
    case '>=': return a >= b;
    case '>': return a > b;
    case '!=': return a !== b;
  }
}

/** Whether an object, as d describes it, matches a filter (ir.ts ObjectFilter), relative to ctx. */
export function matchesFilter(state: GameState, f: ObjectFilter, d: Derived, ctx: Ctx): boolean {
  if (f.zone && d.zone !== f.zone) return false;
  if (f.types && !f.types.some((t) => hasType(d, t))) return false;
  if (f.subtypes && !f.subtypes.some((s) => hasSubtype(d, s))) return false;
  if (f.supertypes && !f.supertypes.some((s) => hasSupertype(d, s))) return false;
  if (f.colors && !f.colors.some((c) => d.colors.includes(c))) return false;
  if (f.colorless && d.colors.length > 0) return false;
  if (f.controller === 'you' && d.controller !== ctx.controller) return false;
  if (f.controller === 'opponent' && d.controller === ctx.controller) return false;
  if (f.tapped !== undefined && d.tapped !== f.tapped) return false;
  if (f.other && d.id === ctx.source) return false;
  if (f.nameIsSelf && d.id !== ctx.source) return false;
  if (f.token !== undefined && (d.kind === 'token') !== f.token) return false;
  if (f.commander !== undefined && d.commander !== f.commander) return false;
  if (f.keyword && !hasKeyword(d, f.keyword)) return false;
  if (f.name !== undefined && d.name !== f.name) return false;
  const combat = state.turn.combat;
  if (f.attacking !== undefined && (combat?.attackers.some((a) => a.id === d.id) ?? false) !== f.attacking) return false;
  if (f.blocking !== undefined && (combat?.blockers.some((b) => b.id === d.id) ?? false) !== f.blocking) return false;
  if (f.power && (d.power === null || !compare(d.power, f.power[0], f.power[1]))) return false;
  if (f.toughness && (d.toughness === null || !compare(d.toughness, f.toughness[0], f.toughness[1]))) return false;
  if (f.manaValue && !compare(d.manaValue, f.manaValue[0], f.manaValue[1])) return false;
  if (f.not && matchesFilter(state, f.not, d, ctx)) return false;
  return true;
}

/** "your", "opponent" or "each" (the default), for the player an event concerns. */
function whoseOk(whose: TriggerIR['whose'], player: Seat, ctx: Ctx): boolean {
  if (whose === 'your') return player === ctx.controller;
  if (whose === 'opponent') return player !== ctx.controller;
  return true;
}

/** A number, or null when it cannot be worked out at trigger time. */
function quantity(state: GameState, lib: CardLibrary, q: Quantity, ctx: Ctx): number | null {
  if (typeof q === 'number') return q;
  if ('count' in q) return battlefieldMatching(state, lib, q.count, ctx);
  if ('lifeOf' in q) return q.lifeOf === 'you' ? playerOf(state, ctx.controller).life : null;
  if ('countersOn' in q) {
    if (q.countersOn.t !== 'self' || ctx.source === null) return null;
    const src = findObject(state, ctx.source);
    return src ? countersOn(src, q.kind) : null;
  }
  if ('stat' in q) {
    if (q.of.t !== 'self' || ctx.source === null || !findObject(state, ctx.source)) return null;
    const d = characteristics.chars(state, lib, ctx.source);
    return q.stat === 'manaValue' ? d.manaValue : (q.stat === 'power' ? d.power : d.toughness);
  }
  return null;
}

function battlefieldMatching(state: GameState, lib: CardLibrary, f: ObjectFilter, ctx: Ctx): number {
  return characteristics.allChars(state, lib, 'battlefield').filter((d) => matchesFilter(state, f, d, ctx)).length;
}

/** An intervening "if" (CR 603.4): true, false, or null when the engine cannot tell. */
export function condition(state: GameState, lib: CardLibrary, c: ConditionIR, ctx: Ctx): boolean | null {
  switch (c.c) {
    case 'controls': {
      const n = battlefieldMatching(state, lib, { ...c.filter, controller: c.filter.controller ?? 'you' }, ctx);
      return c.n ? compare(n, c.n[0], c.n[1]) : n >= 1;
    }
    case 'compare': {
      const a = quantity(state, lib, c.a, ctx);
      const b = quantity(state, lib, c.b, ctx);
      return a === null || b === null ? null : compare(a, c.cmp, b);
    }
    case 'yourTurn': return state.turn.active === ctx.controller;
    case 'not': {
      const v = condition(state, lib, c.cond, ctx);
      return v === null ? null : !v;
    }
    case 'all': case 'any': {
      const vs = c.conds.map((x) => condition(state, lib, x, ctx));
      if (c.c === 'all') return vs.includes(false) ? false : vs.includes(null) ? null : true;
      return vs.includes(true) ? true : vs.includes(null) ? null : false;
    }
    case 'manual': return null;
  }
}

// ---------------------------------------------------------------------------------------------
// The event timeline
// ---------------------------------------------------------------------------------------------

/** One object that may have been a source during the batch of events, and when it was on the battlefield. */
interface Candidate {
  /** Its characteristics: live for an object still on the battlefield, else its last known information. */
  d: Derived;
  /** seq of the event that put it onto the battlefield in this batch; -1: it was there before. */
  entered: number;
  /** For an object that left: the seq of its zone event and the first seq of the simultaneous run it belongs to. */
  left: { seq: number; run: number } | null;
}

/** What one event is about, for matching. */
interface Fact {
  ev: TriggerIR['ev'];
  /** The object concerned, if any, as it is (or last was). */
  subject: Derived | null;
  /** The player concerned: the one drawing, casting, gaining life, whose step it is, damaged. */
  player: Seat | null;
  /** For leaves-the-battlefield events, which look back (CR 603.10a). */
  looksBack: boolean;
  combat: boolean;
  step: GameState['turn']['step'] | null;
  /** How many times it triggers (CR 603.2c): once per card drawn. */
  times: number;
  bindings: Record<string, Binding>;
}

/** The facts of one event (one event can be several: a zone change to the graveyard is both "dies" and "leaves"). */
function factsOf(e: GameEvent, find: (id: ObjId) => Derived | null): Fact[] {
  const base = { player: null, looksBack: false, combat: false, step: null, times: 1 } as const;
  const objFact = (ev: TriggerIR['ev'], id: ObjId): Fact | null => {
    const subject = find(id);
    return subject ? { ...base, ev, subject, player: subject.controller, bindings: { it: { obj: id } } } : null;
  };
  const b = e.e;
  switch (b.k) {
    case 'zone': {
      const out: Fact[] = [];
      if (b.to === 'battlefield' && b.new !== null) {
        const f = objFact('enters', b.new);
        if (f) out.push(f);
      }
      if (b.from === 'battlefield' && b.to !== 'battlefield') {
        const it: Record<string, Binding> = { itLki: { lki: clone(b.lki) } };
        if (b.new !== null) it.it = { obj: b.new };
        const leave = { ...base, subject: b.lki, player: b.lki.controller, looksBack: true, bindings: it };
        out.push({ ...leave, ev: 'leaves' });
        if (b.to === 'graveyard') out.push({ ...leave, ev: 'dies' });
      }
      if (b.cause === 'mill' && b.from === 'library' && b.to === 'graveyard') {
        out.push({ ...base, ev: 'mills', subject: b.lki, player: b.seat, bindings: b.new === null ? {} : { it: { obj: b.new } } });
      }
      return out;
    }
    case 'created': {
      if (b.zone !== 'battlefield') return [];
      const f = objFact('enters', b.obj);
      return f ? [f] : [];
    }
    case 'attack': case 'block': case 'tap': {
      const f = objFact(b.k === 'attack' ? 'attacks' : b.k === 'block' ? 'blocks' : 'tapped', b.obj);
      return f ? [f] : [];
    }
    case 'cast': {
      const subject = find(b.obj);
      return [{ ...base, ev: 'cast', subject, player: b.controller, bindings: { it: { obj: b.obj } } }];
    }
    case 'damage': {
      const out: Fact[] = [];
      const src = find(b.src);
      const toPlayer = 'player' in b.to ? b.to.player : null;
      const amount: Binding = { n: b.n };
      const victim: Record<string, Binding> = 'player' in b.to ? { player: { player: b.to.player } } : { it: { obj: b.to.obj } };
      if (src) out.push({ ...base, ev: 'dealsDamage', subject: src, player: toPlayer, combat: b.combat, bindings: { ...victim, source: { obj: b.src }, amount } });
      const target = 'obj' in b.to ? find(b.to.obj) : null;
      if (toPlayer !== null) out.push({ ...base, ev: 'dealtDamage', subject: null, player: toPlayer, combat: b.combat, bindings: { ...victim, source: { obj: b.src }, amount } });
      else if (target) out.push({ ...base, ev: 'dealtDamage', subject: target, player: target.controller, combat: b.combat, bindings: { ...victim, source: { obj: b.src }, amount } });
      return out;
    }
    case 'draw':
      return b.n > 0 ? [{ ...base, ev: 'draws', subject: null, player: b.seat, times: b.n, bindings: { player: { player: b.seat } } }] : [];
    case 'life':
      return b.delta > 0 && b.cause !== 'fix'
        ? [{ ...base, ev: 'gainsLife', subject: null, player: b.seat, bindings: { player: { player: b.seat }, amount: { n: b.delta } } }]
        : [];
    case 'step':
      return [{ ...base, ev: 'step', subject: null, player: b.active, step: b.step, bindings: { player: { player: b.active } } }];
    default:
      // 'becomesTarget' has no event in Stage 1 (events.ts has no targeting event).
      return [];
  }
}

/** Whether a TriggerIR matches a fact, for an ability with this controller and source. */
export function triggerMatches(state: GameState, when: TriggerIR, fact: Fact, ctx: Ctx): boolean {
  if (when.ev !== fact.ev) return false;
  if (when.combat && !fact.combat) return false;
  if (when.ev === 'step' && when.step !== undefined && when.step !== fact.step) return false;
  if (when.whose !== undefined) {
    if (fact.player === null || !whoseOk(when.whose, fact.player, ctx)) return false;
  }
  if (when.filter) {
    if (!fact.subject || !matchesFilter(state, when.filter, fact.subject, ctx)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------
// collect
// ---------------------------------------------------------------------------------------------

/** The sources that may have seen the batch, with their time on the battlefield. */
function candidates(state: GameState, lib: CardLibrary, events: readonly GameEvent[]): { pool: Candidate[]; runs: Map<number, number> } {
  const entered = new Map<ObjId, number>();
  const left = new Map<ObjId, { seq: number; run: number; lki: Derived }>();
  const runs = new Map<number, number>();
  let run = -1;
  let prevWasLeave = false;
  for (const e of events) {
    const b = e.e;
    const isLeave = b.k === 'zone' && b.from === 'battlefield' && b.to !== 'battlefield';
    if (isLeave) {
      if (!prevWasLeave) run = e.seq;
      runs.set(e.seq, run);
      left.set(b.old, { seq: e.seq, run, lki: b.lki });
    }
    prevWasLeave = isLeave;
    if (b.k === 'zone' && b.to === 'battlefield' && b.new !== null) entered.set(b.new, e.seq);
    if (b.k === 'created' && b.zone === 'battlefield') entered.set(b.obj, e.seq);
  }
  const out: Candidate[] = [];
  for (const d of characteristics.allChars(state, lib, 'battlefield')) {
    out.push({ d, entered: entered.get(d.id) ?? -1, left: null });
  }
  for (const [id, l] of left) {
    out.push({ d: l.lki, entered: entered.get(id) ?? -1, left: { seq: l.seq, run: l.run } });
  }
  return { pool: out, runs };
}

/** Whether a candidate saw an event: there right after it, or for a look-back event right before it. */
function saw(c: Candidate, e: GameEvent, fact: Fact, runOf: (seq: number) => number): boolean {
  if (fact.looksBack) {
    if (c.entered >= e.seq) return false;
    return c.left === null || c.left.run >= runOf(e.seq);
  }
  if (c.entered > e.seq) return false;
  return c.left === null || c.left.seq > e.seq;
}

/** CR 603.2-603.4, 603.7, 603.10; see TriggersModule in contracts.ts. */
export const collect: TriggersModule['collect'] = (state, lib) => {
  const events = eventsSince(state, state.triggerCursor);
  state.triggerCursor = state.eventSeq;
  if (events.length === 0) return 0;

  const { pool, runs } = candidates(state, lib, events);
  const live = new Map<ObjId, Derived>();
  for (const c of pool) if (c.left === null) live.set(c.d.id, c.d);
  const lkiOf = new Map<ObjId, Derived>();
  for (const c of pool) if (c.left !== null) lkiOf.set(c.d.id, c.d);
  const find = (id: ObjId): Derived | null => {
    const d = live.get(id) ?? lkiOf.get(id);
    if (d) return d;
    return findObject(state, id) ? characteristics.chars(state, lib, id) : null;
  };
  // The first seq of the run of simultaneous leave events each leave event belongs to.
  const runOf = (seq: number): number => runs.get(seq) ?? seq;

  let added = 0;
  const add = (t: Omit<PendingTrigger, 'id'>): void => {
    state.pendingTriggers.push({ id: newTriggerId(state), ...t });
    added += 1;
  };

  for (const e of events) {
    for (const fact of factsOf(e, find)) {
      // Triggered abilities of objects (CR 603.2, 603.6, 603.10).
      for (const c of pool) {
        if (!saw(c, e, fact, runOf)) continue;
        c.d.abilities.forEach((a, index) => {
          if (a.ir.kind !== 'triggered') return;
          const ir = a.ir;
          const ctx: Ctx = { controller: c.d.controller, source: c.d.id };
          if (!isPlaying(state, ctx.controller) || !triggerMatches(state, ir.when, fact, ctx)) return;
          // CR 603.4: an intervening "if" is checked now; one the engine cannot read triggers and is confirmed later.
          let confidence: Confidence = ir.conf;
          if (ir.ifCond) {
            const holds = condition(state, lib, ir.ifCond, ctx);
            if (holds === false) return;
            if (holds === null) confidence = minConfidence(confidence, 'partial');
          }
          for (let i = 0; i < fact.times; i++) {
            add({
              controller: ctx.controller, source: c.d.id, sourceLki: clone(c.d), ability: clone(ir), abilityIndex: index,
              delayed: null, builtin: null, event: e.seq, bindings: clone(fact.bindings), confidence, text: ir.span.text,
            });
          }
        });
      }
      // Delayed triggered abilities (CR 603.7); one without a duration triggers once (603.7b).
      for (const dt of [...state.delayed]) {
        const ctx: Ctx = { controller: dt.controller, source: dt.source };
        if (!isPlaying(state, ctx.controller) || !triggerMatches(state, dt.when, fact, ctx)) continue;
        const ability: AbilityOf<'triggered'> = {
          kind: 'triggered', conf: dt.confidence, span: dataSpan(dt.text), when: clone(dt.when), optional: false, effect: clone(dt.effect),
        };
        const src = dt.source === null ? null : find(dt.source);
        add({
          controller: dt.controller, source: dt.source, sourceLki: src ? clone(src) : null, ability, abilityIndex: null,
          delayed: dt.id, builtin: null, event: e.seq, bindings: { ...clone(dt.bindings), ...clone(fact.bindings) },
          confidence: dt.confidence, text: dt.text,
        });
        if (dt.once) state.delayed = state.delayed.filter((x) => x.id !== dt.id);
      }
    }
  }
  return added;
};

/** A pending trigger id that no other pending trigger has, from the state's generator. */
function newTriggerId(state: GameState): string {
  return newId(state, 't', (id) => state.pendingTriggers.some((t) => t.id === id));
}

// ---------------------------------------------------------------------------------------------
// Putting triggers on the stack
// ---------------------------------------------------------------------------------------------

/** One pending trigger becomes a triggered ability on the stack (CR 603.3), and is announced. */
function putOne(state: GameState, lib: CardLibrary, t: PendingTrigger): void {
  state.pendingTriggers = state.pendingTriggers.filter((x) => x.id !== t.id);
  // CR 800.4d: a trigger of a player who left is not put on the stack.
  if (!isPlaying(state, t.controller)) return;
  const id = zones.createStackAbility(state, lib, {
    kind: 'triggered',
    controller: t.controller,
    source: t.source,
    ability: t.ability === null ? null : clone(t.ability),
    abilityIndex: t.abilityIndex,
    text: t.text,
    confidence: t.confidence,
    bindings: clone(t.bindings),
  });
  // StackAbilityInit has no field for the source's last known information: fill it in here.
  const stack = getObject(state, id).stack;
  if (stack && stack.sourceLki === null && t.sourceLki !== null) stack.sourceLki = clone(t.sourceLki);
  emit(state, 'public', { k: 'trigger', obj: id, controller: t.controller });
}

/** The ordering prompt for one seat's triggers, default: the order they triggered. */
function orderPrompt(state: GameState, seat: Seat, mine: readonly PendingTrigger[]) {
  const items: TriggerOption[] = mine.map((t) => ({ id: t.id, source: t.source, text: t.text }));
  return makePrompt(state, {
    seat,
    title: 'ordering triggered abilities',
    body: { k: 'orderTriggers', items },
    default: { k: 'orderTriggers', order: mine.map((t) => t.id) },
  });
}

/**
 * Puts each seat's triggers on the stack in APNAP order (CR 603.3b, 101.4), stopping to ask a
 * seat that has two or more; the 'putTriggers' task carries on from there with the answer.
 */
function putFrom(state: GameState, lib: CardLibrary, seats: readonly Seat[]): void {
  for (let i = 0; i < seats.length; i++) {
    const seat = seats[i] as Seat;
    if (!isPlaying(state, seat)) continue;
    const mine = state.pendingTriggers.filter((t) => t.controller === seat);
    if (mine.length >= 2) {
      ask(state, orderPrompt(state, seat, mine), { k: 'putTriggers', seats: seats.slice(i), stage: 1, memo: {} });
      return;
    }
    for (const t of mine) putOne(state, lib, t);
  }
}

/** CR 603.3b; see TriggersModule in contracts.ts. */
export const putPendingTriggers: TriggersModule['putPendingTriggers'] = (state, lib) => {
  if (state.result !== null || state.pending !== null) return false;
  // A legend-rule or commander choice still to be made is part of the same check of
  // state-based actions (CR 117.5): triggers wait until it is done.
  if (state.agenda.some((t) => t.k === 'sbaChoice' || t.k === 'putTriggers')) return false;
  state.pendingTriggers = state.pendingTriggers.filter((t) => isPlaying(state, t.controller));
  if (state.pendingTriggers.length === 0) return false;
  const seats = apnapOrder(state).filter((s) => state.pendingTriggers.some((t) => t.controller === s));
  putFrom(state, lib, seats);
  return true;
};

/** Runs 'putTriggers': stage 0 starts with its seats; later stages take the first seat's order first. */
export const runTask: TriggersModule['runTask'] = (state, lib, t) => {
  if (t.stage === 0) {
    putFrom(state, lib, t.seats);
    return;
  }
  const answer = takeAnswer(state, 'orderTriggers');
  const [seat, ...rest] = t.seats;
  if (seat === undefined) return;
  const mine = state.pendingTriggers.filter((p) => p.controller === seat);
  const ordered = [
    ...answer.order.flatMap((id) => mine.filter((p) => p.id === id)),
    ...mine.filter((p) => !answer.order.includes(p.id)),
  ];
  for (const p of ordered) putOne(state, lib, p);
  putFrom(state, lib, rest);
};

/**
 * The game-rule check of 'orderTriggers' answers: every offered trigger exactly once.
 * contracts.PROMPT_OWNER does not route this kind here; answers.validateAnswer's own
 * permutation check says the same.
 */
export const checkAnswer: AnswerChecker = (_state, _lib, prompt, answer) => {
  if (prompt.body.k !== 'orderTriggers' || answer.k !== 'orderTriggers') return null;
  const ids = prompt.body.items.map((i) => i.id);
  const order = answer.order;
  const ok = order.length === ids.length && new Set(order).size === order.length && order.every((id) => ids.includes(id));
  return ok ? null : 'Put every one of these triggered abilities in order, each once.';
};
