// Moving permanents and cards: destroy, exile, sacrifice, return to hand, put somewhere (CR 701.8,
// 701.21, 400).
import { makePrompt } from '../agenda.js';
import { allChars, chars, controllerOf } from '../characteristics.js';
import type { StepIR } from '../ir.js';
import { matchesObjectFilter } from '../layers.js';
import type { Answer, Prompt } from '../prompts.js';
import type { MoveRequest, ObjId, Seat } from '../state.js';
import { findObject, getObject, hasKeyword } from '../state.js';
import type { Out, Run, StepOf } from './context.js';
import { MANUAL, askFor, chosenOf, moveAll, objectsOf, players, quantity, whole } from './context.js';
import { turnOver } from './permanents.js';

export function destroy(run: Run, step: StepOf<'destroy'>): Out {
  const { state, lib, memo } = run;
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

export function exile(run: Run, step: StepOf<'exile'>): Out {
  const { memo } = run;
  memo.them = moveAll(run, objectsOf(run, step.what), 'exile', 'effect');
  return 'next';
}

export function sacrifice(run: Run, step: StepOf<'sacrifice'>): Out {
  const { state, lib, memo } = run;
  // CR 701.21a: only its controller can sacrifice a permanent.
  const ids = objectsOf(run, step.what).filter((id) => {
    const o = getObject(state, id);
    return o.zone === 'battlefield' && controllerOf(state, lib, o) === run.you;
  });
  memo.them = moveAll(run, ids, 'graveyard', 'sacrifice');
  return 'next';
}

// --- sacrifice by choice ---------------------------------------------------------------------

export function playerSacrifices(run: Run, step: Extract<StepIR, { op: 'playerSacrifices' }>, answers: Answer[] | null): Out {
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

export function returnToHand(run: Run, step: StepOf<'returnToHand'>): Out {
  const { state, memo } = run;
  memo.them = moveAll(run, objectsOf(run, step.what).filter((id) => getObject(state, id).zone !== 'stack' || id !== run.obj.id), 'hand', 'effect');
  return 'next';
}

export function move(run: Run, step: StepOf<'move'>): Out {
  const { memo } = run;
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
