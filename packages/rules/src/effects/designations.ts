// Designations a resolving effect gives a permanent (CR 702.112b): "it becomes renowned".
import { emit } from '../events.js';
import { getObject } from '../state.js';
import type { Out, Run, StepOf } from './context.js';
import { objectsOf, sourceDerived } from './context.js';

/**
 * The permanent has the designation until it leaves the battlefield: it is kept on the object,
 * which is a new one after any zone change (CR 400.7), and is no part of its copiable values.
 */
export function designate(run: Run, step: StepOf<'designate'>): Out {
  const { state, memo } = run;
  const ids = objectsOf(run, step.what).filter((id) => getObject(state, id).zone === 'battlefield');
  for (const id of ids) {
    const o = getObject(state, id);
    if ((o.designations ?? []).includes(step.as)) continue;
    o.designations = [...(o.designations ?? []), step.as];
    emit(state, 'public', { k: 'note', text: (ids.length === 1 && id === run.self ? sourceDerived(run)?.name ?? 'It' : 'A permanent') + ' is now ' + step.as + '.' });
  }
  if (ids.length > 0) memo.them = ids;
  return 'next';
}
