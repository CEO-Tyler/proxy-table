// Skipping a trigger: it can be taken off the stack whatever it is asking at that moment, and the
// game carries on.
import { describe, expect, it } from 'vitest';
import { playTable, written, type PlayTable } from './testing/play.js';
import { basic } from './testing/scenario.js';
import { stackTop } from './state.js';

const deck = () => Array.from({ length: 6 }, (_x, i) => basic('Forest', 'Spare Forest ' + i));
const bear = () => written('Test Bear', 'Creature — Bear', '{1}{G}', '', { pt: '2/2' });

/** Casts the creature and passes until its enters trigger is on the stack or asking. */
function triggered(text: string): PlayTable {
  const herald = written('Test Herald', 'Creature — Beast', '{1}{G}', text, { pt: '1/1' });
  const t = playTable({ hands: [[herald], []], battlefield: [[], [bear(), written('Test Ox', 'Creature — Ox', '{2}{G}', '', { pt: '3/3' })]], libraries: [deck(), deck()] });
  t.d.act(0, { t: 'cast', obj: t.sc.id('Test Herald'), face: 'front' });
  const pay = t.sc.state.pending!.prompts[0]!;
  t.d.act(0, { t: 'answer', prompt: pay.id, answer: pay.default });
  t.d.pass(0);
  t.d.pass(1);
  return t;
}

const skip = (t: PlayTable): void => {
  const item = stackTop(t.sc.state)!;
  expect(item.stack!.kind).toBe('triggered');
  t.d.act(0, { t: 'fix', op: { op: 'removeStackItem', obj: item.id, to: 'graveyard' } });
  expect(t.sc.state.zones.stack).toStrictEqual([]);
  expect(t.sc.state.pending).toBeNull();
  expect(t.sc.find('Test Herald').zone).toBe('battlefield');
  t.d.pass(t.sc.state.turn.priority!);
};

describe('skipping a trigger', () => {
  it('works while it is choosing its target', () => {
    const t = triggered('When Test Herald enters, destroy target creature an opponent controls.');
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('targets');
    skip(t);
    expect(t.sc.find('Test Bear').zone).toBe('battlefield');
  });

  it('works while it waits on the stack to resolve', () => {
    const t = triggered('When Test Herald enters, you gain 3 life.');
    skip(t);
    expect(t.life(0)).toBe(40);
  });

  it('works while its controller is resolving it by hand', () => {
    const t = triggered('When Test Herald enters, fnord the gizmo.');
    t.d.pass(t.sc.state.turn.priority!);
    t.d.pass(t.sc.state.turn.priority!);
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('resolveByHand');
    skip(t);
  });
});
