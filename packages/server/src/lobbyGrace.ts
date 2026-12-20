// The countdown for a lobby seat whose player has not come back.
import { realTimers, type TimerId, type Timers } from './clock.js';

/**
 * One countdown per disconnected seat while no game is running. Keyed by seat key, because seat
 * numbers move when a seat is freed.
 */
export class LobbyGrace {
  private readonly countdowns = new Map<string, TimerId>();
  private disposed = false;

  constructor(
    private readonly graceMs: number,
    private readonly expired: (seatKey: string) => void,
    private readonly timers: Timers = realTimers,
  ) {}

  /** Matches the countdowns to the seats as they are now. Call after anything that changes them. */
  sync(seats: readonly { seatKey: string; connected: boolean }[], started: boolean): void {
    const due = new Set(started ? [] : seats.filter((s) => !s.connected).map((s) => s.seatKey));
    for (const [seatKey, timer] of this.countdowns) {
      if (due.has(seatKey)) continue;
      this.timers.clearTimeout(timer);
      this.countdowns.delete(seatKey);
    }
    for (const seatKey of due) {
      if (this.disposed || this.countdowns.has(seatKey)) continue;
      const timer = this.timers.setTimeout(() => {
        this.countdowns.delete(seatKey);
        this.expired(seatKey);
      }, this.graceMs);
      this.countdowns.set(seatKey, timer);
    }
  }

  clear(): void {
    this.sync([], false);
  }

  /** Stops every countdown for good: the room is going away, and later syncs start none. */
  dispose(): void {
    this.clear();
    this.disposed = true;
  }
}
