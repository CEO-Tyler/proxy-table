// ImageCache: a picture that failed to load is tried again after a delay, not shown as text all session.
import { describe, expect, it } from 'vitest';
import { ImageCache } from './cardFace.js';

const REF = { name: 'Sol Ring', set: 'Tyler', num: '232' };

function setup(results: (string | null | Error)[], retryAfterMs = 1000) {
  let time = 0;
  let calls = 0;
  const cache = new ImageCache(
    async () => {
      const next = results[Math.min(calls++, results.length - 1)];
      if (next instanceof Error) throw next;
      return next ?? null;
    },
    { now: () => time, retryAfterMs },
  );
  return { cache, calls: () => calls, advance: (ms: number) => (time += ms) };
}

describe('ImageCache', () => {
  it('remembers a picture and does not ask again', async () => {
    const { cache, calls } = setup(['blob:a']);
    expect(await cache.load(REF)).toBe('blob:a');
    expect(cache.peek(REF)).toBe('blob:a');
    expect(await cache.load(REF)).toBe('blob:a');
    expect(calls()).toBe(1);
  });

  it('shares one request between callers that ask together', async () => {
    const { cache, calls } = setup(['blob:a']);
    await Promise.all([cache.load(REF), cache.load(REF)]);
    expect(calls()).toBe(1);
  });

  it('keeps a failed picture as the text face until the delay has passed, then asks again', async () => {
    const { cache, calls, advance } = setup([null, 'blob:late']);
    expect(await cache.load(REF)).toBeNull();
    expect(cache.peek(REF)).toBeNull();
    advance(500);
    expect(cache.peek(REF)).toBeNull();
    expect(await cache.load(REF)).toBeNull();
    expect(calls()).toBe(1);
    advance(600);
    expect(cache.peek(REF)).toBeUndefined(); // due: the card asks again
    expect(await cache.load(REF)).toBe('blob:late');
    expect(cache.peek(REF)).toBe('blob:late');
    advance(1_000_000);
    expect(cache.peek(REF)).toBe('blob:late');
  });

  it('treats a provider that throws as a failure to retry', async () => {
    const { cache, advance } = setup([new Error('boom'), 'blob:ok']);
    expect(await cache.load(REF)).toBeNull();
    advance(1001);
    expect(await cache.load(REF)).toBe('blob:ok');
  });

  it('retries an <img> that failed to load, with a longer wait each time', async () => {
    const { cache, calls, advance } = setup(['blob:bad']);
    await cache.load(REF);
    cache.markBroken(REF);
    expect(cache.peek(REF)).toBeNull();
    advance(1001);
    expect(cache.peek(REF)).toBeUndefined();
    await cache.load(REF);
    cache.markBroken(REF);
    advance(1001); // the second wait is longer than the first
    expect(cache.peek(REF)).toBeNull();
    advance(1001);
    expect(cache.peek(REF)).toBeUndefined();
    expect(calls()).toBe(2);
  });

  it('starts from the short wait again once a picture has shown', async () => {
    const { cache, advance } = setup(['blob:ok']);
    await cache.load(REF);
    cache.markBroken(REF);
    advance(1001);
    await cache.load(REF);
    cache.markLoaded(REF);
    cache.markBroken(REF);
    advance(1001);
    expect(cache.peek(REF)).toBeUndefined();
  });

  it('caps the wait', async () => {
    const { cache, advance } = setup([null], 1000);
    for (let i = 0; i < 30; i++) {
      await cache.load(REF);
      advance(10 * 60 * 1000);
    }
    expect(cache.peek(REF)).toBeUndefined();
  });
});
