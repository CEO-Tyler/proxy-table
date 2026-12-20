import { describe, expect, it } from 'vitest';
import { ManualClock } from './clock.js';

describe('ManualClock', () => {
  it('runs timers in time order as it advances, with now() at each one', () => {
    const clock = new ManualClock(0);
    const ran: [string, number][] = [];
    clock.setTimeout(() => ran.push(['b', clock.now()]), 20);
    clock.setTimeout(() => ran.push(['a', clock.now()]), 10);
    const dropped = clock.setTimeout(() => ran.push(['x', clock.now()]), 15);
    clock.clearTimeout(dropped);
    clock.clearTimeout(undefined);

    clock.advance(9);
    expect(ran).toEqual([]);
    clock.advance(20);
    expect(ran).toEqual([
      ['a', 10],
      ['b', 20],
    ]);
    expect(clock.now()).toBe(29);
    expect(clock.pending).toBe(0);
  });

  it('repeats an interval until cleared, and runs a timer set by a timer in the same advance', () => {
    const clock = new ManualClock(0);
    const ticks: number[] = [];
    const every = clock.setInterval(() => ticks.push(clock.now()), 10);
    clock.setTimeout(() => clock.setTimeout(() => ticks.push(-clock.now()), 5), 12);
    clock.advance(35);
    expect(ticks).toEqual([10, -17, 20, 30]);
    clock.clearInterval(every);
    clock.advance(100);
    expect(ticks).toHaveLength(4);
  });
});
