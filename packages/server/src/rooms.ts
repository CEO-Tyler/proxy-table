// Room registry: one Game per 4-letter code, the live connection of each seat, and the idle clock
// that deletes a room nobody has been connected to for a while. No sockets here: a Peer is
// anything that can be sent a ServerMsg.
import type { ServerMsg } from '@proxytable/shared';
import type { Game } from './game.js';

export interface Peer {
  send(msg: ServerMsg): void;
  /** A newer connection took this one's seat: tell it, forget the seat, and close it. */
  evict(): void;
}

export class Room {
  /** seat -> its live connection. A seat with no entry is disconnected. */
  private readonly peers = new Map<number, Peer>();
  idleTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    readonly code: string,
    readonly game: Game,
  ) {}

  get connected(): number {
    return this.peers.size;
  }

  /** The game has been started (and not undone back to the lobby). */
  get started(): boolean {
    return this.game.viewFor(-1).started;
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
   * that has just been sent its own seat and state).
   */
  broadcast(skip?: Peer): void {
    for (const [seat, peer] of this.peers) {
      if (peer === skip) continue;
      for (const msg of this.game.takeMessages(seat)) peer.send(msg);
      peer.send({ t: 'state', view: this.game.viewFor(seat) });
    }
  }
}

export interface RegistryOptions {
  /** How long a room with a started game and nobody connected lives before it is deleted. */
  ttlMs: number;
  /** The same for a room that never started (a lobby): much shorter, since nothing is lost. */
  unstartedTtlMs: number;
  maxRooms: number;
  makeGame: () => Game;
}

const MAX_TIMER_MS = 2 ** 31 - 1;

export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();
  private disposed = false;

  constructor(private readonly opts: RegistryOptions) {}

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
   * A fresh room under this code. At the room limit it first evicts the oldest (by creation) room
   * that is empty and unstarted; null when there is no such room to make space with.
   */
  create(code: string): Room | null {
    if (this.rooms.size >= this.opts.maxRooms && !this.evictOldestEmptyLobby()) return null;
    const room = new Room(code, this.opts.makeGame());
    this.rooms.set(code, room);
    return room;
  }

  /** Drops a room now (a join to a brand-new room failed). */
  discard(room: Room): void {
    this.cancelIdle(room);
    if (this.rooms.get(room.code) === room) this.rooms.delete(room.code);
  }

  /** A connection arrived: the room is in use again. */
  activate(room: Room): void {
    this.cancelIdle(room);
  }

  /** A connection left. If nobody is connected any more, the room starts its countdown. */
  release(room: Room): void {
    if (this.disposed || room.connected > 0) return;
    this.cancelIdle(room);
    const ttlMs = room.started ? this.opts.ttlMs : this.opts.unstartedTtlMs;
    room.idleTimer = setTimeout(() => {
      room.idleTimer = undefined;
      if (room.connected === 0 && this.rooms.get(room.code) === room) this.rooms.delete(room.code);
    }, Math.min(ttlMs, MAX_TIMER_MS));
    room.idleTimer.unref();
  }

  /** Stops every countdown (server shutdown). */
  dispose(): void {
    this.disposed = true;
    for (const room of this.rooms.values()) this.cancelIdle(room);
  }

  private evictOldestEmptyLobby(): boolean {
    // A Map iterates in insertion order, which is creation order.
    for (const room of this.rooms.values()) {
      if (room.connected === 0 && !room.started) {
        this.discard(room);
        return true;
      }
    }
    return false;
  }

  private cancelIdle(room: Room): void {
    if (room.idleTimer) clearTimeout(room.idleTimer);
    room.idleTimer = undefined;
  }
}
