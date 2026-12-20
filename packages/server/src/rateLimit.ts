// A token bucket: `burst` messages may arrive at once, refilled at `perSecond` per second.

export class TokenBucket {
  private tokens: number;
  private last: number;
  private readonly perMs: number;
  private readonly burst: number;

  constructor(
    perSecond: number,
    burst: number,
    private readonly now: () => number = Date.now,
  ) {
    this.perMs = Number.isFinite(perSecond) && perSecond > 0 ? perSecond / 1000 : 0;
    this.burst = Number.isFinite(burst) && burst >= 1 ? burst : 1;
    this.tokens = this.burst;
    this.last = now();
  }

  /** Spends one token. false: the caller is over its limit. */
  take(): boolean {
    const t = this.now();
    // A clock that steps backwards earns nothing (and loses nothing).
    this.tokens = Math.min(this.burst, this.tokens + Math.max(0, t - this.last) * this.perMs);
    this.last = t;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/**
 * At most `max` recorded events per key in any `windowMs`. `allows` asks, `record` counts, so a
 * caller can check first and only count what actually happened.
 */
export class SlidingWindowLimit {
  private readonly hits = new Map<string, number[]>();
  private nextSweepAt = 1000;

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Keys currently remembered (for tests and diagnostics). */
  get size(): number {
    return this.hits.size;
  }

  allows(key: string): boolean {
    return this.live(key).length < this.max;
  }

  record(key: string): void {
    if (this.hits.size >= this.nextSweepAt) {
      for (const k of [...this.hits.keys()]) this.live(k);
      this.nextSweepAt = Math.max(1000, this.hits.size * 2);
    }
    const list = this.live(key);
    list.push(this.now());
    this.hits.set(key, list);
  }

  /** The key's events still inside the window; forgets the key when none are. */
  private live(key: string): number[] {
    const cutoff = this.now() - this.windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (list.length === 0) this.hits.delete(key);
    else this.hits.set(key, list);
    return list;
  }
}
