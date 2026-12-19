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
