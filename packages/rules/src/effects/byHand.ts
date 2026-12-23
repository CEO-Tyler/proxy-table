// The part of an effect that stays by hand (docs/RULES-ENGINE.md section 2.6).
import { makePrompt } from '../agenda.js';
import type { Answer } from '../prompts.js';
import type { Out, Run, StepOf } from './context.js';
import { askFor } from './context.js';

export function byHand(run: Run, step: StepOf<'manual'>, answers: Answer[] | null): Out {
  const { state, memo } = run;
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
