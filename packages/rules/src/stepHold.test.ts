// A step chosen by hand: the game stays there until the player moves on, whatever their stops say.
import { describe, expect, it } from 'vitest';
import type { Answer } from './prompts.js';
import type { Step } from './state.js';
import { defaultStops } from './state.js';
import { playTable, written, type PlayTable } from './testing/play.js';

const bear = written('Test Bear', 'Creature — Beast', '{1}{G}', '', { pt: '2/2' });
const deck = () => Array.from({ length: 10 }, () => bear);

/** Ann's turn, in the first main phase, both with the usual stops and nothing to skip. */
function game(): PlayTable {
  const t = playTable({ libraries: [deck(), deck()] });
  for (const p of t.sc.state.players) p.stops = defaultStops();
  return t;
}
const go = (t: PlayTable, step: Step): void => void t.d.act(0, { t: 'fix', op: { op: 'setStep', step, active: null } });
const at = (t: PlayTable) => ({ step: t.sc.state.turn.step, priority: t.sc.state.turn.priority, turn: t.sc.state.turn.number });

describe('a step chosen by hand', () => {
  it.each(['untap', 'upkeep', 'draw', 'main1', 'beginCombat', 'main2', 'end', 'cleanup'] as Step[])('holds at %s', (step) => {
    const t = game();
    const turn = t.sc.state.turn.number;
    go(t, step);
    expect(at(t)).toStrictEqual({ step, priority: 0, turn });
  });

  it('moves on only when the player passes, and then skips as usual', () => {
    const t = game();
    go(t, 'upkeep');
    t.d.act(0, { t: 'pass' });
    // Draw is no stop of Ann's: on to the first main phase.
    expect(at(t)).toMatchObject({ step: 'main1', priority: 0 });
  });

  it('holds even when the player had asked to pass to the end of the turn', () => {
    const t = game();
    t.sc.state.players[0]!.stops.passUntil = { k: 'endOfTurn', turn: t.sc.state.turn.number };
    go(t, 'upkeep');
    expect(at(t)).toMatchObject({ step: 'upkeep', priority: 0 });
  });

  it('holds again after something is cast in the step', () => {
    const t = playTable({ hands: [[written('Test Spark', 'Instant', '{R}', 'You gain 1 life.')], []], libraries: [deck(), deck()] });
    for (const p of t.sc.state.players) p.stops = defaultStops();
    go(t, 'upkeep');
    t.cast(0, 'Test Spark');
    expect(at(t)).toMatchObject({ step: 'upkeep', priority: 0 });
  });

  it('tells the view, so the button can say "Move to Next Step"', () => {
    const t = game();
    go(t, 'end');
    expect(t.sc.state.turn.held).toBe(0);
    t.d.act(0, { t: 'pass' });
    expect(t.sc.state.turn.held).toBeUndefined();
  });
});

describe('going back to before combat', () => {
  const filler = () => Array.from({ length: 10 }, () => written('Test Cub', 'Creature — Beast', '{G}', '', { pt: '1/1' }));
  /** Ann attacks with the bear and reaches her second main phase. */
  function afterCombat(creature = bear): PlayTable {
    const t = playTable({ battlefield: [[creature], []], libraries: [filler(), filler()] });
    for (const p of t.sc.state.players) p.stops = defaultStops();
    for (let i = 0; i < 12 && t.sc.state.turn.step !== 'main2'; i++) onward(t);
    return t;
  }
  /** Passes, or answers the open question, attacking with everything that may. */
  function onward(t: PlayTable): void {
    const p = t.sc.state.pending?.prompts[0];
    if (!p) return void t.d.pass(t.sc.state.turn.priority!);
    const answer: Answer = p.body.k === 'attackers' ? { k: 'attackers', attacks: p.body.options.map((o) => ({ id: o.id, target: o.targets[0]! })) } : p.default;
    t.d.act(p.seat, { t: 'answer', prompt: p.id, answer });
  }
  const bearTapped = (t: PlayTable) => t.sc.state.objects[t.sc.id('Test Bear')]!.status.tapped;

  it.each(['upkeep', 'main1', 'beginCombat', 'declareAttackers'] as Step[])('lets the same creature attack again from %s', (step) => {
    const t = afterCombat();
    expect(bearTapped(t)).toBe(true);
    go(t, step);
    expect(bearTapped(t)).toBe(false);
    const life = t.sc.state.players[1]!.life;
    const seen: Step[] = [];
    for (let i = 0; i < 12 && t.sc.state.turn.step !== 'main2'; i++) {
      onward(t);
      seen.push(t.sc.state.turn.step);
    }
    expect(seen).toContain('declareAttackers');
    expect(t.sc.state.players[1]!.life).toBe(life - 2);
  });

  it('leaves them tapped when going back only to after the attack', () => {
    const t = afterCombat();
    go(t, 'endCombat');
    expect(bearTapped(t)).toBe(true);
  });

  it('ends a "pass to end of turn" asked for earlier', () => {
    const t = afterCombat();
    t.sc.state.players[0]!.stops.passUntil = { k: 'endOfTurn', turn: t.sc.state.turn.number };
    go(t, 'main1');
    expect(t.sc.state.players[0]!.stops.passUntil).toBeNull();
  });
});
