import { describe, expect, it } from 'vitest';
import { TokenBucket } from './rateLimit.js';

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
