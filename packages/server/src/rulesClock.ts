// The away and turn timers of a rules room. When the engine waits on a seat whose player has been
// disconnected for the room's away time (settings.absentSeconds), or, with a turn timer on
// (settings.turnTimerSeconds), on any seat that takes longer than that over one decision, the seat's
// default answer is given (engine.defaultAnswer). Nobody is answered for while no seat is
// connected, and a present player only ever by the turn timer.
import type { TimerId, Timers } from './clock.js';
import type { RulesWaiting } from './game/rulesApi.js';

export class RulesClock {
  private timer: TimerId | undefined;
  private key = '';
  /** The table version the game is waiting at, and since when. */
  private v = -1;
  private since = 0;

  constructor(
    private readonly timers: Timers,
    private readonly now: () => number,
    /** The timer for this seat ran out at table version v; present: the seat is connected. */
    private readonly fire: (seat: number, v: number, present: boolean) => void,
  ) {}

  /**
   * Brings the one countdown up to date with what the game waits for. anyoneHere: some seat is
   * connected; connected(seat): this one is; awaySince(seat): when it lost its connection
   * (undefined: unknown, count from now).
   */
  sync(
    waiting: RulesWaiting | null,
    anyoneHere: boolean,
    connected: (seat: number) => boolean,
    awaySince: (seat: number) => number | undefined,
  ): void {
    if (!waiting || !anyoneHere) return this.clear();
    if (waiting.v !== this.v) {
      this.v = waiting.v;
      this.since = this.now();
    }
    let best: { at: number; seat: number; present: boolean } | null = null;
    for (const seat of waiting.seats) {
      const present = connected(seat);
      let at = Infinity;
      if (!present && waiting.absentMs > 0) at = Math.max(this.since, (awaySince(seat) ?? this.since) + waiting.absentMs);
      if (waiting.turnMs > 0) at = Math.min(at, this.since + waiting.turnMs);
      if (at < (best?.at ?? Infinity)) best = { at, seat, present };
    }
    if (!best) return this.clear();
    const key = waiting.v + '/' + best.seat + '/' + best.at;
    if (key === this.key) return;
    this.clear();
    this.key = key;
    const { seat, present } = best;
    const v = waiting.v;
    this.timer = this.timers.setTimeout(() => {
      this.timer = undefined;
      this.key = '';
      this.fire(seat, v, present);
    }, Math.max(0, best.at - this.now()));
  }

  clear(): void {
    this.timers.clearTimeout(this.timer);
    this.timer = undefined;
    this.key = '';
  }
}
