// A rules room run in the page: the server's own Game and rules host, with the room's fan-out (each
// seat's queued messages, then its state and standing rules messages when they changed). The demo's
// rules table plays against it, and the client tests use it as a real server without sockets.
// Imported only by demo mode and tests, which production builds drop. Keep the imported server
// files free of Node APIs.
import type { AnyServerMsg, ClientMsg, GameSettings } from '@proxytable/shared';
import { Game } from '../../../server/src/game.js';
import { RulesRoom } from '../../../server/src/game/rules/host.js';
import type { Connection, ConnectionStatus } from '../net/connection.js';
import { isRulesMessage, type ClientOut, type ServerIn } from '../net/rulesTypes.js';

type Listener = (m: ServerIn) => void;

interface Peer {
  seat: number | null;
  listeners: Set<Listener>;
  /** The last of each standing message sent, as JSON, so an unchanged one is not sent again. */
  sent: Map<string, string>;
  open: boolean;
  /** Its seat (or spectator) message went out: a socket gets nothing before it. */
  ready: boolean;
}

/** A small seeded generator, so a test's game is the same every run. */
export function seededRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
}

export class LocalRulesRoom {
  readonly game: Game;
  private readonly peers: Peer[] = [];
  private keys = 0;

  constructor(options: { rng?: () => number; settings?: Partial<GameSettings> } = {}) {
    this.game = new Game({
      rng: options.rng ?? seededRng(1),
      ...(options.settings ? { settings: options.settings } : {}),
      newSeatKey: () => 'local-' + ++this.keys,
      mode: 'rules',
      rulesHost: (g) => new RulesRoom(g),
    });
  }

  /** Seats a player (or a spectator) and returns their connection, already joined. */
  connect(name: string, options: { spectate?: boolean; seatKey?: string } = {}): Connection & { seat: number | null; drop(): void } {
    const peer: Peer = { seat: null, listeners: new Set(), sent: new Map(), open: true, ready: false };
    let status: ConnectionStatus = { state: 'joined' };
    const statusListeners = new Set<(s: ConnectionStatus) => void>();
    const room = this;
    const conn = {
      room: 'LOCL',
      name,
      spectator: options.spectate === true,
      replacedSeat: false,
      get status() {
        return status;
      },
      get seat() {
        return peer.seat;
      },
      send(m: ClientOut): boolean {
        if (!peer.open) return false;
        room.receive(peer, m);
        return true;
      },
      onMessage(cb: (m: never) => void) {
        const each: Listener = (m) => {
          if (!isRulesMessage(m)) (cb as (m: ServerIn) => void)(m);
        };
        peer.listeners.add(each);
        return () => void peer.listeners.delete(each);
      },
      onAnyMessage(cb: Listener) {
        peer.listeners.add(cb);
        return () => void peer.listeners.delete(cb);
      },
      onStatus(cb: (s: ConnectionStatus) => void) {
        statusListeners.add(cb);
        return () => void statusListeners.delete(cb);
      },
      retry() {},
      close() {
        conn.drop();
      },
      /** The connection is lost: the seat shows as disconnected. */
      drop() {
        if (!peer.open) return;
        peer.open = false;
        status = { state: 'closed' };
        for (const cb of statusListeners) cb(status);
        if (peer.seat !== null) room.game.disconnect(peer.seat);
        room.peers.splice(room.peers.indexOf(peer), 1);
        room.broadcast();
      },
    };
    this.peers.push(peer);
    if (options.spectate) {
      queueMicrotask(() => {
        peer.ready = true;
        this.deliver(peer, { t: 'spectator' });
        this.sendState(peer);
      });
    } else {
      const joined = this.game.join(name, options.seatKey);
      if ('error' in joined) throw new Error(joined.error);
      peer.seat = joined.seat;
      queueMicrotask(() => {
        peer.ready = true;
        this.deliver(peer, { t: 'seat', seatKey: joined.seatKey, seat: joined.seat });
        this.broadcast();
      });
    }
    return conn as unknown as Connection & { seat: number | null; drop(): void };
  }

  /** A message from a seat (as the server's transport would pass it on). */
  send(seat: number, m: ClientOut): void {
    const peer = this.peers.find((p) => p.seat === seat);
    if (peer) this.receive(peer, m);
    else {
      this.game.applyMessage(seat, m as ClientMsg);
      this.broadcast();
    }
  }

  /** As over a socket, a message arrives after the current code finishes, in order. */
  private receive(peer: Peer, m: ClientOut): void {
    const copy = JSON.parse(JSON.stringify(m)) as ClientOut;
    queueMicrotask(() => {
      if (this.peers.includes(peer)) this.apply(peer, copy);
    });
  }

  private apply(peer: Peer, m: ClientOut): void {
    if (peer.seat === null) {
      if (m.t !== 'leave' && m.t !== 'playmat' && m.t !== 'back') this.deliver(peer, { t: 'error', text: 'Spectators can only watch.' });
      return;
    }
    if (m.t === 'playmat' || m.t === 'back' || m.t === 'leave') return;
    this.game.applyMessage(peer.seat, m as ClientMsg);
    this.broadcast();
  }

  private deliver(peer: Peer, m: AnyServerMsg): void {
    // Through JSON, as over a socket: nobody shares objects with the room.
    const copy = JSON.parse(JSON.stringify(m)) as ServerIn;
    for (const cb of [...peer.listeners]) cb(copy);
  }

  private sendIfChanged(peer: Peer, m: AnyServerMsg): void {
    const json = JSON.stringify(m);
    if (peer.sent.get(m.t) === json) return;
    peer.sent.set(m.t, json);
    this.deliver(peer, m);
  }

  private sendState(peer: Peer): void {
    const seat = peer.seat;
    this.sendIfChanged(peer, { t: 'state', view: seat === null ? this.game.spectatorView() : this.game.viewFor(seat) });
    for (const m of this.game.standing(seat)) this.sendIfChanged(peer, m);
  }

  /** What every connection is owed now, in the server's order. */
  broadcast(): void {
    for (const peer of [...this.peers]) {
      if (peer.seat === null || !peer.ready) continue;
      for (const m of this.game.takeAllMessages(peer.seat)) this.deliver(peer, m);
      this.sendState(peer);
    }
    const watched = this.game.takeSpectatorMessages();
    for (const peer of this.peers) {
      if (peer.seat !== null || !peer.ready) continue;
      for (const m of watched) this.deliver(peer, m);
      this.sendState(peer);
    }
  }
}
