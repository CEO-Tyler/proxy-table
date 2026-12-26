// What watchers are told beyond the public table. A watcher follows one seat and is sent that
// player's hand, only while the player allows it. Every watcher is sent where each player points,
// naming a card only if that watcher may see it. Players are sent none of this.
import { AIM_ZONES, LIMITS, type Aim, type AnyServerMsg } from '@proxytable/shared';
import type { Game } from './game.js';
import type { Peer } from './rooms.js';
import { closeGap } from './seatShift.js';

/** A `point` message's aim: a clean copy, null for nowhere, undefined when malformed. */
export function parseAim(value: unknown): Aim | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'object') return undefined;
  const { seat, zone, iid, index, x, y } = value as Record<string, unknown>;
  const int = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
  const where = AIM_ZONES.find((z) => z === zone);
  if (!int(seat, LIMITS.maxPlayers) || where === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  if (iid !== undefined && !(typeof iid === 'string' && iid.length <= 64)) return undefined;
  if (index !== undefined && !int(index, LIMITS.maxDeckSize)) return undefined;
  const within = (n: unknown): number => Math.min(1, Math.max(0, n as number));
  return { seat, zone: where, ...(iid === undefined ? {} : { iid }), ...(index === undefined ? {} : { index }), x: within(x), y: within(y) };
}

export class RoomPov {
  /** Watcher -> the seat it follows. */
  private readonly following = new Map<Peer, number>();
  /** Seats whose player lets watchers see the hand. */
  private readonly allowed = new Map<number, true>();
  /** Seats the log last said show their hand. It outlives a lost connection, so a reload is not announced again. */
  private readonly announced = new Map<number, true>();
  private readonly pointing = new Map<number, Aim>();
  /** Watchers who have been sent a cursor, and so must be told when there is none. */
  private readonly told = new WeakSet<Peer>();

  constructor(
    private readonly spectators: ReadonlySet<Peer>,
    private readonly game: Game,
    private readonly send: (peer: Peer, msg: AnyServerMsg) => void,
    private readonly forget: (peer: Peer) => void,
  ) {}

  follow(peer: Peer, seat: number | null): void {
    this.forget(peer);
    if (seat === null) this.following.delete(peer);
    else {
      this.following.set(peer, seat);
      this.sendTo(peer, seat);
    }
    this.sendCursors();
  }

  /**
   * The seat's player allows or stops allowing it. The table is told of a change in the log, so
   * nobody shows a hand without the others knowing. True when a line was written: follow it with
   * the room's broadcast().
   */
  share(seat: number, on: boolean): boolean {
    if (on) this.allowed.set(seat, true);
    else this.allowed.delete(seat);
    this.sync();
    const name = this.game.roster()[seat]?.name;
    if (name === undefined || this.announced.has(seat) === on) return false;
    if (on) this.announced.set(seat, true);
    else this.announced.delete(seat);
    this.game.note(name + (on ? ' shows their hand to watchers' : ' no longer shows their hand to watchers'));
    return true;
  }

  point(seat: number, aim: Aim | null): void {
    if (aim === null) this.pointing.delete(seat);
    else this.pointing.set(seat, aim);
    this.sendCursors();
  }

  /** Someone (perhaps somebody else) sits down at the seat: nothing of the last one carries over. */
  reset(seat: number): void {
    this.allowed.delete(seat);
    this.pointing.delete(seat);
  }

  removeSeat(seat: number): void {
    closeGap(this.allowed, seat);
    closeGap(this.announced, seat);
    closeGap(this.pointing, seat);
  }

  /** Brings every watcher up to date. */
  sync(): void {
    for (const [peer, seat] of this.following) {
      if (this.spectators.has(peer)) this.sendTo(peer, seat);
      else this.following.delete(peer);
    }
    this.sendCursors();
  }

  private sendCursors(): void {
    if (this.spectators.size === 0) return;
    const all = [...this.pointing];
    const shown = all.some(([, aim]) => aim.iid !== undefined) ? this.game.shownIds() : new Set<string>();
    for (const peer of this.spectators) {
      const followed = this.following.get(peer);
      const cursors = all.map(([seat, aim]) => ({ seat, aim: this.seenBy(seat, aim, followed, shown) }));
      if (cursors.length === 0 && !this.told.has(peer)) continue;
      this.told.add(peer);
      this.send(peer, { t: 'cursors', cursors });
    }
  }

  /** The aim as a watcher following `followed` may have it: without the card's id unless they may see the card. */
  private seenBy(seat: number, aim: Aim, followed: number | undefined, shown: ReadonlySet<string>): Aim {
    const { iid, ...place } = aim;
    if (iid === undefined || shown.has(iid)) return aim;
    if (followed !== seat || !this.allowed.has(seat)) return place;
    const { hand, objects } = this.game.handOf(seat);
    return hand.some((c) => c.iid === iid) || objects.some((o) => o.id === iid) ? aim : place;
  }

  private sendTo(peer: Peer, seat: number): void {
    if (seat >= this.game.seatStatus().length) return;
    const shared = this.allowed.has(seat);
    const { hand, objects } = shared ? this.game.handOf(seat) : { hand: [], objects: [] };
    this.send(peer, { t: 'pov', seat, shared, hand, objects });
  }
}
