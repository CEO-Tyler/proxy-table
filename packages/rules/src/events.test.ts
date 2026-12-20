import { describe, expect, it } from 'vitest';
import { emit, EVENT_RING, eventsSince, trimEvents, visibleTo, type GameEvent } from './events.js';
import { invariants } from './state.js';
import { scenario } from './testing/scenario.js';

describe('emit', () => {
  it('numbers events from 0 and appends them', () => {
    const { state } = scenario();
    const a = emit(state, 'public', { k: 'pass', seat: 0 });
    const b = emit(state, [1], { k: 'draw', seat: 1, n: 1 });
    expect(a).toStrictEqual({ seq: 0, vis: 'public', e: { k: 'pass', seat: 0 } });
    expect(b.seq).toBe(1);
    expect(state.events).toStrictEqual([a, b]);
    expect(state.eventSeq).toBe(2);
    expect(invariants(state)).toStrictEqual([]);
  });

  it('keeps a bounded ring once triggers have read the old events', () => {
    const { state } = scenario();
    for (let i = 0; i < EVENT_RING + 50; i++) {
      emit(state, 'public', { k: 'pass', seat: 0 });
      state.triggerCursor = state.eventSeq;
    }
    expect(state.events).toHaveLength(EVENT_RING);
    expect(state.events[0]?.seq).toBe(50);
    expect(state.events.at(-1)?.seq).toBe(EVENT_RING + 49);
    expect(state.eventSeq).toBe(EVENT_RING + 50);
    expect(invariants(state)).toStrictEqual([]);
  });

  it('never drops an event triggers have not scanned', () => {
    const { state } = scenario();
    for (let i = 0; i < EVENT_RING + 50; i++) emit(state, 'public', { k: 'pass', seat: 0 });
    expect(state.events).toHaveLength(EVENT_RING + 50);
    state.triggerCursor = 20;
    trimEvents(state);
    expect(state.events[0]?.seq).toBe(20);
    state.triggerCursor = state.eventSeq;
    trimEvents(state);
    expect(state.events).toHaveLength(EVENT_RING);
  });
});

describe('eventsSince', () => {
  it.each<[string, number, number[]]>([
    ['from the start', 0, [0, 1, 2, 3]],
    ['from the middle', 2, [2, 3]],
    ['from the next seq', 4, []],
    ['from beyond', 9, []],
  ])('%s', (_label, from, seqs) => {
    const { state } = scenario();
    for (let i = 0; i < 4; i++) emit(state, 'public', { k: 'pass', seat: 0 });
    expect(eventsSince(state, from).map((e) => e.seq)).toStrictEqual(seqs);
  });

  it('works after the ring has dropped events, and on no events', () => {
    const { state } = scenario();
    expect(eventsSince(state, 0)).toStrictEqual([]);
    for (let i = 0; i < EVENT_RING + 10; i++) {
      emit(state, 'public', { k: 'pass', seat: 0 });
      state.triggerCursor = state.eventSeq;
    }
    expect(eventsSince(state, EVENT_RING + 8).map((e) => e.seq)).toStrictEqual([EVENT_RING + 8, EVENT_RING + 9]);
    // Asking for events already dropped gives what is left.
    expect(eventsSince(state, 0)).toHaveLength(EVENT_RING);
  });
});

describe('visibleTo', () => {
  const ev = (vis: GameEvent['vis']): GameEvent => ({ seq: 0, vis, e: { k: 'pass', seat: 0 } });

  it.each<[string, GameEvent['vis'], number | null, boolean]>([
    ['a public event, to a player', 'public', 2, true],
    ['a public event, to a spectator', 'public', null, true],
    ['a private event, to its seat', [1], 1, true],
    ['a private event, to another seat', [1], 0, false],
    ['a private event, to a spectator', [0, 1], null, false],
    ['an event for nobody', [], 0, false],
  ])('%s', (_label, vis, seat, expected) => {
    expect(visibleTo(ev(vis), seat)).toBe(expected);
  });
});
