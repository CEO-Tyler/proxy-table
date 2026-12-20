// The opponents' hands on the real table, drawn from the real game state on the fake DOM.
import type { PlayerView } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoIndex } from '../demo/demoCards.js';
import { createDemoGame, DEMO_SEAT } from '../demo/demoGame.js';
import { asElement, FakeElement, fakeGlobals } from '../testing/fakeDom.js';
import { holdHandAnimation } from './opponentHand.js';
import { Overrides } from './overrides.js';
import { disposeTable, renderTable } from './table.js';
import { opponentsOf } from './viewModel.js';

beforeEach(() => {
  vi.useFakeTimers();
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const index = demoIndex();

function table() {
  const root = new FakeElement('div');
  const start = createDemoGame().viewFor(DEMO_SEAT);
  const draw = (view: PlayerView): void =>
    renderTable(view, { index, overrides: new Overrides(null), root: asElement(root), images: async () => null, send: () => {} });
  /** The same state, with the first opponent holding this many cards. */
  const holding = (count: number): PlayerView => {
    const first = opponentsOf(start)[0]!.seat;
    return { ...start, players: start.players.map((p) => (p.seat === first ? { ...p, handCount: count } : p)) };
  };
  const strips = () => root.elements().filter((el) => el.className === 'opp-hand');
  const slots = () => strips()[0]!.elements().filter((el) => el.classList.contains('opp-hand-slot'));
  const count = () => strips()[0]!.find('count', (el) => el.className === 'opp-hand-count').textContent;
  return { root, start, draw, holding, strips, slots, count, close: () => disposeTable(asElement(root)) };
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
    t.close();
  });

  it('leaks nothing about the cards: the strip is made of the name, the count and plain backs', () => {
    const t = table();
    t.draw(t.holding(9));
    const strip = t.strips()[0]!;
    const name = opponentsOf(t.start)[0]!.name;
    expect(strip.textContent).toBe(`${name}9${'PT'.repeat(9)}`);
    for (const el of [strip, ...strip.elements()]) {
      expect(el.dataset).toEqual({});
      expect([...el.attributes]).toEqual([]);
      expect([el.id, el.alt, el.src]).toEqual(['', '', '']);
      expect(el.title).toBe(el.className === 'opp-hand-count' ? 'Cards in hand' : '');
      expect(el.tagName).not.toBe('img');
    }
    t.close();
  });

  it('does not animate the first draw, then animates cards coming and going', () => {
    const t = table();
    t.draw(t.holding(3));
    expect(t.slots().some((s) => s.classList.contains('entering'))).toBe(false);
    t.draw(t.holding(5));
    expect(t.slots().filter((s) => s.classList.contains('entering'))).toHaveLength(2);
    t.draw(t.holding(4));
    expect(t.count()).toBe('4');
    expect(t.slots().filter((s) => s.classList.contains('leaving'))).toHaveLength(1);
    vi.runAllTimers();
    expect(t.slots()).toHaveLength(4);
    t.close();
  });

  it('does not animate the catching up after a lost connection', () => {
    const t = table();
    const before = t.holding(3);
    t.draw(before);
    holdHandAnimation();
    t.draw(before); // the banner redraws the old state
    t.draw(t.holding(6));
    expect(t.slots()).toHaveLength(6);
    expect(t.slots().some((s) => s.classList.contains('entering'))).toBe(false);
    t.draw(t.holding(7));
    expect(t.slots().filter((s) => s.classList.contains('entering'))).toHaveLength(1);
    t.close();
  });
});
