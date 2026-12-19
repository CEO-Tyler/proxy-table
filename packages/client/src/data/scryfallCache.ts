// Real-card art: fetched from Scryfall's public API in the player's own browser, then kept in
// Cache Storage so a card is downloaded once, not every session. Nothing here talks to our server.
//
// Scryfall asks for at most about 10 requests per second to api.scryfall.com, so requests start at
// least `minGapMs` apart. Failures never throw: a network error or rate limit hands back the plain
// URL (an <img> may still load it), and an image Scryfall does not have is null.

export interface RemoteImageCache {
  /**
   * What to put in an <img> for a Scryfall image URL: an object URL for the cached image, the URL
   * itself when it could not be fetched and caching was skipped, or null when Scryfall has no such image.
   */
  resolve(url: string): Promise<string | null>;
  /** Revokes the object URLs this cache created. */
  dispose(): void;
}

export interface ScryfallCacheDeps {
  /** Default: `caches` when the browser has it. Pass null to skip persistent caching. */
  cacheStorage?: CacheStorage | null;
  /** Default: `fetch`. */
  fetchImage?: (url: string, init: RequestInit) => Promise<Response>;
  createObjectUrl?: (blob: Blob) => string;
  revokeObjectUrl?: (url: string) => void;
  /** Minimum time between request starts. Default 110 ms. */
  minGapMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Cache Storage bucket name. */
  cacheName?: string;
}

const DEFAULT_CACHE_NAME = 'proxytable-scryfall-v1';

export function createScryfallCache(deps: ScryfallCacheDeps = {}): RemoteImageCache {
  const storage = deps.cacheStorage === undefined ? (typeof caches === 'undefined' ? null : caches) : deps.cacheStorage;
  const fetchImage = deps.fetchImage ?? ((url: string, init: RequestInit) => fetch(url, init));
  const createUrl = deps.createObjectUrl ?? ((blob: Blob) => URL.createObjectURL(blob));
  const revokeUrl = deps.revokeObjectUrl ?? ((url: string) => URL.revokeObjectURL(url));
  const minGapMs = deps.minGapMs ?? 110;
  const now = deps.now ?? (() => Date.now());
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const settled = new Map<string, Promise<string | null>>();
  const created: string[] = [];
  let nextSlot = 0;

  const openCache = async (): Promise<Cache | null> => {
    if (!storage) return null;
    try {
      return await storage.open(deps.cacheName ?? DEFAULT_CACHE_NAME);
    } catch {
      return null;
    }
  };

  const objectUrl = (blob: Blob): string => {
    const url = createUrl(blob);
    created.push(url);
    return url;
  };

  /** Reserves the next request slot synchronously, so concurrent callers queue up in order. */
  const waitForSlot = async (): Promise<void> => {
    const current = now();
    const start = Math.max(current, nextSlot);
    nextSlot = start + minGapMs;
    if (start > current) await sleep(start - current);
  };

  /** `definitive` results are remembered; anything else is retried on the next call. */
  const load = async (url: string): Promise<{ value: string | null; definitive: boolean }> => {
    const cache = await openCache();
    try {
      const hit = await cache?.match(url);
      if (hit) return { value: objectUrl(await hit.blob()), definitive: true };
    } catch {
      // An unreadable cache entry is a miss.
    }

    await waitForSlot();
    let response: Response;
    try {
      response = await fetchImage(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    } catch {
      return { value: url, definitive: false };
    }
    if (response.status === 404 || response.status === 422) return { value: null, definitive: true };
    if (!response.ok) return { value: url, definitive: false };

    try {
      await cache?.put(url, response.clone());
    } catch {
      // Out of quota or private mode: show the image, just do not keep it.
    }
    return { value: objectUrl(await response.blob()), definitive: true };
  };

  return {
    resolve(url) {
      const known = settled.get(url);
      if (known) return known;
      const pending = load(url).then(
        ({ value, definitive }) => {
          if (!definitive) settled.delete(url);
          return value;
        },
        () => {
          settled.delete(url);
          return url;
        },
      );
      settled.set(url, pending);
      return pending;
    },
    dispose() {
      for (const url of created.splice(0)) revokeUrl(url);
      settled.clear();
    },
  };
}
