// The computer player: whole games between copies of it end by the rules, the same dice give the same
// game, refusals never trap it, it takes a win and avoids an obvious blunder, and its remarks hold
// nothing the table cannot see. Invented cards only.
import { describe, expect, it } from 'vitest';
import type { SeatView } from '../contracts.js';
import { apply, defaultAnswer, waitingOn } from '../engine.js';
import { basic, commander, creature, expectInvariants, scenario, type CardSpec, type Scenario } from '../testing/scenario.js';
import type { Table } from '../testing/harness.js';
import { newTable } from '../testing/table.js';
import { viewFor } from '../view.js';
import { BOT_LEVELS, byHandRemark, decide, LINES, newMemory, newTalk, refused, remark, type BotLevel } from './index.js';

/** A small seeded [0, 1) source. */
function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
}

const deck = (tag: string): CardSpec[] => [
  commander(tag + ' Elder', '{1}{G}', 3, 3),
  ...Array.from({ length: 17 }, (_, i) => basic('Forest', tag + ' Wood ' + i)),
  ...Array.from({ length: 22 }, (_, i) => creature(tag + ' Beast ' + i, ['{G}', '{1}{G}', '{2}{G}', '{3}{G}'][i % 4]!, 1 + (i % 4), 1 + (i % 4), i % 5 === 0 ? { keywords: ['trample'] } : {})),
];

/** Plays every seat with decide() until the game ends; the moves made, as text. */
function play(sc: Table, levels: BotLevel[], seed: number): { moves: string[]; refusals: number; winners: number[]; before: SeatView | null } {
  let state = sc.state;
  const memory = levels.map(newMemory);
  const roll = dice(seed);
  const moves: string[] = [];
  let refusals = 0;
  let before: SeatView | null = null;
  while (state.stage !== 'over') {
    if (moves.length > 4000) throw new Error('no end in 4000 moves');
    const seat = waitingOn(state)[0]!.seat;
    const view = viewFor(state, sc.lib, seat);
    const own = (name: string) => (name.includes('Wood') ? { manaCost: '', typeLine: 'Basic Land \u2014 Forest', text: '' } : { manaCost: '{2}{G}', typeLine: 'Creature \u2014 Beast', text: '' });
    const action = decide(view, memory[seat]!, { level: levels[seat]!, own, dice: roll }) ?? defaultAnswer(state, sc.lib, seat)!;
    const r = apply(state, sc.lib, seat, action, state.v);
    moves.push(seat + ' ' + JSON.stringify(action));
    if (!r.ok) {
      refusals += 1;
      refused(memory[seat]!);
      continue;
    }
    before = view;
    state = r.state;
  }
  expectInvariants(state, sc.lib);
  return { moves, refusals, winners: state.result!.winners, before };
}

const table = (n: number, seed: number): Table => newTable(['Ash', 'Birch', 'Cedar', 'Dogwood'].slice(0, n).map(deck), seed);

describe('whole games', () => {
  const game = (n: number, seed: number) => play(table(n, seed), Array.from({ length: n }, (_, i) => BOT_LEVELS[i % 2]!), seed);
  /** The first game's moves, kept for the test that plays it again. */
  let first: string[] | undefined;

  it.each([[2, 1], [2, 2], [3, 3], [4, 4]])('%i copies of it finish a game (seed %i) without a fix or a trap', (n, seed) => {
    const { moves, refusals, winners } = game(n, seed);
    if (n === 2 && seed === 1) first = moves;
    expect(winners).toHaveLength(1);
    expect(refusals).toBeLessThan(5);
    expect(moves.filter((m) => m.includes('"t":"fix"') || m.includes('"t":"concede"'))).toEqual([]);
  });

  it('is the same game with the same dice', () => {
    // Against the first game above when it ran, so that only one more game is played here.
    expect(game(2, 1).moves).toEqual(first ?? game(2, 1).moves);
  });
});

describe('a decision', () => {
  const ask = (sc: Scenario, seat: number, level: BotLevel = 'steady') => decide(viewFor(sc.state, sc.lib, seat), Object.assign(newMemory(), { stopsSet: true }), { level, own: () => undefined, dice: () => 0.99 });

  it('leaves the view as it was and does not act out of turn', () => {
    const sc = scenario({ players: 2, battlefield: [[creature('Oak Bear', '{1}{G}', 2, 2)], []] });
    const view = viewFor(sc.state, sc.lib, 0);
    const copy = JSON.parse(JSON.stringify(view)) as typeof view;
    decide(view, newMemory(), { level: 'steady', own: () => undefined, dice: () => 0 });
    expect(view).toEqual(copy);
    expect(ask(sc, 1)).toBeNull();
    expect(decide(viewFor(sc.state, sc.lib, null), newMemory(), { level: 'steady', own: () => undefined, dice: () => 0 })).toBeNull();
  });

  /** Seat 0's attack from this board, as the names it attacks with. */
  function attack(mine: CardSpec[], theirs: CardSpec[], life: number[]): string[] {
    const sc = scenario({ players: 2, battlefield: [mine, theirs], life, libraries: [[basic('Forest')], [basic('Forest', 'Far Wood')]] });
    let state = sc.state;
    for (let i = 0; i < 60; i++) {
      const seat = waitingOn(state)[0]!.seat;
      const view = viewFor(state, sc.lib, seat);
      const action = decide(view, Object.assign(newMemory(), { stopsSet: true }), { level: 'steady', own: () => undefined, dice: () => 0.99 })!;
      if (action.t === 'answer' && action.answer.k === 'attackers') return action.answer.attacks.map((a) => view.battlefield.find((o) => o.id === a.id)!.def!.name);
      const r = apply(state, sc.lib, seat, action, state.v);
      if (!r.ok) throw new Error(r.reason);
      state = r.state;
      if (state.turn.active !== 0) return [];
    }
    return [];
  }

  it('attacks for the win', () => {
    expect(attack([creature('Oak Bear', '{1}{G}', 2, 2), creature('Elm Bear', '{1}{G}', 2, 2)], [], [20, 4]).sort()).toEqual(['Elm Bear', 'Oak Bear']);
  });

  it('does not throw a small creature at a big one', () => {
    expect(attack([creature('Oak Cub', '{G}', 1, 1)], [creature('Stone Giant', '{4}{G}', 6, 6)], [20, 20])).toEqual([]);
  });
});

describe('its remarks', () => {
  const o = { names: ['Ann', 'the bot'], dice: () => 0 };

  it('greets once, by the name on the seat, and has a last word', () => {
    const talk = newTalk();
    const sc = table(2, 2);
    const view = viewFor(sc.state, sc.lib, 1);
    expect(remark(null, view, talk, o)).toContain('Ann');
    expect(remark(view, view, talk, o)).toBeNull();
    const over: SeatView = { ...view, stage: 'over', result: { winners: [0], draw: false } };
    expect(remark(view, over, talk, o)).toContain('Ann');
    expect(remark(over, over, talk, o)).toBeNull();
  });

  it('names a card with $& in a player\'s name without trouble', () => {
    const sc = table(2, 2);
    expect(remark(null, viewFor(sc.state, sc.lib, 1), newTalk(), { names: ['$&', 'x'], dice: () => 0 })).toContain('$&');
  });

  it('mentions a card done without once, and at most three of them', () => {
    const talk = newTalk();
    expect(byHandRemark('Oak Bear', talk, o)).toContain('Oak Bear');
    expect(byHandRemark('Oak Bear', talk, o)).toBeNull();
    expect(['A', 'B', 'C'].map((c) => byHandRemark(c, talk, o)).filter(Boolean)).toHaveLength(2);
  });

  it('never depends on its own hand', () => {
    const sc = table(2, 3);
    const view = viewFor(sc.state, sc.lib, 1);
    const later = { ...view, stage: 'playing' as const };
    const bare = { ...later, hand: [], myPrompt: null, myActions: [] };
    const talk = () => Object.assign(newTalk(), { said: ['hello'] });
    expect(remark(later, later, talk(), o)).toEqual(remark(bare, bare, talk(), o));
    for (const line of Object.values(LINES).flat()) expect(line.length).toBeLessThan(160);
  });
});
