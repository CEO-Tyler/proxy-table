// The countdown for a lobby seat whose player has not come back.

/**
 * One countdown per disconnected seat while no game is running. Keyed by seat key, because seat
 * numbers move when a seat is freed.
 */
export class LobbyGrace {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly graceMs: number,
    private readonly expired: (seatKey: string) => void,
  ) {}

  /** Matches the countdowns to the seats as they are now. Call after anything that changes them. */
  sync(seats: readonly { seatKey: string; connected: boolean }[], started: boolean): void {
    const due = new Set(started ? [] : seats.filter((s) => !s.connected).map((s) => s.seatKey));
    for (const [seatKey, timer] of this.timers) {
      if (due.has(seatKey)) continue;
      clearTimeout(timer);
      this.timers.delete(seatKey);
    }
    for (const seatKey of due) {
      if (this.timers.has(seatKey)) continue;
      const timer = setTimeout(() => {
        this.timers.delete(seatKey);
        this.expired(seatKey);
      }, this.graceMs);
      timer.unref();
      this.timers.set(seatKey, timer);
    }
  }

  clear(): void {
    this.sync([], false);
  }
}
