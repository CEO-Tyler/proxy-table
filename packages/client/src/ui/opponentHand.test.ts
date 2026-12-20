// The opponents' hands on the real table, drawn from the real game state on the fake DOM.
import type { PlayerView } from '@proxytable/shared';
import { describe, expect, it, vi } from 'vitest';
import { byClass, mountTable, useFakeDom } from '../testing/tableKit.js';
import { holdHandAnimation } from './opponentHand.js';
import { opponentsOf } from './viewModel.js';

useFakeDom(true);

function table() {
  const t = mountTable({ draw: false });
  const start = t.game.viewFor(0);
  /** The same state, with the first opponent holding this many cards. */
  const holding = (count: number): PlayerView => {
    const first = opponentsOf(start)[0]!.seat;
    return { ...start, players: start.players.map((p) => (p.seat === first ? { ...p, handCount: count } : p)) };
  };
  const strips = () => t.root.elements().filter((el) => el.className === 'opp-hand');
  const slots = () => strips()[0]!.elements().filter((el) => el.classList.contains('opp-hand-slot'));
  const withClass = (cls: string) => slots().filter((s) => s.classList.contains(cls));
  return { ...t, start, holding, strips, slots, withClass, count: () => byClass(strips()[0]!, 'opp-hand-count').textContent };
}

describe('opponent hands', () => {
  it('shows one back per card for every opponent, with the name and count', () => {
    const t = table();
    t.draw(t.start);
    const opps = opponentsOf(t.start).slice(0, 3);
    expect(t.strips()).toHaveLength(opps.length);
    t.strips().forEach((strip, i) => {
      expect(strip.elements().filter((el) => el.className === 'card-back')).toHaveLength(opps[i]!.handCount);
      expect(strip.textContent).toContain(opps[i]!.name);
    });
  });

  it('leaks nothing about the cards: the strip is made of the name, the count and plain backs', () => {
    const t = table();
    t.draw(t.holding(9));
    const strip = t.strips()[0]!;
    expect(strip.textContent).toBe(`${opponentsOf(t.start)[0]!.name}9${'PT'.repeat(9)}`);
    for (const el of [strip, ...strip.elements()]) {
      expect(el.dataset).toEqual({});
      expect([...el.attributes]).toEqual([]);
      expect([el.id, el.alt, el.src]).toEqual(['', '', '']);
      expect(el.title).toBe(el.className === 'opp-hand-count' ? 'Cards in hand' : '');
      expect(el.tagName).not.toBe('img');
    }
  });

  it('does not animate the first draw, then animates cards coming and going', () => {
    const t = table();
    t.draw(t.holding(3));
    expect(t.withClass('entering')).toHaveLength(0);
    t.draw(t.holding(5));
    expect(t.withClass('entering')).toHaveLength(2);
    t.draw(t.holding(4));
    expect(t.count()).toBe('4');
    expect(t.withClass('leaving')).toHaveLength(1);
    vi.runAllTimers();
    expect(t.slots()).toHaveLength(4);
  });

  it('does not animate the catching up after a lost connection', () => {
    const t = table();
    const before = t.holding(3);
    t.draw(before);
    holdHandAnimation();
    t.draw(before); // the banner redraws the old state
    t.draw(t.holding(6));
    expect(t.slots()).toHaveLength(6);
    expect(t.withClass('entering')).toHaveLength(0);
    t.draw(t.holding(7));
    expect(t.withClass('entering')).toHaveLength(1);
  });
});
