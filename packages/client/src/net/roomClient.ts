// One player's time in a room, without any drawing: the latest view, server errors, and making sure
// the seat has the chosen deck. The deck travels as card names, set codes and collector numbers
// only, and only while the game has not started, so rejoining can never disturb a game.
import type { CardRef, ClientMsg, PlayerView, ServerMsg } from '@proxytable/shared';
import { emitServerMessage } from './serverBus.js';
import type { Connection, ConnectionStatus } from './connection.js';
import type { SeatStore } from './seatStore.js';

/** What the `deck` message carries. */
export interface DeckChoice {
  cards: CardRef[];
  commanders: CardRef[];
}

export interface RoomClient {
  readonly room: string;
  /** The last state from the server; null until the first one. */
  readonly view: PlayerView | null;
  readonly status: ConnectionStatus;
  /** False (and reported through `onError`) when there is no connection to send it on. */
  send(m: ClientMsg): boolean;
  /** Changes deck: sent now if the lobby is open, otherwise on the next lobby state. */
  setDeck(deck: DeckChoice): void;
  /** A new view or connection status. */
  onChange(cb: () => void): () => void;
  onError(cb: (text: string) => void): () => void;
  retry(): void;
  /** Ends the visit. Before the game starts this gives the seat up; in a game it is kept. */
  leave(): void;
}

export function createRoomClient(
  conn: Connection,
  initialDeck: DeckChoice | null,
  /** Where the seat key is forgotten once the seat has been given up. */
  seats?: Pick<SeatStore, 'forgetSeatKey'>,
): RoomClient {
  const changeListeners = new Set<() => void>();
  const errorListeners = new Set<(text: string) => void>();
  let view: PlayerView | null = null;
  let deck = initialDeck;
  /** A choice the server has not been given yet. */
  let unsent = initialDeck !== null;
  /** Whether the deck went out since this connection was seated (so a refusal is not repeated). */
  let offered = false;

  const changed = (): void => {
    for (const cb of [...changeListeners]) cb();
  };
  const failed = (text: string): void => {
    for (const cb of [...errorListeners]) cb(text);
  };

  function offerDeck(): void {
    if (!deck || !view || view.started) return;
    const me = view.players.find((p) => p.seat === view!.seat);
    // Without a new choice, only a seat that lost its deck (a restarted server) is given it again.
    if (!unsent && (offered || me?.hasDeck)) return;
    if (conn.send({ t: 'deck', cards: deck.cards, commanders: deck.commanders })) {
      unsent = false;
      offered = true;
    }
  }

  const offMessage = conn.onMessage((message: ServerMsg) => {
    if (message.t === 'seat') offered = false;
    else if (message.t === 'error') failed(message.text);
    else if (message.t === 'state') {
      view = message.view;
      offerDeck();
      changed();
    }
    emitServerMessage(message, (m) => conn.send(m));
  });
  const offStatus = conn.onStatus(changed);

  return {
    room: conn.room,
    get view() {
      return view;
    },
    get status() {
      return conn.status;
    },
    send(m) {
      const sent = conn.send(m);
      if (!sent) failed('Not connected, so that was not sent. Try again once you are reconnected.');
      return sent;
    },
    setDeck(next) {
      deck = next;
      unsent = true;
      offerDeck();
    },
    onChange(cb) {
      changeListeners.add(cb);
      return () => void changeListeners.delete(cb);
    },
    onError(cb) {
      errorListeners.add(cb);
      return () => void errorListeners.delete(cb);
    },
    retry: () => conn.retry(),
    leave() {
      // Without a state or a connection the seat cannot be given up here; the server frees an
      // abandoned lobby seat by itself, and the kept key gets it back if the player is quick.
      if (view && !view.started && conn.send({ t: 'leave' })) seats?.forgetSeatKey(conn.room);
      offMessage();
      offStatus();
      changeListeners.clear();
      errorListeners.clear();
      conn.close();
    },
  };
}
