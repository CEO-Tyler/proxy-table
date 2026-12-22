// Drawing, discarding, milling, looking at and searching a library (CR 121, 701.9, 701.13, 701.16,
// 701.22-701.25).
import { makePrompt } from '../agenda.js';
import { allChars } from '../characteristics.js';
import type { StepIR } from '../ir.js';
import { matchBody } from '../layers.js';
import type { Answer, Prompt } from '../prompts.js';
import type { MoveRequest, ObjId, Seat } from '../state.js';
import { emit } from '../events.js';
import { nextInt } from '../rng.js';
import { drawCards, searchForbidden } from '../playerRules.js';
import { findObject, zoneList } from '../state.js';
import * as zones from '../zones.js';
import type { Out, Run, StepOf } from './context.js';
import { MANUAL, addRule, askFor, chosenOf, moveAll, players, quantity, showTo, topOf, whole } from './context.js';
import { moveNoted } from './results.js';

export function draw(run: Run, step: StepOf<'draw'>): Out {
  const { state, lib } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Draw the cards (the engine could not work out how many).');
  for (const seat of players(run, step.who, step.whoRef)) drawCards(state, lib, seat, n);   // as far as the rules in force allow (CR 121.3)
  return 'next';
}

export function mill(run: Run, step: StepOf<'mill'>): Out {
  const { state, memo } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Mill the cards (the engine could not work out how many).');
  // CR 701.13a.
  // One instruction, whoever mills (CR 608.2c): "the cards milled this way" are all of them.
  memo.them = moveNoted(run, 'milled', players(run, step.who, step.whoRef).flatMap((seat) => topOf(state, seat, n)), 'graveyard', 'mill');
  return 'next';
}

export function shuffle(run: Run, step: StepOf<'shuffle'>): Out {
  const { state, lib } = run;
  for (const seat of players(run, step.who)) zones.shuffleLibrary(state, lib, seat);
  return 'next';
}

export function impulse(run: Run, step: StepOf<'impulse'>): Out {
  const { state, memo } = run;
  const n = whole(quantity(run, step.n));
  const seat = players(run, step.who)[0];
  if (n === null || seat === undefined) return MANUAL('Exile the cards from the top of the library; they may be played for the time the card says.');
  const moved = moveAll(run, topOf(state, seat, n), 'exile', 'effect');
  addRule(state, 'mayPlay', moved, seat, step.dur);
  memo.them = moved;
  return 'next';
}

// --- discard, scry, surveil ------------------------------------------------------------------

export type CountStep = Extract<StepIR, { op: 'draw' | 'discard' | 'mill' | 'scry' | 'surveil' }>;

export function discard(run: Run, step: CountStep, answers: Answer[] | null): Out {
  const { state, memo } = run;
  const n = whole(quantity(run, step.n));
  if (n === null) return MANUAL('Discard the cards (the engine could not work out how many).');
  const seats = players(run, step.who, step.whoRef);
  // "Discard a black card": only the cards of the hand that fit.
  const only = step.op === 'discard' ? step.filter : undefined;
  const handOf = (seat: Seat): ObjId[] => (only === undefined ? [...zoneList(state, 'hand', seat)]
    : allChars(state, run.lib, 'hand').filter((d) => d.owner === seat && matchBody(state, { ...only, controller: 'any' }, d, seat, run.self)).map((d) => d.id));
  if (step.op === 'discard' && step.random) {
    // CR 701.9b: at random. The generator picks among the cards that could be discarded; the
    // cards are seen only as they reach the graveyard, like any discard.
    const all: ObjId[] = [];
    for (const seat of seats) {
      const hand = handOf(seat);
      const take = Math.min(n, hand.length);
      if (take === 0) continue;
      emit(state, 'public', { k: 'random', seat, what: 'discard', obj: run.obj.id, n: take });
      for (let k = 0; k < take; k++) all.push(...hand.splice(nextInt(state, hand.length), 1));
    }
    memo.them = moveNoted(run, 'discarded', all, 'graveyard', 'discard');
    return 'next';
  }
  if (!answers) {
    // CR 701.9a, 101.4a: each player chooses in secret, all at once.
    const prompts: Prompt[] = [];
    const asked: Seat[] = [];
    for (const seat of seats) {
      const hand = handOf(seat);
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
    const hand = handOf(seat);
    const k = asked.indexOf(seat);
    let chosen = k >= 0 ? chosenOf(answers, k).filter((id) => hand.includes(id)) : [];
    chosen = [...new Set(chosen)];
    // A hand no larger than the number, or an answer the board outgrew: from the top of the list.
    if (chosen.length < Math.min(n, hand.length)) chosen = [...chosen, ...hand.filter((id) => !chosen.includes(id))].slice(0, Math.min(n, hand.length));
    all.push(...chosen.slice(0, n));
  }
  memo.them = moveNoted(run, 'discarded', all, 'graveyard', 'discard');
  return 'next';
}

export function scry(run: Run, step: CountStep, answers: Answer[] | null): Out {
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

// --- search, dig -----------------------------------------------------------------------------

export function search(run: Run, step: Extract<StepIR, { op: 'search' }>, answers: Answer[] | null): Out {
  const { state, lib, memo } = run;
  const seat = players(run, step.who)[0];
  const n = whole(quantity(run, step.n));
  if (seat === undefined) return 'next';
  if (n === null) return MANUAL('Search the library (the engine could not work out for how many cards).');
  // CR 701.23, 101.2: a player who can't search libraries finds nothing; the shuffle still happens.
  if (searchForbidden(state, lib, seat)) {
    emit(state, 'public', { k: 'note', text: 'Seat ' + (seat + 1) + " can't search libraries: a rule in force stops it." });
    zones.shuffleLibrary(state, lib, seat);
    dropShuffle(run);
    memo.them = [];
    return 'next';
  }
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
export function dropShuffle(run: Run): void {
  const next = run.memo.q[1];
  if (next && next.op === 'shuffle') run.memo.q.splice(1, 1);
}

export function dig(run: Run, step: Extract<StepIR, { op: 'dig' }>, answers: Answer[] | null): Out {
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
