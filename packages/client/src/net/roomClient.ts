// One player's time in a room, without any drawing: the latest view, server errors, and making sure
// the seat has the chosen deck. The deck travels as card names, set codes and collector numbers
// only, and only while the game has not started, so rejoining can never disturb a game.
import type { CardRef, ClientMsg, PlayerView, ServerMsg } from '@proxytable/shared';
import { emitServerMessage, noteSend } from './serverBus.js';
import type { Connection, ConnectionStatus } from './connection.js';
import type { SeatStore } from './seatStore.js';

/** What the `deck` message carries. */
export interface DeckChoice {
  cards: CardRef[];
  commanders: CardRef[];
}

/** How long a leaving player's connection waits for the server to confirm the seat was freed. */
const LEAVE_WAIT_MS = 3000;

export interface RoomClient {
  readonly room: string;
  /** The last state from the server; null until the first one. */
  readonly view: PlayerView | null;
  readonly status: ConnectionStatus;
  /** Something the player should be told that is not an error, such as a lost seat; null when there is none. */
  readonly notice: string | null;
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
  /** Where the seat key is forgotten once the server has confirmed the seat was given up. */
  seats?: Pick<SeatStore, 'seatKey' | 'forgetSeatKey'>,
): RoomClient {
  const changeListeners = new Set<() => void>();
  const errorListeners = new Set<(text: string) => void>();
  let view: PlayerView | null = null;
  let deck = initialDeck;
  /** A choice the server has not been given yet. */
  let unsent = initialDeck !== null;
  /** Whether the deck went out since this connection was seated (so a refusal is not repeated). */
  let offered = false;
  let notice: string | null = null;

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
    if (message.t === 'seat') {
      offered = false;
      if (conn.replacedSeat) {
        // The server did not know our seat key: it restarted (or dropped the room). What we last saw is gone.
        view = null;
        notice = `The host restarted, so the old game is gone. You are in a new game in room ${conn.room}.`;
        changed();
      }
    } else if (message.t === 'error') failed(message.text);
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
    get notice() {
      return notice;
    },
    send(m) {
      const sent = conn.send(m);
      noteSend(sent);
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
      offMessage();
      offStatus();
      changeListeners.clear();
      errorListeners.clear();
      // Without a state or a connection the seat cannot be given up here; the server frees an
      // abandoned lobby seat by itself, and the kept key gets it back if the player is quick.
      if (!view || view.started || !conn.send({ t: 'leave' })) return conn.close();
      // The server frees the seat and then closes the socket with 1000. Only that proves the seat is
      // gone, so only then is the key forgotten; if the word never comes the key stays.
      const room = conn.room;
      const key = seats?.seatKey(room);
      let done = false;
      const finish = (confirmed: boolean): void => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        offLeaving();
        conn.close();
        // A quick rejoin may have stored a newer key meanwhile: that one is not ours to forget.
        if (confirmed && seats?.seatKey(room) === key) seats?.forgetSeatKey(room);
      };
      const offLeaving = conn.onStatus((status) => {
        if (status.state === 'waiting') finish(status.code === 1000);
        else if (status.state === 'refused' || status.state === 'taken-over' || status.state === 'closed') finish(false);
      });
      const timer = setTimeout(() => finish(false), LEAVE_WAIT_MS);
    },
  };
}
