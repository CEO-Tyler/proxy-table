// Costs and paying them (CR 118, 601.2f-h, 107.3).
//
// totalCost works out what a spell or ability on the stack costs (CR 601.2f). payCost pays a cost
// in full or not at all (CR 601.2h, 118.3): everything is checked first, so a refusal leaves the
// state untouched, and only then is anything done. The 'pay' task asks the player to accept the
// planner's proposal (payment.ts) or to pay from the pool after tapping by hand (CR 605.3a).
import type { CostSymbol } from '@proxytable/shared';
import { ask, makePrompt, takeAnswer, takeAnswers } from './agenda.js';
import { allChars, chars } from './characteristics.js';
import { clone } from './clone.js';
import { tax } from './commander.js';
import type { AnswerChecker, CostsModule, Refusal, TaskRunner } from './contracts.js';
import { emit } from './events.js';
import type { CostIR, CostPart, ObjectFilter, Quantity } from './ir.js';
import type { CardLibrary } from './library.js';
import {
  activateNow, checkActivation, matchesFilter, maySpend, optionFor, payTargetOf, pickOption, refuse, sickForTap, unitsOf,
} from './mana.js';
import { exactlyPays, planPaymentWith, type PlanExtra } from './payment.js';
import type { PaymentPlan, Prompt } from './prompts.js';
import type { GameState, Json, ManaUnit, ObjId, PaidRecord, Seat, TaskOf, ZoneName } from './state.js';
import { emptyPaid, findObject, getObject, makeMoveRequest, playerOf, zoneList } from './state.js';
import { moveObjects } from './zones.js';

// ---------------------------------------------------------------------------------------------
// The total cost (CR 601.2f)
// ---------------------------------------------------------------------------------------------

/** Mana symbols as a generic amount and everything else, to add and take away from. */
function split(symbols: readonly CostSymbol[], x: number): { generic: number; rest: CostSymbol[] } {
  let generic = 0;
  const rest: CostSymbol[] = [];
  for (const s of symbols) {
    if (s.kind === 'generic') generic += s.n;
    else if (s.kind === 'x') generic += x;
    else rest.push(clone(s));
  }
  return { generic, rest };
}

/** Takes one colored or colorless mana off the cost; when the cost has none of that type, generic mana instead (CR 118.7a-d). */
function reduceBy(cost: { generic: number; rest: CostSymbol[] }, delta: CostSymbol): void {
  const less = (n: number): void => { cost.generic = Math.max(0, cost.generic - n); };
  const dropOne = (match: (s: CostSymbol) => boolean): void => {
    const at = cost.rest.findIndex(match);
    if (at >= 0) cost.rest.splice(at, 1); else less(1);
  };
  switch (delta.kind) {
    case 'generic': less(delta.n); break;
    case 'color': dropOne((s) => s.kind === 'color' && s.c === delta.c); break;
    case 'colorless': dropOne((s) => s.kind === 'colorless'); break;
    case 'snow': less(1); break;
    case 'x': break;
    case 'hybrid': {
      // The payer chooses a half (CR 118.7e): the first one the cost can use, else the first.
      const pick = delta.options.find((o) => (typeof o === 'string' ? cost.rest.some((s) => (s.kind === 'color' && s.c === o) || (o === 'C' && s.kind === 'colorless')) : false)) ?? delta.options[0];
      if (typeof pick === 'number') less(pick);
      else if (pick === 'C') reduceBy(cost, { kind: 'colorless' });
      else if (pick) reduceBy(cost, { kind: 'color', c: pick });
      break;
    }
    case 'phyrexian': if (delta.c) reduceBy(cost, { kind: 'color', c: delta.c }); else less(1); break;
  }
}

/** Cost changes of static abilities on the battlefield that apply to this spell (CR 601.2f, 613.11). */
function costChanges(state: GameState, lib: CardLibrary, spell: ObjId): { add: CostSymbol[]; reduce: CostSymbol[] } {
  const found = { add: [] as CostSymbol[], reduce: [] as CostSymbol[] };
  const d = chars(state, lib, spell);
  for (const src of allChars(state, lib, 'battlefield')) {
    for (const entry of src.abilities) {
      const ir = entry.ir;
      // A condition is not read in Stage 1: such an ability is left out rather than guessed.
      if (ir.kind !== 'static' || ir.cond !== undefined || (ir.zone !== undefined && ir.zone !== 'battlefield')) continue;
      for (const mod of ir.mods) {
        if (!('rule' in mod) || mod.rule.k !== 'costChange') continue;
        const rule = mod.rule;
        const who = rule.who === 'you' ? d.controller === src.controller : rule.who === 'eachOpponent' ? d.controller !== src.controller : rule.who === 'eachPlayer';
        if (!who || !matchesFilter(rule.spells, d, { controller: src.controller, source: src.id })) continue;
        (rule.reduce ? found.reduce : found.add).push(...rule.delta.map((s) => clone(s)));
      }
    }
  }
  return found;
}

/** Builds a cost without absent-or-undefined fields: state must stay plain JSON. */
function costOf(mana: CostSymbol[] | null, tap: boolean, untap: boolean, parts: CostPart[]): CostIR {
  const cost: CostIR = { parts };
  if (mana !== null) cost.mana = mana;
  if (tap) cost.tap = true;
  if (untap) cost.untap = true;
  return cost;
}

export const totalCost: CostsModule['totalCost'] = (state, lib, id) => {
  const obj = getObject(state, id);
  const sd = obj.stack;
  if (!sd) throw new Error('totalCost: ' + id + ' is not on the stack');
  const x = sd.x ?? 0;
  let base: CostIR = { parts: [] };
  if (sd.kind === 'spell') {
    if (obj.kind !== 'spellCopy') base = { mana: chars(state, lib, id).manaCost, parts: [] };
  } else if (sd.ability && (sd.ability.kind === 'activated' || (sd.ability.kind === 'keyword' && sd.ability.cost))) {
    base = sd.ability.kind === 'activated' ? sd.ability.cost : (sd.ability.cost as CostIR);
  }
  const hasMana = base.mana !== undefined;
  const sum = split(base.mana ?? [], x);
  // Additional costs and cost increases, then reductions (CR 601.2f).
  if (sd.kind === 'spell' && obj.kind !== 'spellCopy') {
    if (sd.castFrom === 'command' && obj.card !== null) sum.generic += tax(state, obj.card);
    const changes = costChanges(state, lib, id);
    for (const s of changes.add) {
      if (s.kind === 'generic') sum.generic += s.n; else if (s.kind === 'x') sum.generic += x; else sum.rest.push(clone(s));
    }
    for (const s of changes.reduce) reduceBy(sum, s);
  }
  const mana: CostSymbol[] = [...(sum.generic > 0 ? [{ kind: 'generic', n: sum.generic } as CostSymbol] : []), ...sum.rest];
  return costOf(hasMana || sd.kind === 'spell' || mana.length > 0 ? mana : null, base.tap === true, base.untap === true, clone(base.parts));
};

// ---------------------------------------------------------------------------------------------
// Non-mana parts
// ---------------------------------------------------------------------------------------------

type ObjectPart = Extract<CostPart, { k: 'sacrifice' | 'discard' | 'exile' | 'returnToHand' | 'tapOther' }>;

const quantity = (q: Quantity, x: number | null): number | null =>
  typeof q === 'number' ? (Number.isInteger(q) && q >= 0 ? q : null) : typeof q === 'object' && 'x' in q ? x : null;

const WORD: Record<ObjectPart['k'], string> = { sacrifice: 'sacrifice', discard: 'discard', exile: 'exile', returnToHand: 'return to hand', tapOther: 'tap' };

/** The zone the objects of a part come from. */
function zoneOfPart(part: ObjectPart): ZoneName {
  if (part.what.t === 'choose' && part.what.filter.zone) return part.what.filter.zone;
  return part.k === 'discard' ? 'hand' : 'battlefield';
}

/** Whether seat may use this object for the part: where it is, whose it is, what it is, whether it is tapped. */
function usable(state: GameState, lib: CardLibrary, seat: Seat, part: ObjectPart, source: ObjId | null, id: ObjId, filter: ObjectFilter | null): boolean {
  const obj = findObject(state, id);
  if (!obj || obj.zone !== zoneOfPart(part)) return false;
  if (obj.zone === 'battlefield' ? obj.controller !== seat : obj.owner !== seat) return false;
  if (part.k === 'tapOther' && obj.status.tapped) return false;
  if (filter === null) return true;
  return matchesFilter(filter, chars(state, lib, id), { controller: seat, source });
}

/** Every object seat could pay this part with. */
export function candidatesFor(state: GameState, lib: CardLibrary, seat: Seat, part: ObjectPart, source: ObjId | null): ObjId[] {
  if (part.what.t === 'self') return source !== null && usable(state, lib, seat, part, source, source, null) ? [source] : [];
  const zone = zoneOfPart(part);
  const ids = [...zoneList(state, zone, seat)];
  return ids.filter((id) => usable(state, lib, seat, part, source, id, (part.what as { filter: ObjectFilter }).filter));
}

interface Resolved { part: ObjectPart; objs: ObjId[] }
interface PartsCheck { ok: true; objects: Resolved[]; life: number; counters: { kind: string; n: number }[] }

/** Checks every non-mana part of a cost; chosen[i] are the objects for parts[i]. */
function checkParts(
  state: GameState, lib: CardLibrary, seat: Seat, cost: CostIR, source: ObjId | null, chosen: readonly (readonly ObjId[])[], x: number | null,
): PartsCheck | Refusal {
  const objects: Resolved[] = [];
  const counters: { kind: string; n: number }[] = [];
  const taken = new Set<ObjId>();
  let life = 0;
  for (let i = 0; i < cost.parts.length; i++) {
    const part = cost.parts[i] as CostPart;
    if (part.k === 'unread') return refuse('This cost was not understood and has to be paid by hand: ' + part.text);
    const n = quantity(part.n, x);
    if (n === null) return refuse('The engine cannot work out how much this costs. Pay it by hand.');
    if (part.k === 'life') { life += n; continue; }
    if (part.k === 'removeCounters') {
      const have = source === null ? undefined : findObject(state, source);
      if (!have || (have.counters[part.kind] ?? 0) < n) return refuse('There are not enough ' + part.kind + ' counters to remove.');
      counters.push({ kind: part.kind, n });
      continue;
    }
    let objs: ObjId[];
    if (part.what.t === 'self') {
      if (source === null || !usable(state, lib, seat, part, source, source, null)) return refuse('This cannot be used to ' + WORD[part.k] + ' itself now.');
      objs = [source];
    } else {
      objs = [...(chosen[i] ?? [])];
      if (objs.length !== n) return refuse('Choose exactly ' + n + ' to ' + WORD[part.k] + '.');
      for (const id of objs) {
        if (!usable(state, lib, seat, part, source, id, part.what.filter)) return refuse('One of the things chosen to ' + WORD[part.k] + ' does not qualify.');
      }
    }
    for (const id of objs) {
      if (taken.has(id)) return refuse('The same object cannot be chosen twice for a cost.');
      taken.add(id);
    }
    objects.push({ part, objs });
  }
  return { ok: true, objects, life, counters };
}

// ---------------------------------------------------------------------------------------------
// Checking a payment plan
// ---------------------------------------------------------------------------------------------

interface PlanCheck { ok: true; virtual: ManaUnit[]; spend: number[]; life: number; tapLife: number }

/**
 * Whether the plan really pays the mana of the cost, and what it would do (CR 601.2g-h, 605.3a):
 * each tap is an ability the seat could activate in turn, the units named are in the pool as it
 * will be after the taps and may be spent here (CR 106.6), and they pay the cost exactly.
 */
function checkPlan(
  state: GameState, lib: CardLibrary, seat: Seat, symbols: readonly CostSymbol[], plan: PaymentPlan, x: number | null,
  forObj: ObjId | null, sourceTapped: ObjId | null,
): PlanCheck | Refusal {
  if (symbols.some((s) => s.kind === 'x') && x === null) return refuse('Announce X first.');
  if (plan.x !== null && x !== null && plan.x !== x) return refuse('The plan is for a different X.');
  const virtual: ManaUnit[] = playerOf(state, seat).pool.map((u) => clone(u));
  const tapped = new Set<ObjId>();
  const sacrificed = new Set<ObjId>();
  let tapLife = 0;
  for (const tap of plan.taps) {
    const checked = checkActivation(state, lib, seat, tap.source, tap.ability);
    if (!checked.ok) return checked;
    const { info, d } = checked;
    if (info.tap || info.untap) {
      if (tapped.has(tap.source) || tap.source === sourceTapped) return refuse(d.name + ' cannot be tapped twice.');
      tapped.add(tap.source);
    }
    if (info.sacrificeSelf) {
      if (sacrificed.has(tap.source)) return refuse(d.name + ' cannot be sacrificed twice.');
      sacrificed.add(tap.source);
    }
    const option = optionFor(info, tap.produce);
    const picked = pickOption(info, option < 0 ? -1 : option);
    if (typeof picked !== 'number') return refuse(d.name + ' cannot add that mana.');
    tapLife += info.life;
    virtual.push(...unitsOf(d, info, picked));
  }
  if (plan.life + tapLife > playerOf(state, seat).life) return refuse('You do not have enough life.');
  const seen = new Set<number>();
  const target = payTargetOf(state, lib, forObj);
  for (const i of plan.fromPool) {
    const unit = virtual[i];
    if (!Number.isInteger(i) || !unit || seen.has(i)) return refuse('The plan spends mana that is not there.');
    seen.add(i);
    if (!maySpend(unit, target)) return refuse('That mana is restricted and cannot be spent here.');
  }
  const spent = plan.fromPool.map((i) => virtual[i] as ManaUnit);
  if (!exactlyPays(symbols, x ?? 0, spent, plan.life)) {
    return refuse(plan.fromPool.length === 0 && symbols.length > 0 ? 'The plan does not pay the cost.' : 'The mana in the plan does not exactly pay the cost.');
  }
  return { ok: true, virtual, spend: [...plan.fromPool], life: plan.life, tapLife };
}

/** The ability's source for a stack object, or null for a spell. */
function sourceOf(state: GameState, id: ObjId | null): ObjId | null {
  const obj = id === null ? undefined : findObject(state, id);
  return obj?.stack?.kind !== undefined && obj.stack.kind !== 'spell' ? obj.stack.source : null;
}

function lifeOfParts(cost: CostIR, x: number | null): number {
  return cost.parts.reduce((n, p) => n + (p.k === 'life' ? quantity(p.n, x) ?? 0 : 0), 0);
}

// ---------------------------------------------------------------------------------------------
// Paying
// ---------------------------------------------------------------------------------------------

/**
 * payCost for a payment made for the stack object forObj (what spending restrictions are checked
 * against, CR 106.6). payCost itself uses the spell or ability being cast, state.casting.
 */
export function payCostFor(
  state: GameState, lib: CardLibrary, seat: Seat, cost: CostIR, source: ObjId | null, choices: Parameters<CostsModule['payCost']>[5], forObj: ObjId | null,
): ReturnType<CostsModule['payCost']> {
  const symbols = cost.mana ?? [];
  const x = choices.x ?? choices.plan?.x ?? null;
  if (symbols.some((s) => s.kind === 'x') && x === null) return refuse('Announce X first.');

  // 1. Everything is checked before anything happens (CR 118.3, 601.2h).
  const parts = checkParts(state, lib, seat, cost, source, choices.chosen, x);
  if (!parts.ok) return parts;
  let sourceObj: ReturnType<typeof findObject> = undefined;
  if (cost.tap || cost.untap) {
    sourceObj = source === null ? undefined : findObject(state, source);
    if (!sourceObj || sourceObj.zone !== 'battlefield' || sourceObj.controller !== seat) return refuse('There is nothing of yours to tap for this cost.');
    if (cost.tap && sourceObj.status.tapped) return refuse(chars(state, lib, sourceObj.id).name + ' is already tapped.');
    if (cost.untap && !sourceObj.status.tapped) return refuse(chars(state, lib, sourceObj.id).name + ' is not tapped.');
    if (sickForTap(state, sourceObj, chars(state, lib, sourceObj.id))) return refuse('It came under your control this turn, so it cannot use {T} yet.');
  }
  let plan = choices.plan;
  if (plan === null) {
    plan = planPaymentWith(state, lib, seat, cost, { x, forObj }, { poolOnly: true });
    if (plan === null) return refuse('The mana in your pool cannot pay this cost.');
  }
  const checked = checkPlan(state, lib, seat, symbols, plan, x, forObj, cost.tap ? source : null);
  if (!checked.ok) return checked;
  const lifeTotal = checked.life + parts.life;
  if (lifeTotal + checked.tapLife > playerOf(state, seat).life) return refuse('You do not have enough life.');

  // 2. Doing it.
  const paid: PaidRecord = emptyPaid();
  for (const tap of plan.taps) {
    const info = checkActivation(state, lib, seat, tap.source, tap.ability);
    if (!info.ok) throw new Error('payCost: a checked tap became illegal: ' + info.reason);
    const out = activateNow(state, lib, seat, tap.source, tap.ability, optionFor(info.info, tap.produce));
    if (!out.ok) throw new Error('payCost: a checked tap was refused: ' + out.reason);
  }
  const pool = playerOf(state, seat).pool;
  const spend = [...checked.spend].sort((a, b) => b - a);
  const units = checked.spend.map((i) => pool[i] as ManaUnit);
  for (const i of spend) pool.splice(i, 1);
  paid.mana = units.map((u) => clone(u));
  paid.life = pay(state, seat, lifeTotal);
  if (cost.tap && sourceObj) { sourceObj.status.tapped = true; emit(state, 'public', { k: 'tap', obj: sourceObj.id }); paid.tapped.push(sourceObj.id); }
  if (cost.untap && sourceObj) { sourceObj.status.tapped = false; emit(state, 'public', { k: 'untap', obj: sourceObj.id }); }
  for (const c of parts.counters) {
    const have = getObject(state, source as ObjId);
    const left = (have.counters[c.kind] ?? 0) - c.n;
    if (left > 0) have.counters[c.kind] = left; else delete have.counters[c.kind];
    emit(state, 'public', { k: 'counters', on: { obj: have.id }, kind: c.kind, delta: -c.n });
  }
  const moves = [] as ReturnType<typeof makeMoveRequest>[];
  for (const { part, objs } of parts.objects) {
    if (part.k === 'tapOther') {
      for (const id of objs) { getObject(state, id).status.tapped = true; emit(state, 'public', { k: 'tap', obj: id }); paid.tapped.push(id); }
      continue;
    }
    const to: ZoneName = part.k === 'returnToHand' ? 'hand' : part.k === 'exile' ? 'exile' : 'graveyard';
    const cause = part.k === 'sacrifice' ? 'sacrifice' : part.k === 'discard' ? 'discard' : 'cost';
    for (const id of objs) moves.push(makeMoveRequest(id, to, cause));
    const into = part.k === 'sacrifice' ? paid.sacrificed : part.k === 'discard' ? paid.discarded : part.k === 'exile' ? paid.exiled : paid.returned;
    into.push(...objs);
  }
  if (moves.length > 0) moveObjects(state, lib, moves);
  return { ok: true, paid };
}

export const payCost: CostsModule['payCost'] = (state, lib, seat, cost, source, choices) =>
  payCostFor(state, lib, seat, cost, source, choices, state.casting?.obj ?? null);

/** Pays life (CR 118.3b): lowers the total and tells everyone. Returns the amount. */
function pay(state: GameState, seat: Seat, n: number): number {
  if (n <= 0) return 0;
  playerOf(state, seat).life -= n;
  emit(state, 'public', { k: 'life', seat, delta: -n, cause: 'payment' });
  return n;
}

// ---------------------------------------------------------------------------------------------
// Could it be paid
// ---------------------------------------------------------------------------------------------

/** canPay for a payment made for the stack object forObj, with X announced as x. */
export function canPayFor(state: GameState, lib: CardLibrary, seat: Seat, cost: CostIR, source: ObjId | null, forObj: ObjId | null, x: number | null): boolean {
  if (cost.tap || cost.untap) {
    const obj = source === null ? undefined : findObject(state, source);
    if (!obj || obj.zone !== 'battlefield' || obj.controller !== seat) return false;
    if (cost.tap && obj.status.tapped) return false;
    if (cost.untap && !obj.status.tapped) return false;
    if (sickForTap(state, obj, chars(state, lib, obj.id))) return false;
  }
  let life = 0;
  for (const part of cost.parts) {
    if (part.k === 'unread') return false;
    const n = quantity(part.n, x ?? 0);
    if (n === null) return false;
    if (part.k === 'life') life += n;
    else if (part.k === 'removeCounters') {
      const obj = source === null ? undefined : findObject(state, source);
      if (!obj || (obj.counters[part.kind] ?? 0) < n) return false;
    } else if (candidatesFor(state, lib, seat, part, source).length < (part.what.t === 'self' ? 1 : n)) return false;
  }
  if (life > playerOf(state, seat).life) return false;
  const extra: PlanExtra = { exclude: cost.tap && source !== null ? [source] : [], reserveLife: life };
  return planPaymentWith(state, lib, seat, cost, { x, forObj }, extra) !== null;
}

export const canPay: CostsModule['canPay'] = (state, lib, seat, cost, source) => canPayFor(state, lib, seat, cost, source, null, null);

// ---------------------------------------------------------------------------------------------
// The 'pay' task and its answers
// ---------------------------------------------------------------------------------------------

interface PayContext { obj: ObjId; seat: Seat; cost: CostIR; source: ObjId | null; x: number | null }

function contextOf(state: GameState, t: TaskOf<'pay'>): PayContext {
  const obj = getObject(state, t.obj);
  return { obj: t.obj, seat: t.seat, cost: t.cost, source: sourceOf(state, t.obj), x: obj.stack?.x ?? null };
}

/** The question: the planner's proposal, or none when there is no way (the prompt then waits for a cancel, CR 601.2h). */
function askToPay(state: GameState, lib: CardLibrary, t: TaskOf<'pay'>, ctx: PayContext, memo: Record<string, Json>): void {
  const plan = planFor(state, lib, ctx);
  const prompt = makePrompt(state, {
    seat: ctx.seat, title: 'Pay the cost', for: ctx.obj,
    body: { k: 'pay', cost: t.cost, plan }, default: { k: 'pay', plan },
  });
  ask(state, prompt, { ...t, stage: 2, memo });
}

function planFor(state: GameState, lib: CardLibrary, ctx: PayContext): PaymentPlan | null {
  const extra: PlanExtra = { exclude: ctx.cost.tap && ctx.source !== null ? [ctx.source] : [], reserveLife: lifeOfParts(ctx.cost, ctx.x) };
  return planPaymentWith(state, lib, ctx.seat, ctx.cost, { x: ctx.x, forObj: ctx.obj }, extra);
}

const SAY: Record<ObjectPart['k'], string> = {
  sacrifice: 'Choose what to sacrifice', discard: 'Choose what to discard', exile: 'Choose what to exile',
  returnToHand: 'Choose what to return to your hand', tapOther: 'Choose what to tap',
};

const isEmptyCost = (cost: CostIR): boolean => (cost.mana?.length ?? 0) === 0 && !cost.tap && !cost.untap && cost.parts.length === 0;

/** Parts that need the payer to pick objects, with the number to pick. */
function choosingParts(cost: CostIR, x: number | null): { i: number; part: ObjectPart; n: number }[] {
  const found: { i: number; part: ObjectPart; n: number }[] = [];
  cost.parts.forEach((part, i) => {
    if (part.k === 'life' || part.k === 'removeCounters' || part.k === 'unread' || part.what.t !== 'choose') return;
    found.push({ i, part, n: quantity(part.n, x) ?? 0 });
  });
  return found;
}

export const runTask: TaskRunner<'pay'> = (state, lib, t) => {
  const ctx = contextOf(state, t);
  const sd = getObject(state, t.obj).stack;
  if (!sd) throw new Error('pay: ' + t.obj + ' is not on the stack');

  if (t.stage === 0) {
    if (isEmptyCost(t.cost)) { finish(state, ctx, emptyPaid()); return; }
    const choose = choosingParts(t.cost, ctx.x);
    const doable = choose.every((c) => candidatesFor(state, lib, ctx.seat, c.part, ctx.source).length >= c.n);
    if (choose.length > 0 && doable) {
      const prompts: Prompt[] = choose.map((c) => {
        const from = candidatesFor(state, lib, ctx.seat, c.part, ctx.source);
        return makePrompt(state, {
          seat: ctx.seat, title: SAY[c.part.k], for: ctx.obj, private: c.part.k === 'discard',
          body: { k: 'chooseObjects', from, min: c.n, max: c.n, text: SAY[c.part.k] },
          default: { k: 'chooseObjects', objs: from.slice(0, c.n) },
        });
      });
      ask(state, prompts, { ...t, stage: 1, memo: { choose: choose.map((c) => c.i) } });
      return;
    }
    askToPay(state, lib, t, ctx, {});
    return;
  }

  if (t.stage === 1) {
    const { answers } = takeAnswers(state);
    const idxs = (t.memo.choose ?? []) as number[];
    const chosen: Json = idxs.map((_i, k) => {
      const a = answers[k];
      if (!a || a.k !== 'chooseObjects') throw new Error('pay: expected a chooseObjects answer');
      return a.objs;
    });
    askToPay(state, lib, t, ctx, { choose: idxs, chosen });
    return;
  }

  // Stage 2: the answer to the pay prompt.
  const answer = takeAnswer(state, 'pay');
  const idxs = (t.memo.choose ?? []) as number[];
  const stored = (t.memo.chosen ?? []) as ObjId[][];
  const chosen: ObjId[][] = t.cost.parts.map(() => []);
  idxs.forEach((i, k) => { chosen[i] = stored[k] ?? []; });
  const out = payCostFor(state, lib, ctx.seat, t.cost, ctx.source, { plan: answer.plan, x: ctx.x, chosen }, ctx.obj);
  if (!out.ok) {
    // CR 601.2h: no partial payment. Nothing was paid; ask again until it can be.
    askToPay(state, lib, t, ctx, t.memo);
    return;
  }
  finish(state, ctx, out.paid);
};

/** Records what was paid on the stack object (CR 601.2h) and the commander tax inside it. */
function finish(state: GameState, ctx: PayContext, paid: PaidRecord): void {
  const obj = getObject(state, ctx.obj);
  const sd = obj.stack;
  if (!sd) throw new Error('pay: ' + ctx.obj + ' left the stack');
  paid.tax = sd.kind === 'spell' && sd.castFrom === 'command' && obj.card !== null ? tax(state, obj.card) : 0;
  sd.paid = paid;
}

export const checkAnswer: AnswerChecker = (state, lib, prompt, answer) => {
  if (prompt.body.k !== 'pay' || answer.k !== 'pay') return null;
  const obj = prompt.for === null ? undefined : findObject(state, prompt.for);
  if (!obj?.stack) return 'That payment is not for anything on the stack.';
  const cost = prompt.body.cost;
  const ctx: PayContext = { obj: obj.id, seat: prompt.seat, cost, source: sourceOf(state, obj.id), x: obj.stack.x };
  let plan = answer.plan;
  if (plan === null) {
    // The default of a prompt that had no proposal: always allowed (it only asks again, CR 601.2h).
    if (prompt.body.plan === null) return null;
    plan = planPaymentWith(state, lib, ctx.seat, cost, { x: ctx.x, forObj: ctx.obj }, { poolOnly: true });
    if (plan === null) return 'The mana in your pool cannot pay this cost yet.';
  }
  const checked = checkPlan(state, lib, ctx.seat, cost.mana ?? [], plan, ctx.x, ctx.obj, cost.tap ? ctx.source : null);
  return checked.ok ? null : checked.reason;
};
