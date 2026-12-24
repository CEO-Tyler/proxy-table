// Each seat's card back for the length of a room. Like the playmats it is no part of the game: the
// player's app sends it after every join, and only that it is a card back is checked.
import { itemEntry, type ServerMsg } from '@proxytable/shared';
import { closeGap } from './seatShift.js';

interface Listener {
  send(message: ServerMsg): void;
}

export class RoomBacks {
  private readonly backs = new Map<number, string>();

  constructor(
    private readonly peers: ReadonlyMap<number, unknown>,
    private readonly spectators: ReadonlySet<unknown>,
  ) {}

  /** A `back` message from the player in `seat`: told to all, and the sender hears everyone's. */
  receive(seat: number, peer: unknown, m: Record<string, unknown>): void {
    const id = typeof m.id === 'string' && itemEntry(m.id)?.category === 'back' ? m.id : null;
    if (id) this.backs.set(seat, id);
    else this.backs.delete(seat);
    this.tell({ t: 'seatBack', seat, id }, peer);
    this.welcome(peer);
  }

  /** Everything known, to someone who has just arrived. */
  welcome(peer: unknown): void {
    for (const [seat, id] of this.backs) (peer as Listener).send({ t: 'seatBack', seat, id });
  }

  /** `seat` was freed: its back goes and the later ones move down, here and on every screen. */
  removeSeat(seat: number): void {
    closeGap(this.backs, seat);
    this.tell({ t: 'seatBack', seat, id: null, removed: true });
  }

  private tell(msg: ServerMsg, except?: unknown): void {
    for (const peer of [...this.peers.values(), ...this.spectators]) if (peer !== except) (peer as Listener).send(msg);
  }
}
