// The last word on extra turns and phases (grammar/turns.ts): where the sentence that gives one
// follows a payment or a "may" that already has its "If you do, ..." and stands alone after it,
// the card does not say whether the extra turn or phase is part of what was paid for ("you may pay
// {2}. If you do, untap ~. After this phase, there is an additional combat phase."). Read by the
// letter it would be free; read by what was surely meant it would be a guess. That one sentence
// goes back to the players. compile.ts calls settleTurns as an ability is finished.
import type { StepIR } from '../ir.js';

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStep = (v: unknown): v is StepIR => isRec(v) && typeof v.op === 'string';

/** A choice whose "if you do" has been read and that has no other branch. */
function boughtSomething(s: StepIR): boolean {
  if (s.op === 'pay') return s.then !== undefined && s.otherwise === undefined;
  if (s.op === 'may') return (s.ifYouDo !== undefined || s.whenYouDo !== undefined) && s.ifYouDont === undefined;
  return false;
}

export function settleTurns<T>(v: T, say: (s: StepIR) => string): T {
  if (Array.isArray(v)) {
    const list = v.map((x) => settleTurns(x as unknown, say));
    if (!list.every(isStep)) return list as T;
    const steps = list as StepIR[];
    return steps.map((s, i) => {
      const before = steps[i - 1];
      if ((s.op !== 'extraPhase' && s.op !== 'extraTurn') || before === undefined || !boughtSomething(before)) return s;
      return { op: 'manual', text: say(s) } as StepIR;
    }) as T;
  }
  if (!isRec(v)) return v;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, settleTurns(x, say)])) as T;
}
