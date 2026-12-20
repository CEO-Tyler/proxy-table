// Room registry: one Game per 4-letter code, the live connection of each seat, and the clocks that
// free an abandoned lobby seat and delete a room nobody has been connected to for a while. No
// sockets here: a Peer is anything that can be sent a ServerMsg.
import { createHash } from 'node:crypto';
import type { ServerMsg } from '@proxytable/shared';
import { realTimers, type TimerId, type Timers } from './clock.js';
import type { Game } from './game.js';
import { LobbyGrace } from './lobbyGrace.js';
import { PlaymatBudget, RoomPlaymats } from './playmats.js';
import { closeGap } from './seatShift.js';

export interface Peer {
  send(msg: ServerMsg): void;
  /** A newer connection took this one's seat: tell it, forget the seat, and close it. */
  evict(): void;
}

export class Room {
  /** seat -> its live connection. A seat with no entry is disconnected. */
  private readonly peers = new Map<number, Peer>();
  /** A digest of the state each connection was sent last, so an unchanged view is not sent again. */
  private readonly sentState = new WeakMap<Peer, string>();
  idleTimer: TimerId | undefined;
  /** When the last connection left (set by RoomRegistry.release). */
  emptySince = 0;

  /** Frees disconnected seats while no game is running. */
  private readonly grace: LobbyGrace;

  readonly playmats: RoomPlaymats;

  constructor(
    readonly code: string,
    readonly game: Game,
    seatGraceMs: number,
    playmatBudget = new PlaymatBudget(),
    timers: Timers = realTimers,
  ) {
    this.playmats = new RoomPlaymats(playmatBudget, this.peers);
    this.grace = new LobbyGrace(
      seatGraceMs,
      (seatKey) => {
        if (this.free(game.seatOfKey(seatKey))) this.broadcast();
      },
      timers,
    );
  }

  get connected(): number {
    return this.peers.size;
  }

  /** The game has been started. */
  get started(): boolean {
    return this.game.started;
  }

  /** Seats taken, connected or not. */
  get seats(): number {
    return this.game.seatStatus().length;
  }

  /** The seat this connection holds, or -1. Ask each time: seats move when one is freed. */
  seatOf(peer: Peer): number {
    for (const [seat, holder] of this.peers) if (holder === peer) return seat;
    return -1;
  }

  /** The player on this connection leaves. True when the seat was freed (no game running). */
  vacate(peer: Peer): boolean {
    return this.free(this.seatOf(peer));
  }

  private free(seat: number): boolean {
    if (!this.game.removeSeat(seat)) return false;
    closeGap(this.peers, seat);
    this.playmats.removeSeat(seat);
    return true;
  }

  /** Stops the seat countdowns for good, for a room that is going away. */
  dispose(): void {
    this.grace.dispose();
    this.playmats.clear();
  }

  /** Puts a connection on a seat and returns the one it replaces, if any. */
  attach(seat: number, peer: Peer): Peer | undefined {
    const previous = this.peers.get(seat);
    this.peers.set(seat, peer);
    return previous;
  }

  /** Removes the connection if it still holds the seat; false when it was already replaced. */
  detach(seat: number, peer: Peer): boolean {
    if (this.peers.get(seat) !== peer) return false;
    this.peers.delete(seat);
    return true;
  }

  /**
   * Gives every connected seat what the game queued for it (log lines, errors), then its own view.
   * A seat is only ever sent viewFor(its own seat). `skip` leaves one connection out (a joiner
   * that has just been sent its own seat and state). Every change to a room ends here, so this is
   * also where the seat countdowns are brought up to date.
   */
  broadcast(skip?: Peer): void {
    this.grace.sync(this.game.seatStatus(), this.game.started);
    for (const [seat, peer] of this.peers) {
      if (peer === skip) continue;
      for (const msg of this.game.takeMessages(seat)) peer.send(msg);
      this.sendState(seat, peer);
    }
  }

  /**
   * Sends the seat's view unless this connection already has exactly that view. So a refused or
   * no-op message costs nobody a full update: the sender gets its error, everyone else nothing.
   */
  sendState(seat: number, peer: Peer): void {
    const msg: ServerMsg = { t: 'state', view: this.game.viewFor(seat) };
    const digest = createHash('sha256').update(JSON.stringify(msg)).digest('base64');
    if (this.sentState.get(peer) === digest) return;
    this.sentState.set(peer, digest);
    peer.send(msg);
  }
}

export interface RegistryOptions {
  /** How long a room with a started game and nobody connected lives before it is deleted. */
  ttlMs: number;
  /** The same for a room that never started (a lobby): much shorter, since nothing is lost. */
  unstartedTtlMs: number;
  /**
   * The same for a started game with one seat: a solo game, or one opened only to hold a room.
   * Default ttlMs.
   */
  soloTtlMs?: number;
  /** Clock for telling which empty game has been empty longest. Default Date.now. */
  now?: () => number;
  maxRooms: number;
  /** How long a disconnected seat is held in a room with no game running. */
  seatGraceMs: number;
  makeGame: () => Game;
  /** Shared by every room; default: one of the default size per room. */
  playmatBudget?: PlaymatBudget;
  /** Default: the real timers. */
  timers?: Timers;
}

const MAX_TIMER_MS = 2 ** 31 - 1;

export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();
  private disposed = false;
  private readonly timers: Timers;

  constructor(private readonly opts: RegistryOptions) {
    this.timers = opts.timers ?? realTimers;
  }

  get size(): number {
    return this.rooms.size;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  /** Rooms with no connected seat. */
  get emptyCount(): number {
    let n = 0;
    for (const room of this.rooms.values()) if (room.connected === 0) n += 1;
    return n;
  }

  /**
   * A fresh room under this code. At the room limit it first evicts one room that nobody is
   * connected to (see evictOne); null when every room has someone connected.
   */
  create(code: string): Room | null {
    if (this.rooms.size >= this.opts.maxRooms && !this.evictOne()) return null;
    const room = new Room(code, this.opts.makeGame(), this.opts.seatGraceMs, this.opts.playmatBudget, this.timers);
    this.rooms.set(code, room);
    return room;
  }

  /** Drops a room now (a join to a brand-new room failed). */
  discard(room: Room): void {
    this.cancelIdle(room);
    room.dispose();
    if (this.rooms.get(room.code) === room) this.rooms.delete(room.code);
  }

  /** A connection arrived: the room is in use again. */
  activate(room: Room): void {
    this.cancelIdle(room);
  }

  /** A connection left. If nobody is connected any more, the room starts its countdown. */
  release(room: Room): void {
    if (this.disposed || room.connected > 0) return;
    // Nobody is left to see the pictures; whoever comes back sends their own again.
    room.playmats.clear();
    this.cancelIdle(room);
    room.emptySince = (this.opts.now ?? Date.now)();
    const ttlMs = !room.started ? this.opts.unstartedTtlMs : room.seats <= 1 ? (this.opts.soloTtlMs ?? this.opts.ttlMs) : this.opts.ttlMs;
    room.idleTimer = this.timers.setTimeout(() => {
      room.idleTimer = undefined;
      if (room.connected === 0 && this.rooms.get(room.code) === room) this.discard(room);
    }, Math.min(ttlMs, MAX_TIMER_MS));
  }

  /** Stops every countdown (server shutdown). */
  dispose(): void {
    this.disposed = true;
    for (const room of this.rooms.values()) {
      this.cancelIdle(room);
      room.dispose();
    }
  }

  /**
   * Makes space at the limit with a room nobody is connected to: the oldest empty lobby (by
   * creation), else an empty one-seat game, else any empty game; of games, the one empty longest.
   * False when every room has someone connected.
   */
  private evictOne(): boolean {
    let victim: Room | undefined;
    let victimRank = Infinity;
    // A Map iterates in insertion order, which is creation order.
    for (const room of this.rooms.values()) {
      if (room.connected > 0) continue;
      const rank = !room.started ? 0 : room.seats <= 1 ? 1 : 2;
      if (rank === 0) {
        victim = room;
        break;
      }
      if (rank < victimRank || (rank === victimRank && room.emptySince < victim!.emptySince)) {
        victim = room;
        victimRank = rank;
      }
    }
    if (!victim) return false;
    this.discard(victim);
    return true;
  }

  private cancelIdle(room: Room): void {
    this.timers.clearTimeout(room.idleTimer);
    room.idleTimer = undefined;
  }
}
