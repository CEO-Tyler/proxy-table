// Watching from a player's side. A watcher follows one seat: it is sent that player's hand, only
// while the player allows it, and the card the player points at, only if the watcher may see it.
// Nobody but the followers is sent either.
import type { AnyServerMsg } from '@proxytable/shared';
import type { Game } from './game.js';
import type { Peer } from './rooms.js';
import { closeGap } from './seatShift.js';

export class RoomPov {
  /** Watcher -> the seat it follows. */
  private readonly following = new Map<Peer, number>();
  /** Seats whose player lets watchers see the hand. */
  private readonly allowed = new Map<number, true>();
  private readonly pointing = new Map<number, string>();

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
  }

  share(seat: number, on: boolean): void {
    if (on) this.allowed.set(seat, true);
    else this.allowed.delete(seat);
    this.sync();
  }

  point(seat: number, iid: string | null): void {
    if (iid === null) this.pointing.delete(seat);
    else this.pointing.set(seat, iid);
    this.sync();
  }

  /** Someone (perhaps somebody else) sits down at the seat: nothing of the last one carries over. */
  reset(seat: number): void {
    this.allowed.delete(seat);
    this.pointing.delete(seat);
  }

  removeSeat(seat: number): void {
    closeGap(this.allowed, seat);
    closeGap(this.pointing, seat);
  }

  /** Brings every follower up to date. */
  sync(): void {
    for (const [peer, seat] of this.following) {
      if (this.spectators.has(peer)) this.sendTo(peer, seat);
      else this.following.delete(peer);
    }
  }

  private sendTo(peer: Peer, seat: number): void {
    if (seat >= this.game.seatStatus().length) return;
    const shared = this.allowed.has(seat);
    const { hand, objects } = shared ? this.game.handOf(seat) : { hand: [], objects: [] };
    const at = this.pointing.get(seat);
    const seen = at !== undefined && (hand.some((c) => c.iid === at) || objects.some((o) => o.id === at) || this.game.shownIds().has(at));
    this.send(peer, { t: 'pov', seat, shared, hand, objects, pointing: seen ? at : null });
  }
}
