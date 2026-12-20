// Authoritative, in-memory game state for one room. Pure state machine: no networking, no Node-only
// APIs. The transport (Task 8) calls join / applyMessage / disconnect, then sends viewFor(seat) to
// every seat plus whatever takeMessages(seat) returns. The rules live in game/, one module per part,
// as functions taking the game's state first; this class holds that state and routes each message.
import type { ClientMsg, GameSettings, PlayerView, ServerMsg } from '@proxytable/shared';
import { LIMITS } from '@proxytable/shared';
import { libraryHandlers } from './game/library.js';
import { lobbyHandlers } from './game/lobby.js';
import { moveHandlers } from './game/moves.js';
import { disconnect, error, join, log, name, removeSeat, takeMessages, type JoinResult } from './game/seats.js';
import { randomInt, Refused, type GameState, type Handler } from './game/state.js';
import { turnHandlers } from './game/turns.js';
import { FINAL, undoHandlers } from './game/undo.js';
import { viewFor } from './game/view.js';
import { initialSettings } from './settings.js';
import * as v from './validate.js';

export type { JoinResult } from './game/seats.js';

export interface GameOptions {
  /** Uniform [0, 1) source for shuffles, dice and first-player choice. */
  rng: () => number;
  settings?: Partial<GameSettings>;
  /** Seat key generator; defaults to crypto.randomUUID(). Tests inject a deterministic one. */
  newSeatKey?: () => string;
}

/** Messages a seat may send in the lobby as well as in the game. */
type AnytimeMsg = 'chat' | 'die' | 'undo' | 'join' | 'deck' | 'start' | 'settings';
/** Answered by the transport (server.ts); one that reaches the game is an unknown message. */
type TransportMsg = 'leave' | 'playmat';
type InGameMsg = Exclude<ClientMsg['t'], AnytimeMsg | TransportMsg>;

// Every message type has a handler in one of these two tables, or the file does not compile.

const ANYTIME: Record<AnytimeMsg, Handler> = {
  chat(g, seat, m) {
    const text = v.cleanText(m.text, 1, LIMITS.maxChat);
    if (text === null) throw new Refused('Chat text must be 1 to 500 characters.');
    log(g, `${name(g, seat)}: ${text}`);
    return false;
  },
  die(g, seat, m) {
    if (!v.intIn(m.sides, LIMITS.minDieSides, LIMITS.maxDieSides)) throw new Refused('A die needs 2 to 1000 sides.');
    const roll = 1 + randomInt(g, m.sides);
    log(
      g,
      m.sides === 2
        ? `${name(g, seat)} flips a coin: ${roll === 1 ? 'heads' : 'tails'}`
        : `${name(g, seat)} rolls a d${m.sides}: ${roll}`,
    );
    return false;
  },
  undo: undoHandlers.undo,
  join() {
    throw new Refused('Already seated.');
  },
  deck: lobbyHandlers.deck,
  start: lobbyHandlers.start,
  settings: lobbyHandlers.settings,
};

/** Messages refused until the game has started. */
const IN_GAME: Record<InGameMsg, Handler> = {
  draw: libraryHandlers.draw,
  mulligan: libraryHandlers.mulligan,
  shuffle: libraryHandlers.shuffle,
  move: moveHandlers.move,
  look: libraryHandlers.look,
  closeLook: libraryHandlers.closeLook,
  mill: libraryHandlers.mill,
  reveal: libraryHandlers.reveal,
  hideRevealed: libraryHandlers.hideRevealed,
  tap: moveHandlers.tap,
  faceDown: moveHandlers.faceDown,
  transform: moveHandlers.transform,
  life: moveHandlers.life,
  counter: moveHandlers.counter,
  token: moveHandlers.token,
  phase: turnHandlers.phase,
  attack: turnHandlers.attack,
  passTurn: turnHandlers.passTurn,
};

export class Game {
  /** Everything the game holds (game/state.ts); the modules under game/ act on it. */
  private readonly g: GameState;

  constructor(opts: GameOptions) {
    this.g = {
      rng: opts.rng,
      chosen: initialSettings(opts.settings),
      newSeatKey: opts.newSeatKey ?? (() => globalThis.crypto.randomUUID()),
      table: { started: false, turn: null, drewThisTurn: false, players: [] },
      seats: [],
      logLines: [],
      outbox: new Map(),
      undoSlot: null,
      issued: new Set(),
      showedHidden: false,
    };
  }

  // ---- seats -------------------------------------------------------------------------------

  /** Seats a player by seat key, or else by name (game/seats.ts). */
  join(name: string, seatKey?: string): JoinResult {
    return join(this.g, name, seatKey);
  }

  /** The seat stays reserved and its state kept; views show connected: false. */
  disconnect(seat: number): void {
    disconnect(this.g, seat);
  }

  /** Frees a seat in the lobby; the seats after it move down by one (game/seats.ts). */
  removeSeat(seat: number): boolean {
    return removeSeat(this.g, seat);
  }

  get started(): boolean {
    return this.g.table.started;
  }

  /** The seat this key belongs to, or -1. */
  seatOfKey(seatKey: string): number {
    return this.g.seats.findIndex((s) => s.seatKey === seatKey);
  }

  seatStatus(): { seatKey: string; connected: boolean }[] {
    return this.g.seats.map(({ seatKey, connected }) => ({ seatKey, connected }));
  }

  /** Log lines and errors queued for this seat since the last call (empty while disconnected). */
  takeMessages(seat: number): ServerMsg[] {
    return takeMessages(this.g, seat);
  }

  // ---- messages ----------------------------------------------------------------------------

  /** Never throws. A refused or malformed message queues an error for the seat and changes nothing. */
  applyMessage(seat: number, msg: ClientMsg): void {
    if (!this.g.seats[seat]) return;
    const raw: unknown = msg;
    if (!v.isObject(raw) || typeof raw.t !== 'string') return error(this.g, seat, 'Malformed message.');
    const before = structuredClone(this.g.table);
    this.g.showedHidden = false;
    try {
      const acted = this.dispatch(seat, raw);
      if (acted) this.g.undoSlot = FINAL.has(raw.t) || this.g.showedHidden ? null : { seat, table: before };
    } catch (e) {
      this.g.table = before;
      error(this.g, seat, e instanceof Refused ? e.message : 'That action could not be applied.');
    }
  }

  /** Returns true when the table changed (an undoable action), false for chat/dice/undo. */
  private dispatch(seat: number, m: Record<string, unknown>): boolean {
    const t = m.t as string;
    if (Object.hasOwn(ANYTIME, t)) return ANYTIME[t as AnytimeMsg](this.g, seat, m);
    if (!this.g.table.started) throw new Refused('The game has not started yet.');
    if (Object.hasOwn(IN_GAME, t)) return IN_GAME[t as InGameMsg](this.g, seat, m);
    throw new Refused('Unknown message.');
  }

  // ---- views -------------------------------------------------------------------------------

  /** What one seat may see (game/view.ts). An unknown seat gets the public view with no hand. */
  viewFor(seat: number): PlayerView {
    return viewFor(this.g, seat);
  }
}
