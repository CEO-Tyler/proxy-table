// Authoritative, in-memory game state for one room. Pure state machine: no networking, no Node-only
// APIs. The transport (Task 8) calls join / applyMessage / disconnect, then sends viewFor(seat) to
// every seat plus whatever takeMessages(seat) returns.
import type {
  CardRef,
  ClientMsg,
  GameSettings,
  Phase,
  PlayerView,
  ServerMsg,
} from '@proxytable/shared';
import { LIMITS, PHASES } from '@proxytable/shared';
import { declareAttack } from './attack.js';
import { changeSettings, initialSettings } from './settings.js';
import * as v from './validate.js';
import { newCard } from './game/cards.js';
import { moveHandlers } from './game/moves.js';
import { draw, drawQuiet, HAND_SIZE, libraryHandlers, shuffleLibrary } from './game/library.js';
import { broadcastCue, disconnect, error, join, log, name, removeSeat, takeMessages, type JoinResult } from './game/seats.js';
import { viewFor } from './game/view.js';
import { currentTurn, emptyZones, player, randomInt, Refused, settings, type GameState } from './game/state.js';

export type { JoinResult } from './game/seats.js';

export interface GameOptions {
  /** Uniform [0, 1) source for shuffles, dice and first-player choice. */
  rng: () => number;
  settings?: Partial<GameSettings>;
  /** Seat key generator; defaults to crypto.randomUUID(). Tests inject a deterministic one. */
  newSeatKey?: () => string;
}

/**
 * Actions nothing can be undone past: undoing them would roll the dice again, or take back cards
 * a player has already seen. Any action that shows hidden cards to anyone (a draw, a look, a mill,
 * a reveal, a pass or phase change that draws) is final in the same way: see `showedHidden`.
 */
const FINAL = new Set(['start', 'mulligan', 'shuffle']);

const DRAW_INDEX = PHASES.indexOf('Draw');

/** The library a deck starts with: a commander also listed among the cards leaves it. */
function libraryOf(deck: { cards: CardRef[]; commanders: CardRef[] }): CardRef[] {
  const library = [...deck.cards];
  for (const c of deck.commanders) {
    // Exact printing first, else by name.
    let i = library.findIndex((x) => x.name === c.name && x.set === c.set && x.num === c.num);
    if (i < 0) i = library.findIndex((x) => x.name === c.name);
    if (i < 0) i = library.findIndex((x) => x.name.trim() === c.name.trim());
    if (i >= 0) library.splice(i, 1);
  }
  return library;
}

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
    switch (m.t) {
      case 'chat': {
        const text = v.cleanText(m.text, 1, LIMITS.maxChat);
        if (text === null) throw new Refused('Chat text must be 1 to 500 characters.');
        log(this.g, `${name(this.g, seat)}: ${text}`);
        return false;
      }
      case 'die': {
        if (!v.intIn(m.sides, LIMITS.minDieSides, LIMITS.maxDieSides)) throw new Refused('A die needs 2 to 1000 sides.');
        const roll = 1 + randomInt(this.g, m.sides);
        log(
          this.g,
          m.sides === 2
            ? `${name(this.g, seat)} flips a coin: ${roll === 1 ? 'heads' : 'tails'}`
            : `${name(this.g, seat)} rolls a d${m.sides}: ${roll}`,
        );
        return false;
      }
      case 'undo':
        this.undo(seat);
        return false;
      case 'join':
        throw new Refused('Already seated.');
      case 'deck':
        this.setDeck(seat, m);
        return true;
      case 'start':
        this.start();
        return true;
      case 'settings':
        this.changeSettings(seat, m);
        return false;
    }

    if (!this.g.table.started) throw new Refused('The game has not started yet.');
    switch (m.t) {
      case 'draw':
        return libraryHandlers.draw(this.g, seat, m);
      case 'mulligan':
        return libraryHandlers.mulligan(this.g, seat);
      case 'shuffle':
        return libraryHandlers.shuffle(this.g, seat);
      case 'move':
        return moveHandlers.move(this.g, seat, m);
      case 'look':
        return libraryHandlers.look(this.g, seat, m);
      case 'closeLook':
        return libraryHandlers.closeLook(this.g, seat);
      case 'mill':
        return libraryHandlers.mill(this.g, seat, m);
      case 'reveal':
        return libraryHandlers.reveal(this.g, seat, m);
      case 'hideRevealed':
        return libraryHandlers.hideRevealed(this.g, seat);
      case 'tap':
        return moveHandlers.tap(this.g, seat, m);
      case 'faceDown':
        return moveHandlers.faceDown(this.g, seat, m);
      case 'transform':
        return moveHandlers.transform(this.g, seat, m);
      case 'life':
        return moveHandlers.life(this.g, seat, m);
      case 'counter':
        return moveHandlers.counter(this.g, seat, m);
      case 'token':
        return moveHandlers.token(this.g, seat, m);
      case 'phase': {
        const target = v.phase(m.phase);
        if (!target) throw new Refused('Unknown phase.');
        if (currentTurn(this.g).activeSeat !== seat) throw new Refused('Only the active player changes the phase.');
        this.enterPhase(target);
        log(this.g, `${name(this.g, seat)} moves to ${target}`);
        return true;
      }
      case 'attack': {
        const result = declareAttack(seat, m.seat, currentTurn(this.g).activeSeat, this.g.seats.length);
        if ('refused' in result) throw new Refused(result.refused);
        log(this.g, `${name(this.g, seat)} declares an attack on ${name(this.g, result.to)}`);
        broadcastCue(this.g, { t: 'cue', cue: 'attack', from: seat, to: result.to });
        return false;
      }
      case 'passTurn':
        this.passTurn(seat);
        return true;
      default:
        throw new Refused('Unknown message.');
    }
  }

  // ---- lobby -------------------------------------------------------------------------------

  private setDeck(seat: number, m: Record<string, unknown>): void {
    if (this.g.table.started) throw new Refused('Decks can only be changed in the lobby.');
    const cards = v.cardRefs(m.cards, LIMITS.maxDeckSize);
    const commanders = v.cardRefs(m.commanders, LIMITS.maxCommanders);
    if (!cards || !commanders) throw new Refused('Malformed deck.');
    // As start() builds it: a commander listed among the cards is one card, not two.
    if (libraryOf({ cards, commanders }).length + commanders.length > LIMITS.maxDeckSize) {
      throw new Refused('A deck holds at most 400 cards.');
    }
    player(this.g, seat).deck = { cards, commanders };
    const cmdr = commanders.length ? `; commander: ${commanders.map((c) => c.name).join(', ')}` : '';
    log(this.g, `${name(this.g, seat)} chose a deck (${cards.length} cards${cmdr})`);
  }

  private changeSettings(seat: number, m: Record<string, unknown>): void {
    if (this.g.table.started) throw new Refused('Settings can only be changed before the game starts.');
    const result = changeSettings(this.g.chosen, m, this.g.seats.length);
    if (!result) throw new Refused('Malformed settings.');
    this.g.chosen = result.chosen;
    for (const p of this.g.table.players) p.life = this.g.chosen.startingLife;
    if (result.notes.length > 0) log(this.g, `${name(this.g, seat)} changed the settings: ${result.notes.join(', ')}`);
  }

  /** Every seated player must have sent a deck. */
  private start(): void {
    if (this.g.table.started) throw new Refused('The game has already started.');
    const waiting = this.g.seats.filter((_, i) => !this.g.table.players[i]?.deck).map((s) => s.name);
    if (waiting.length) throw new Refused(`Waiting for decks from: ${waiting.join(', ')}`);
    this.g.table.players.forEach((p, seat) => {
      const deck = p.deck!;
      p.zones = emptyZones();
      p.zones.library = libraryOf(deck).map((ref) => newCard(this.g, ref, seat));
      p.zones.command = deck.commanders.map((ref) => newCard(this.g, ref, seat, { commander: true }));
      p.life = settings(this.g).startingLife;
      p.counters = {};
      p.mulligans = 0;
      p.owedBottom = 0;
      p.looking = [];
      p.revealed = [];
      shuffleLibrary(this.g, p);
      drawQuiet(this.g, p, HAND_SIZE);
    });
    const first = randomInt(this.g, this.g.table.players.length);
    this.g.table.started = true;
    this.g.table.turn = { activeSeat: first, phase: 'Untap', number: 1 };
    this.g.table.drewThisTurn = false;
    log(this.g, `The game starts. ${name(this.g, first)} goes first.`);
  }

  // ---- turn flow ---------------------------------------------------------------------------

  /**
   * Active player only; any seat may pass for a disconnected active player. The next player
   * untaps (autoUntap), draws (autoDraw), and lands in Main1.
   */
  private passTurn(seat: number): void {
    const turn = currentTurn(this.g);
    if (turn.activeSeat !== seat && this.g.seats[turn.activeSeat]?.connected !== false) {
      throw new Refused('Only the active player can pass the turn.');
    }
    const next = (turn.activeSeat + 1) % this.g.table.players.length;
    this.g.table.turn = { activeSeat: next, phase: 'Untap', number: turn.number + 1 };
    this.g.table.drewThisTurn = false;
    if (settings(this.g).autoUntap) for (const c of player(this.g, next).zones.battlefield) c.tapped = false;
    const passes = seat === turn.activeSeat ? 'passes the turn.' : `passes the turn for ${name(this.g, turn.activeSeat)}, who is disconnected.`;
    log(this.g, `${name(this.g, seat)} ${passes} Turn ${turn.number + 1}: ${name(this.g, next)}`);
    this.enterPhase('Main1');
  }

  /** Crossing into the Draw step (or later) for the first time this turn performs the turn draw. */
  private enterPhase(target: Phase): void {
    const turn = currentTurn(this.g);
    if (PHASES.indexOf(target) >= DRAW_INDEX && !this.g.table.drewThisTurn) {
      this.g.table.drewThisTurn = true;
      const skip = turn.number === 1 && settings(this.g).skipFirstDraw;
      if (settings(this.g).autoDraw && !skip) draw(this.g, turn.activeSeat, 1);
    }
    turn.phase = target;
  }

  // ---- cards -------------------------------------------------------------------------------

  // ---- undo --------------------------------------------------------------------------------

  /** One step: the seat's own last action, only while no other seat has acted since. */
  private undo(seat: number): void {
    if (!this.g.undoSlot || this.g.undoSlot.seat !== seat) {
      throw new Refused("Nothing to undo: draws, looks, mills, reveals, shuffles, mulligans and the start are final, and so is anything before another player's action.");
    }
    this.g.table = this.g.undoSlot.table;
    this.g.undoSlot = null;
    // In the lobby the snapshot may be older than the settings; life always shows the current ones.
    if (!this.g.table.started) for (const p of this.g.table.players) p.life = settings(this.g).startingLife;
    log(this.g, `${name(this.g, seat)} undoes their last action`);
  }

  // ---- views -------------------------------------------------------------------------------

  /** What one seat may see (game/view.ts). An unknown seat gets the public view with no hand. */
  viewFor(seat: number): PlayerView {
    return viewFor(this.g, seat);
  }

  // ---- helpers -----------------------------------------------------------------------------

}
