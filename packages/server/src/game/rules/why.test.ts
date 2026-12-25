// A player asks why a card in their hand cannot be played; only they are told, and only about their own.
import { describe, expect, it } from 'vitest';
import type { SeatView } from '@proxytable/rules';
import { act, sit } from '../../testkit.js';
import { defaultMove, lastView, rulesCards, rulesDeck, rulesRegistry, type RulesMsg } from './testkit.js';

function table() {
  const room = rulesRegistry(3).reg.create('WHYW', 'rules')!;
  const seats = ['Ann', 'Bob'].map((n) => sit(room, n));
  seats.forEach((p, s) => {
    act(room, p, { t: 'rulesCards', cards: rulesCards('S' + s), reset: true } as never);
    act(room, p, rulesDeck('S' + s));
  });
  act(room, seats[0]!, { t: 'start' });
  const view = (s: number): SeatView => lastView(seats[s]!.got)!;
  // Both keep their opening hands, so that the game is being played.
  for (let i = 0; i < 20 && view(0).turn.priority === null; i++) {
    seats.forEach((p, s) => {
      const action = defaultMove(view(s));
      if (action && view(s).myPrompt) act(room, p, { t: 'rules', action, v: view(s).v } as never);
    });
  }
  const answers = (s: number) =>
    (seats[s]!.got as unknown as RulesMsg[]).flatMap((m) => (m.t === 'rulesWhy' ? [m] : []));
  const ask = (s: number, obj: unknown) => act(room, seats[s]!, { t: 'rulesWhy', obj } as never);
  // The player without priority: every card of theirs has a reason.
  const waiting = view(0).turn.priority === 0 ? 1 : 0;
  return { view, answers, ask, waiting, other: 1 - waiting };
}

describe('asking why', () => {
  it('answers the player about a card in their hand, and nobody else', () => {
    const { view, answers, ask, waiting, other } = table();
    const card = view(waiting).hand[0]!.id;
    ask(waiting, card);
    expect(answers(waiting)).toEqual([expect.objectContaining({ obj: card })]);
    expect(answers(waiting)[0]!.reasons.length).toBeGreaterThan(0);
    expect(answers(other)).toEqual([]);
  });

  it('gives no reasons about another player\'s card or nonsense', () => {
    const { view, answers, ask, waiting, other } = table();
    ask(waiting, view(other).hand[0]!.id);
    ask(waiting, 7);
    expect(answers(waiting).map((m) => m.reasons)).toEqual([[]]);
  });
});
