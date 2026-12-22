// Counterspells and payments inside an effect (CR 701.6, 118.12).
import { makePrompt } from '../agenda.js';
import { chars } from '../characteristics.js';
import { clone } from '../clone.js';
import * as costs from '../costs.js';
import type { CostIR, StepIR } from '../ir.js';
import type { CardLibrary } from '../library.js';
import { planPayment } from '../payment.js';
import { ruledUncounterable } from '../playerRules.js';
import type { Answer } from '../prompts.js';
import { removeFromStack } from '../stack.js';
import type { GameState, ObjId, Seat } from '../state.js';
import { findObject, getObject, isPlaying } from '../state.js';
import type { Out, Run } from './context.js';
import { askFor, objectsOf, players } from './context.js';
import { began, noteCountered } from './results.js';

// --- counterspells and payments --------------------------------------------------------------

/** CR 101.2: whether the spell says it can't be countered (a rule on the spell itself). */
export function cantBeCountered(state: GameState, lib: CardLibrary, id: ObjId): boolean {
  return chars(state, lib, id).abilities.some((a) => a.ir.kind === 'static' && a.ir.mods.some((m) => 'rule' in m && m.rule.k === 'cantBeCountered'))
    || ruledUncounterable(state, lib, id);   // "spells can't be countered" of another object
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

export function counter(run: Run, step: Extract<StepIR, { op: 'counter' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const ids = objectsOf(run, step.what).filter((id) => findObject(state, id)?.zone === 'stack' && id !== run.obj.id);
  const id = ids[0];
  if (!answers) memo.paid = null;
  if (!answers) began(run, 'countered');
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
    if (a && a.k === 'yesNo' && a.yes && payNow(run, payer, step.unless, target.id)) {
      memo.paid = true;
      return 'next';
    }
    // "If they don't, ..." (ConditionIR unpaid) asks about this.
    memo.paid = false;
  }
  // CR 701.6a; CR 101.2 for a spell that can't be countered.
  if (target.stack?.kind === 'spell' && cantBeCountered(state, lib, id)) return 'next';
  const lki = clone(chars(state, lib, id));
  removeFromStack(state, lib, id, 'countered', 'graveyard');
  // Only a spell or ability that really left the stack was countered (CR 701.6a, 608.2c).
  if (!findObject(state, id)) noteCountered(run, id, lki, target.card);
  memo.them = [];
  return 'next';
}

export function pay(run: Run, step: Extract<StepIR, { op: 'pay' }>, answers: Answer[] | null): Out {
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
