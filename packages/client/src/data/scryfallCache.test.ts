import { describe, expect, it, vi } from 'vitest';
import { createScryfallCache } from './scryfallCache.js';

const URL_A = 'https://api.scryfall.com/cards/trc/232?format=image&version=normal';
const URL_B = 'https://api.scryfall.com/cards/10e/365?format=image&version=normal';

/** A Map-backed stand-in for Cache Storage. */
function fakeCacheStorage() {
  const entries = new Map<string, Response>();
  const storage = {
    async open() {
      return {
        async match(request: RequestInfo | URL) {
          return entries.get(String(request))?.clone();
        },
        async put(request: RequestInfo | URL, response: Response) {
          entries.set(String(request), response);
        },
      };
    },
  };
  return { storage: storage as unknown as CacheStorage, entries };
}

function imageResponse(body = 'png bytes', status = 200): Response {
  return new Response(status === 200 ? new Blob([body], { type: 'image/jpeg' }) : 'nope', { status });
}

function setup(over: Parameters<typeof createScryfallCache>[0] = {}) {
  const urls: Blob[] = [];
  const revoked: string[] = [];
  const cache = createScryfallCache({
    createObjectUrl: (blob) => {
      urls.push(blob);
      return `blob:scry/${urls.length - 1}`;
    },
    revokeObjectUrl: (url) => {
      revoked.push(url);
    },
    sleep: async () => {},
    ...over,
  });
  return { cache, urls, revoked };
}

describe('createScryfallCache', () => {
  it('fetches an image once, stores it, and serves later requests from the cache', async () => {
    const { storage, entries } = fakeCacheStorage();
    const fetchImage = vi.fn(async () => imageResponse());
    const { cache, urls } = setup({ cacheStorage: storage, fetchImage });

    expect(await cache.resolve(URL_A)).toBe('blob:scry/0');
    expect(await cache.resolve(URL_A)).toBe('blob:scry/0');
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect(entries.has(URL_A)).toBe(true);
    expect(urls).toHaveLength(1);

    // A fresh session (new in-memory state) reads the stored image without the network.
    const later = setup({ cacheStorage: storage, fetchImage });
    expect(await later.cache.resolve(URL_A)).toBe('blob:scry/0');
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('shares one request between concurrent calls for the same image', async () => {
    const { storage } = fakeCacheStorage();
    const fetchImage = vi.fn(async () => imageResponse());
    const { cache } = setup({ cacheStorage: storage, fetchImage });
    const [a, b] = await Promise.all([cache.resolve(URL_A), cache.resolve(URL_A)]);
    expect(a).toBe(b);
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('answers null for an image Scryfall does not have, and remembers that', async () => {
    const { storage } = fakeCacheStorage();
    const fetchImage = vi.fn(async () => imageResponse('', 404));
    const { cache } = setup({ cacheStorage: storage, fetchImage });
    expect(await cache.resolve(URL_A)).toBeNull();
    expect(await cache.resolve(URL_A)).toBeNull();
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });

  it('hands back the plain URL when the request fails, so an <img> can still try, and retries later', async () => {
    const { storage } = fakeCacheStorage();
    const fetchImage = vi
      .fn<() => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(imageResponse());
    const { cache } = setup({ cacheStorage: storage, fetchImage });
    expect(await cache.resolve(URL_A)).toBe(URL_A);
    expect(await cache.resolve(URL_A)).toBe('blob:scry/0');
  });

  it('hands back the plain URL on a server error or rate limit', async () => {
    const { storage } = fakeCacheStorage();
    const fetchImage = vi.fn(async () => imageResponse('', 429));
    const { cache } = setup({ cacheStorage: storage, fetchImage });
    expect(await cache.resolve(URL_A)).toBe(URL_A);
  });

  it('still works without Cache Storage', async () => {
    const fetchImage = vi.fn(async () => imageResponse());
    const { cache } = setup({ cacheStorage: null, fetchImage });
    expect(await cache.resolve(URL_A)).toBe('blob:scry/0');
  });

  it('queues a burst of requests at least minGapMs apart, and does not wait when idle', async () => {
    let clock = 1_000;
    const sleeps: number[] = [];
    const { cache } = setup({
      cacheStorage: null,
      fetchImage: async () => imageResponse(),
      minGapMs: 100,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });
    await Promise.all([cache.resolve(URL_A), cache.resolve(URL_B), cache.resolve(`${URL_A}&face=back`)]);
    // Same instant: the second request waits one gap, the third two.
    expect(sleeps).toEqual([100, 200]);

    clock = 10_000;
    await cache.resolve(`${URL_B}&face=back`);
    expect(sleeps).toEqual([100, 200]);
  });

  it('revokes its object URLs on dispose', async () => {
    const { cache, revoked } = setup({ cacheStorage: null, fetchImage: async () => imageResponse() });
    await cache.resolve(URL_A);
    await cache.resolve(URL_B);
    cache.dispose();
    expect(revoked.sort()).toEqual(['blob:scry/0', 'blob:scry/1']);
  });
});
