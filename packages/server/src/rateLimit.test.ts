import { describe, expect, it } from 'vitest';
import { SlidingWindowLimit, TokenBucket } from './rateLimit.js';

describe('TokenBucket', () => {
  it('allows a burst, then refills at the steady rate up to the burst size', () => {
    const clock = { now: 1_000 };
    const bucket = new TokenBucket(2, 4, () => clock.now);

    const take = (n: number) => Array.from({ length: n }, () => bucket.take());
    expect(take(5)).toEqual([true, true, true, true, false]);

    clock.now += 500; // 2 per second: one token back
    expect(take(2)).toEqual([true, false]);

    clock.now += 60_000; // refill is capped at the burst size
    expect(take(5)).toEqual([true, true, true, true, false]);
  });

  it('survives a clock that goes backwards and nonsense settings', () => {
    const clock = { now: 10_000 };
    const bucket = new TokenBucket(Number.NaN, 0, () => clock.now);
    expect(bucket.take()).toBe(true); // burst is at least 1
    clock.now -= 5_000;
    expect(() => bucket.take()).not.toThrow();
  });
});

describe('SlidingWindowLimit', () => {
  it('allows max events per window for each key, and recovers as events age out', () => {
    const clock = { now: 10_000 };
    const limit = new SlidingWindowLimit(2, 1000, () => clock.now);

    expect(limit.allows('a')).toBe(true);
    limit.record('a');
    clock.now += 400;
    limit.record('a');
    expect(limit.allows('a')).toBe(false);
    expect(limit.allows('b')).toBe(true); // other keys are independent

    clock.now = 10_999; // the first event is still inside the window
    expect(limit.allows('a')).toBe(false);
    clock.now = 11_000; // it has aged out; one slot is free again
    expect(limit.allows('a')).toBe(true);
    limit.record('a');
    expect(limit.allows('a')).toBe(false);
    clock.now = 20_000; // everything has aged out
    expect(limit.allows('a')).toBe(true);
  });

  it('forgets idle keys instead of growing without bound', () => {
    const clock = { now: 0 };
    const limit = new SlidingWindowLimit(1, 1000, () => clock.now);
    for (let i = 0; i < 5000; i++) limit.record(`old-${i}`);
    expect(limit.size).toBe(5000); // nothing has aged out yet, so nothing can be dropped
    clock.now = 5000;
    for (let i = 0; i < 3100; i++) limit.record(`new-${i}`);
    expect(limit.size).toBeLessThan(4000); // the 5000 stale keys were swept along the way
  });
});
