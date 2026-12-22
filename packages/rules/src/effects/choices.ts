// Choices made as the effect resolves: modes, "you may", choosing a player, a player choosing
// (CR 608.2d, 700.2).
import { makePrompt } from '../agenda.js';
import { effectSteps, modalMax, modeTexts } from '../casting.js';
import { randomModes } from '../random.js';
import { allChars } from '../characteristics.js';
import { emit } from '../events.js';
import type { StepIR } from '../ir.js';
import { matchBody, matchesObjectFilter } from '../layers.js';
import type { Answer } from '../prompts.js';
import type { Seat } from '../state.js';
import { apnapOrder, opponentsOf } from '../state.js';
import type { Out, QStep, Run, StepOf } from './context.js';
import { MANUAL, askFor, chosenOf, describe, filterEnv, players, quantity, whole } from './context.js';

export function modal(run: Run, step: StepOf<'modal'>, answers: Answer[] | null): Out {
  const { state, lib } = run;
  // CR 700.2: modes are chosen as the spell is cast; a triggered ability's are asked here.
  let modes = run.st.modes;
  if (answers) {
    const a = answers[0];
    if (a?.k === 'modes') run.st.modes = modes = [...new Set(a.modes)].sort((x, y) => x - y);
  } else if (modes.length === 0 && step.modes.length > 0 && step.random) {
    // "Choose one at random" that nobody drew for yet (data given by hand): drawn now (random.ts).
    run.st.modes = modes = randomModes(state, lib, run.obj, effectSteps(state, lib, run.obj), step);
  } else if (modes.length === 0 && step.modes.length > 0) {
    const min = Math.min(step.min, step.modes.length);
    const max = modalMax(state, lib, run.obj, step);
    if (max > 0) {
      return askFor(run, makePrompt(state, {
        seat: run.you, for: run.obj.id, title: 'choosing modes',
        body: { k: 'modes', min, max, texts: modeTexts(state, lib, run.obj, step) },
        default: { k: 'modes', modes: step.modes.slice(0, min).map((_, i) => i) },
      }));
    }
  }
  return modes.flatMap((i) => step.modes[i]?.steps ?? []);
}

export function may(run: Run, step: StepOf<'may'>, answers: Answer[] | null): Out {
  const { state } = run;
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

/**
 * "Choose an opponent", "choose a player" (CR 608.2d): the controller chooses among the players
 * still in the game (CR 800.4a), and the choice becomes "that player" for the rest of the effect
 * and for anything it sets up (the 'player' binding travels with reflexive and delayed triggers).
 * With one player to choose there is nothing to ask; with none, nobody is chosen (CR 609.3).
 */
export function choosePlayer(run: Run, step: Extract<StepIR, { op: 'choosePlayer' }>, answers: Answer[] | null): Out {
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
export function playerChooses(run: Run, step: Extract<StepIR, { op: 'chooses' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const seat = players(run, step.who, step.whoRef)[0];
  if (n === null) return MANUAL('That player chooses (the engine could not work out how many).');
  if (seat === undefined) {
    memo.them = [];
    return 'next';
  }
  // Among their own permanents, or (filter.zone 'hand') the cards in their hand, which nobody else sees.
  const hand = step.filter.zone === 'hand';
  const from = allChars(state, lib, hand ? 'hand' : 'battlefield')
    .filter((d) => (hand ? d.owner === seat && matchBody(state, { ...step.filter, controller: 'any' }, d, seat, run.self) : d.controller === seat && matchesObjectFilter(state, { ...step.filter, controller: 'any' }, d, seat, run.self, filterEnv(run)))).map((d) => d.id);
  if (!answers && from.length > n && n > 0) {
    return askFor(run, makePrompt(state, {
      seat, for: run.obj.id, title: 'choosing for an effect', ...(hand ? { private: true } : {}),
      body: { k: 'chooseObjects', from, min: n, max: n, text: 'Choose ' + (n === 1 ? 'one of these' : n + ' of these') + '.' },
      default: { k: 'chooseObjects', objs: from.slice(0, n) },
    }));
  }
  let chosen = [...new Set(chosenOf(answers, 0))].filter((id) => from.includes(id));
  if (chosen.length < Math.min(n, from.length)) chosen = [...chosen, ...from.filter((id) => !chosen.includes(id))];
  memo.them = chosen.slice(0, n);
  return 'next';
}
