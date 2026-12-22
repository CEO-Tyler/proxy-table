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
import type { ObjId, Seat } from '../state.js';
import { apnapOrder, getObject, opponentsOf } from '../state.js';
import type { Out, QStep, Run, StepOf } from './context.js';
import { MANUAL, askFor, chosenOf, describe, filterEnv, players, quantity, spokenOf, whole } from './context.js';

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
 * asked for: all of them, with nothing to ask (CR 609.3). With any, the choice is among the
 * objects of every player the filter allows ("tap up to two creatures", "exile up to two cards
 * from a graveyard"); with upTo the player may choose fewer, also none. Nothing is targeted
 * (CR 115.1): hexproof and the like do not stop the choice.
 */
export function playerChooses(run: Run, step: Extract<StepIR, { op: 'chooses' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const seat = players(run, step.who, step.whoRef)[0];
  // An X nothing paid for and nothing defined (the text defines it somewhere the reader did not follow): by hand, not zero.
  const noX = step.any === true && typeof step.n === 'object' && 'x' in step.n && (run.st.x === undefined || run.st.x === null);
  if (n === null || noX) {
    // Nothing is chosen, so "it" and "them" in what follows speak of nothing (never of whatever "it" was before).
    memo.them = [];
    return MANUAL('That player chooses, and does to what they chose what the effect says (the engine could not work out how many).');
  }
  if (seat === undefined) {
    memo.them = [];
    return 'next';
  }
  // Among their own permanents, or (filter.zone 'hand') the cards in their hand, which nobody else sees.
  const hand = step.filter.zone === 'hand';
  const zone = step.filter.zone ?? 'battlefield';
  const scr: { yard?: Seat } = typeof memo.scr === 'object' && memo.scr !== null && !Array.isArray(memo.scr) ? (memo.scr as { yard?: Seat }) : {};
  const wide = (): ObjId[] => {
    // Whose they are is what the filter says, as the controller of the ability reads it.
    const seen = spokenOf(run, step.filter);
    if (seen === null) return [];
    return allChars(state, lib, zone).filter((d) => (seen.seat === undefined || d.controller === seen.seat) && matchesObjectFilter(state, seen.filter, d, run.you, run.self, filterEnv(run))).map((d) => d.id);
  };
  let from = step.any && !hand ? wide()
    : allChars(state, lib, hand ? 'hand' : 'battlefield')
      .filter((d) => (hand ? d.owner === seat && matchBody(state, { ...step.filter, controller: 'any' }, d, seat, run.self) : d.controller === seat && matchesObjectFilter(state, { ...step.filter, controller: 'any' }, d, seat, run.self, filterEnv(run)))).map((d) => d.id);
  if (step.any && zone === 'graveyard' && step.filter.controller === undefined) {
    // "from a graveyard": the cards of one graveyard (CR 404.2), named first when several hold cards that fit.
    const yards = [...new Set(from.map((id) => getObject(state, id).owner))];
    const named = answers?.[0];
    if (named && named.k === 'choosePlayer' && scr.yard === undefined) {
      scr.yard = yards.includes(named.seat) ? named.seat : yards[0];
      memo.scr = scr;
      answers = null;
    } else if (scr.yard === undefined && yards.length > 1 && n > 0) {
      return askFor(run, makePrompt(state, {
        seat, for: run.obj.id, title: 'choosing a graveyard',
        body: { k: 'choosePlayer', options: yards, text: 'Choose whose graveyard the cards come from.' }, default: { k: 'choosePlayer', seat: yards[0] as Seat },
      }));
    }
    const yard = scr.yard ?? yards[0];
    from = from.filter((id) => getObject(state, id).owner === yard);
  }
  const max = Math.min(n, from.length);
  const min = step.upTo ? 0 : max;
  if (!answers && max > 0 && (from.length > max || min < max)) {
    return askFor(run, makePrompt(state, {
      seat, for: run.obj.id, title: 'choosing for an effect', ...(hand ? { private: true } : {}),
      body: { k: 'chooseObjects', from, min, max, text: 'Choose ' + (min < max ? 'up to ' + max + ' of these' : max === 1 ? 'one of these' : max + ' of these') + '.' },
      default: { k: 'chooseObjects', objs: from.slice(0, min) },
    }));
  }
  let chosen = [...new Set(chosenOf(answers, 0))].filter((id) => from.includes(id));
  if (chosen.length < min) chosen = [...chosen, ...from.filter((id) => !chosen.includes(id))];
  memo.them = chosen.slice(0, answers || !step.upTo ? max : 0);
  return 'next';
}
