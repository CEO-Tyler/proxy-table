// Keywords that work as their permanent enters the battlefield (CR 614.1c, 614.12): the time
// counters of vanishing, and riot's choice between a +1/+1 counter and haste.
//
// replace.ts asks vanishingCounters for the counters; zones.ts calls riotAfterEntering once a
// permanent has entered and runs the 'riot' task. The question is put before state-based actions
// are next checked and before any trigger is put on the stack (the agenda runs first), as the
// question about a planeswalker's loyalty is (zones.askLoyalty), so nothing sees the permanent
// between entering and the answer.
import { ask, makePrompt, takeAnswers } from './agenda.js';
import { chars } from './characteristics.js';
import { emit } from './events.js';
import type { AbilityIR } from './ir.js';
import { keywordAbility } from './ir.js';
import type { CardLibrary } from './library.js';
import { newId } from './rng.js';
import type { GameState, ObjId, Task } from './state.js';
import { findObject, stamp } from './state.js';

/** CR 702.63a: the time counters a permanent with these abilities enters with; each instance adds its own (CR 702.63c). */
export function vanishingCounters(own: readonly AbilityIR[]): number {
  let n = 0;
  for (const a of own) if (a.kind === 'keyword' && a.kw === 'vanishing' && a.n !== undefined && a.n > 0) n += a.n;
  return n;
}

/**
 * CR 702.136a: queues riot's choice for a permanent that has just entered, once for each instance
 * of riot it has (CR 702.136b). Its abilities are read as it is on the battlefield, so riot that
 * another permanent gives ("Creatures you control have riot") counts (CR 614.12).
 */
export function riotAfterEntering(state: GameState, lib: CardLibrary, id: ObjId): void {
  const obj = findObject(state, id);
  if (!obj || obj.zone !== 'battlefield') return;
  const d = chars(state, lib, id);
  if (!d.keywords.includes('riot')) return;
  const n = d.abilities.filter((a) => a.ir.kind === 'keyword' && a.ir.kw === 'riot').length;
  if (n > 0) queue(state, { k: 'custom', module: 'zones', name: 'riot', stage: 0, memo: { obj: id, left: n } });
}

/** Beneath the task that waits for the open prompts (agenda.ts): that one must stay on top. */
function queue(state: GameState, t: Task): void {
  if (state.pending) state.agenda.splice(Math.max(0, state.agenda.length - 1), 0, t);
  else state.agenda.push(t);
}

/** The 'riot' task: stage 0 asks its controller, stage 1 gives the counter or haste, then asks for the next instance. */
export function runRiot(state: GameState, lib: CardLibrary, t: Task): void {
  const id = typeof t.memo.obj === 'string' ? t.memo.obj : '';
  const left = typeof t.memo.left === 'number' ? t.memo.left : 1;
  const obj = findObject(state, id);
  const there = obj !== undefined && obj.zone === 'battlefield';
  if (t.stage >= 1) {
    const answer = state.pending ? takeAnswers(state).answers[0] : undefined;
    if (!there || !obj || !answer || answer.k !== 'yesNo') return;
    const d = chars(state, lib, id);
    if (answer.yes) {
      // CR 122.6: a counter it enters with is a counter put on it.
      obj.counters['+1/+1'] = (obj.counters['+1/+1'] ?? 0) + 1;
      emit(state, 'public', { k: 'counters', on: { obj: obj.id }, kind: '+1/+1', delta: 1, by: d.controller });
    } else {
      // "It gains haste": for as long as it stays on the battlefield (the effect names this object only, CR 400.7).
      state.effects.push({
        id: newId(state, 'e', (x) => state.effects.some((e) => e.id === x)),
        layer: '6', timestamp: stamp(state), source: obj.id, controller: d.controller,
        affected: { locked: [obj.id] }, modify: { k: 'addAbilities', abilities: [keywordAbility('haste')] },
        cda: false, duration: 'permanent', createdTurn: state.turn.number, origin: 'resolved',
      });
      emit(state, 'public', { k: 'note', text: d.name + ' has haste (riot).' });
    }
    if (left > 1) queue(state, { k: 'custom', module: 'zones', name: 'riot', stage: 0, memo: { obj: id, left: left - 1 } });
    return;
  }
  if (!there || !obj) return;
  const d = chars(state, lib, id);
  ask(state, makePrompt(state, {
    seat: d.controller, for: obj.id, title: 'choosing a +1/+1 counter or haste for riot',
    body: { k: 'yesNo', text: 'Riot: does ' + d.name + ' enter with a +1/+1 counter? Yes: it gets the counter. No: it gains haste instead.' },
    default: { k: 'yesNo', yes: true },
  }), { ...t, stage: 1 });
}
