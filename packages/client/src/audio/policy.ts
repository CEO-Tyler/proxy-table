// Small rules of playback: which file to pick, and when to stay quiet.

/** A random index below `count`, never `last` again when there is a choice. */
export function pickIndex(count: number, last: number | undefined, rng: () => number = Math.random): number {
  if (count <= 1) return 0;
  const avoid = last !== undefined && last >= 0 && last < count;
  const choices = avoid ? count - 1 : count;
  const i = Math.min(choices - 1, Math.floor(rng() * choices));
  return avoid && i >= last ? i + 1 : i;
}

/** A per-slot cooldown and a cap on sounds playing at once. Times are in milliseconds. */
export class Throttle {
  private readonly lastStart = new Map<string, number>();
  private ends: number[] = [];

  constructor(
    private readonly cooldownMs = 250,
    private readonly maxVoices = 4,
  ) {}

  /** True, and the sound is booked, if it may start now. */
  take(key: string, now: number, durationMs: number): boolean {
    this.ends = this.ends.filter((end) => end > now);
    const last = this.lastStart.get(key);
    if (last !== undefined && now - last < this.cooldownMs) return false;
    if (this.ends.length >= this.maxVoices) return false;
    this.lastStart.set(key, now);
    this.ends.push(now + durationMs);
    return true;
  }
}
