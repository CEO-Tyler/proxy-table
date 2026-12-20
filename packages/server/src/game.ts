// Authoritative, in-memory game state for one room. Pure state machine: no networking, no Node-only
// APIs. The transport (Task 8) calls join / applyMessage / disconnect, then sends viewFor(seat) to
// every seat plus whatever takeMessages(seat) returns.
import type {
  CardRef,
  CardView,
  ClientMsg,
  GameSettings,
  Phase,
  PlayerSummary,
  PlayerView,
  PublicZone,
  ServerMsg,
  TurnInfo,
  Zone,
} from '@proxytable/shared';
import { LIMITS, PHASES, PUBLIC_ZONES, ZONES } from '@proxytable/shared';
import { declareAttack } from './attack.js';
import { nameHolder, seatToReclaim } from './reclaim.js';
import { closeGap } from './seatShift.js';
import { changeSettings, initialSettings, settingsFor, type ChosenSettings } from './settings.js';
import { restoreFace, transform } from './transform.js';
import * as v from './validate.js';

export interface GameOptions {
  /** Uniform [0, 1) source for shuffles, dice and first-player choice. */
  rng: () => number;
  settings?: Partial<GameSettings>;
  /** Seat key generator; defaults to crypto.randomUUID(). Tests inject a deterministic one. */
  newSeatKey?: () => string;
}

export type JoinResult = { seat: number; seatKey: string } | { error: string };

interface CardState {
  iid: string;
  ref: CardRef;
  /** The original face while another is showing (see transform.ts). */
  front?: CardRef;
  owner: number;
  tapped: boolean;
  faceDown: boolean;
  counters: Record<string, number>;
  pos?: { x: number; y: number };
  token: boolean;
  commander: boolean;
}

interface PlayerState {
  deck: { cards: CardRef[]; commanders: CardRef[] } | null;
  life: number;
  counters: Record<string, number>;
  zones: Record<Zone, CardState[]>;
  mulligans: number;
  owedBottom: number;
  /** iids of library cards the owner is looking at (a set; the view orders them top first). */
  looking: string[];
  /** iids of hand or library cards the owner has revealed to everyone. */
  revealed: string[];
}

/**
 * Actions nothing can be undone past: undoing them would roll the dice again, or take back cards
 * a player has already seen. Any action that shows hidden cards to anyone (a draw, a look, a mill,
 * a reveal, a pass or phase change that draws) is final in the same way: see `showedHidden`.
 */
const FINAL = new Set(['start', 'mulligan', 'shuffle']);

/** Everything an undo restores. Seats (names, keys, connection) and the log live outside it. */
interface TableState {
  started: boolean;
  turn: TurnInfo | null;
  /** The active player's Draw step has been passed this turn (drawn or skipped). */
  drewThisTurn: boolean;
  players: PlayerState[];
}

interface SeatInfo {
  name: string;
  seatKey: string;
  connected: boolean;
}

const HAND_SIZE = 7;
const LOG_KEEP = 200;
const LOG_VIEW = 100;
/** The most characters of log a view carries, so no player can make every update huge. */
const LOG_VIEW_CHARS = 20_000;
/** A longer log line is cut short. */
const LOG_LINE_MAX = 600;
/** A reveal or mill names this many cards and counts the rest. */
const LOG_NAMES = 10;
/** Each half of a card id is one draw from this many values (5 base-36 digits). */
const IID_PART = 36 ** 5;
const VALUE_LIMIT = 1_000_000;
const TAX_STEP = 2;
const DRAW_INDEX = PHASES.indexOf('Draw');

class Refused extends Error {}

function emptyZones(): Record<Zone, CardState[]> {
  return { library: [], hand: [], battlefield: [], graveyard: [], exile: [], command: [] };
}

/** Adds delta to rec[key] (own properties only), dropping the key at 0. */
function bump(rec: Record<string, number>, key: string, delta: number): void {
  const current = Object.hasOwn(rec, key) ? (rec[key] ?? 0) : 0;
  const next = Math.max(-VALUE_LIMIT, Math.min(VALUE_LIMIT, current + delta));
  if (next === 0) delete rec[key];
  else rec[key] = next;
}

/** The first few card names, then "and N more". */
function nameList(cards: readonly { ref: CardRef }[]): string {
  const named = cards.slice(0, LOG_NAMES).map((c) => c.ref.name).join(', ');
  return cards.length > LOG_NAMES ? `${named} and ${cards.length - LOG_NAMES} more` : named;
}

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

function isPublic(zone: Zone): zone is PublicZone {
  return (PUBLIC_ZONES as readonly Zone[]).includes(zone);
}

export class Game {
  private readonly rng: () => number;
  /** Changed in the lobby by `settings` messages; outside the table, so undo leaves it alone. */
  private chosen: ChosenSettings;
  private readonly newSeatKey: () => string;
  private table: TableState = { started: false, turn: null, drewThisTurn: false, players: [] };
  private readonly seats: SeatInfo[] = [];
  private readonly logLines: string[] = [];
  private readonly outbox = new Map<number, ServerMsg[]>();
  private undoSlot: { seat: number; table: TableState } | null = null;
  /** Every iid handed out, so none is ever reused. */
  private readonly issued = new Set<string>();
  /** The message being applied has shown someone cards they could not see before. */
  private showedHidden = false;

  constructor(opts: GameOptions) {
    this.rng = opts.rng;
    this.chosen = initialSettings(opts.settings);
    this.newSeatKey = opts.newSeatKey ?? (() => globalThis.crypto.randomUUID());
  }

  /** The settings in force; an unchosen first-draw skip follows the number of seats. */
  private get settings(): GameSettings {
    return settingsFor(this.chosen, this.seats.length);
  }

  // ---- seats -------------------------------------------------------------------------------

  /**
   * Seat a player. A known seatKey restores that seat (reconnect, also after start), under the new
   * name if one is given and no other seat has it. Otherwise, in the lobby the next free seat is
   * taken, up to 4 players; in a started game only a disconnected seat can be taken back, by its
   * name. No two seats share a name (case and outer spaces aside): in the lobby a join under a
   * seated name gets that seat back if it is disconnected and is refused if not. Spectators are
   * refused.
   */
  join(name: string, seatKey?: string): JoinResult {
    if (seatKey !== undefined) {
      const seat = this.seats.findIndex((s) => s.seatKey === seatKey);
      const info = this.seats[seat];
      if (info) {
        info.connected = true;
        this.outbox.set(seat, []);
        const renamed = v.cleanText(name, 1, LIMITS.maxName);
        if (renamed !== null && renamed !== info.name && nameHolder(this.seats, renamed, seat) === null) {
          this.log(`${info.name} reconnected as ${renamed}`);
          info.name = renamed;
        } else {
          this.log(`${info.name} reconnected`);
        }
        return { seat, seatKey: info.seatKey };
      }
    }
    if (this.table.started) return this.reclaim(name);
    const holder = nameHolder(this.seats, name);
    if (holder !== null) {
      const taken = this.reclaim(name);
      return 'error' in taken ? { error: `Someone called "${holder}" is already at this table. Join with a different name.` } : taken;
    }
    if (this.seats.length >= LIMITS.maxPlayers) return { error: 'The room is full.' };
    const seat = this.seats.length;
    let spare = 1;
    while (nameHolder(this.seats, `Player ${spare}`) !== null) spare += 1;
    const info: SeatInfo = {
      name: v.cleanText(name, 1, LIMITS.maxName) ?? `Player ${spare}`,
      seatKey: this.newSeatKey(),
      connected: true,
    };
    this.seats.push(info);
    this.table.players.push({
      deck: null,
      life: this.settings.startingLife,
      counters: {},
      zones: emptyZones(),
      mulligans: 0,
      owedBottom: 0,
      looking: [],
      revealed: [],
    });
    // An earlier snapshot would not know this seat; drop it rather than restore a table without it.
    this.undoSlot = null;
    this.outbox.set(seat, []);
    this.log(`${info.name} joined (seat ${seat + 1})`);
    return { seat, seatKey: info.seatKey };
  }

  /** A disconnected seat taken back by name (reclaim.ts). The old key stops working. */
  private reclaim(name: string): JoinResult {
    const seat = seatToReclaim(this.seats, name);
    if (typeof seat !== 'number') return seat;
    const info = this.seats[seat]!;
    info.seatKey = this.newSeatKey();
    info.connected = true;
    this.outbox.set(seat, []);
    this.log(`${info.name}'s seat was rejoined from a new browser`);
    return { seat, seatKey: info.seatKey };
  }

  /** The seat stays reserved and its state kept; views show connected: false. */
  disconnect(seat: number): void {
    const info = this.seats[seat];
    if (!info || !info.connected) return;
    info.connected = false;
    this.outbox.set(seat, []);
    this.log(`${info.name} disconnected`);
  }

  /**
   * Frees a seat while no game is running; the seats after it move down by one, so the caller must
   * renumber what it keeps by seat. False, changing nothing, in a started game: there a seat stays
   * its player's.
   */
  removeSeat(seat: number): boolean {
    const info = this.seats[seat];
    if (!info || this.table.started) return false;
    this.seats.splice(seat, 1);
    this.table.players.splice(seat, 1);
    closeGap(this.outbox, seat);
    // A snapshot still holds the freed seat.
    this.undoSlot = null;
    this.log(`${info.name} left`);
    return true;
  }

  get started(): boolean {
    return this.table.started;
  }

  /** The seat this key belongs to, or -1. */
  seatOfKey(seatKey: string): number {
    return this.seats.findIndex((s) => s.seatKey === seatKey);
  }

  seatStatus(): { seatKey: string; connected: boolean }[] {
    return this.seats.map(({ seatKey, connected }) => ({ seatKey, connected }));
  }

  /** Log lines and errors queued for this seat since the last call (empty while disconnected). */
  takeMessages(seat: number): ServerMsg[] {
    const queue = this.outbox.get(seat) ?? [];
    this.outbox.set(seat, []);
    return queue;
  }

  // ---- messages ----------------------------------------------------------------------------

  /** Never throws. A refused or malformed message queues an error for the seat and changes nothing. */
  applyMessage(seat: number, msg: ClientMsg): void {
    if (!this.seats[seat]) return;
    const raw: unknown = msg;
    if (!v.isObject(raw) || typeof raw.t !== 'string') return this.error(seat, 'Malformed message.');
    const before = structuredClone(this.table);
    this.showedHidden = false;
    try {
      const acted = this.dispatch(seat, raw);
      if (acted) this.undoSlot = FINAL.has(raw.t) || this.showedHidden ? null : { seat, table: before };
    } catch (e) {
      this.table = before;
      this.error(seat, e instanceof Refused ? e.message : 'That action could not be applied.');
    }
  }

  /** Returns true when the table changed (an undoable action), false for chat/dice/undo. */
  private dispatch(seat: number, m: Record<string, unknown>): boolean {
    switch (m.t) {
      case 'chat': {
        const text = v.cleanText(m.text, 1, LIMITS.maxChat);
        if (text === null) throw new Refused('Chat text must be 1 to 500 characters.');
        this.log(`${this.name(seat)}: ${text}`);
        return false;
      }
      case 'die': {
        if (!v.intIn(m.sides, LIMITS.minDieSides, LIMITS.maxDieSides)) throw new Refused('A die needs 2 to 1000 sides.');
        const roll = 1 + this.randomInt(m.sides);
        this.log(
          m.sides === 2
            ? `${this.name(seat)} flips a coin: ${roll === 1 ? 'heads' : 'tails'}`
            : `${this.name(seat)} rolls a d${m.sides}: ${roll}`,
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

    if (!this.table.started) throw new Refused('The game has not started yet.');
    const p = this.player(seat);
    switch (m.t) {
      case 'draw': {
        if (!v.intIn(m.n, 1, LIMITS.maxDraw)) throw new Refused('Draw 1 to 20 cards.');
        this.draw(seat, m.n);
        return true;
      }
      case 'mulligan': {
        const hand = p.zones.hand.splice(0);
        for (const card of hand) {
          this.forget(p, card.iid);
          this.enterHidden(card);
        }
        p.zones.library.push(...hand);
        this.shuffleLibrary(p);
        p.mulligans += 1;
        p.owedBottom = p.mulligans;
        this.log(`${this.name(seat)} mulligans (mulligan ${p.mulligans}: draws 7, puts ${p.mulligans} on the bottom)`);
        this.drawQuiet(p, HAND_SIZE);
        return true;
      }
      case 'shuffle':
        this.shuffleLibrary(p);
        this.log(`${this.name(seat)} shuffles their library`);
        return true;
      case 'move':
        this.move(seat, m);
        return true;
      case 'look': {
        const size = p.zones.library.length;
        const n = m.n === 'all' ? size : m.n;
        if (!v.intIn(n, 1, size)) throw new Refused(`Look at 1 to ${size} cards (or 'all').`);
        p.looking = p.zones.library.slice(0, n).map((c) => c.iid);
        this.showedHidden = true;
        this.log(
          m.n === 'all'
            ? `${this.name(seat)} searches their library`
            : `${this.name(seat)} looks at the top ${n === 1 ? 'card' : `${n} cards`} of their library`,
        );
        return true;
      }
      case 'closeLook':
        // Nothing to close is no action, so it leaves the undo step (maybe another player's) alone.
        if (p.looking.length === 0) return false;
        p.looking = [];
        return true;
      case 'mill': {
        const size = p.zones.library.length;
        if (m.to !== 'graveyard' && m.to !== 'exile') throw new Refused('Mill to graveyard or exile.');
        if (!v.intIn(m.n, 1, size)) throw new Refused(`Mill 1 to ${size} cards.`);
        const milled = p.zones.library.splice(0, m.n);
        for (const card of milled) {
          this.forget(p, card.iid);
          card.faceDown = false;
        }
        p.zones[m.to].push(...milled);
        this.showedHidden = true;
        this.log(`${this.name(seat)} mills ${nameList(milled)} to ${m.to}`);
        return true;
      }
      case 'reveal': {
        if (!Array.isArray(m.iids) || m.iids.length === 0 || m.iids.length > LIMITS.maxReveal) {
          throw new Refused('Reveal 1 to 100 cards.');
        }
        const cards = m.iids.map((id) => {
          const found = this.ownCard(seat, id);
          if (found.zone !== 'hand' && found.zone !== 'library') {
            throw new Refused('Only cards in your hand or that you are looking at can be revealed.');
          }
          return found.card;
        });
        for (const c of cards) if (!p.revealed.includes(c.iid)) p.revealed.push(c.iid);
        this.showedHidden = true;
        this.log(`${this.name(seat)} reveals ${nameList(cards)}`);
        return true;
      }
      case 'hideRevealed':
        if (p.revealed.length === 0) return false;
        p.revealed = [];
        return true;
      case 'tap': {
        if (typeof m.tapped !== 'boolean') throw new Refused('Malformed tap.');
        const { card } = this.ownCard(seat, m.iid);
        card.tapped = m.tapped;
        this.log(`${this.name(seat)} ${m.tapped ? 'taps' : 'untaps'} ${this.label(card)}`);
        return true;
      }
      case 'faceDown': {
        if (typeof m.down !== 'boolean') throw new Refused('Malformed face-down change.');
        const { card } = this.ownCard(seat, m.iid);
        const shown = this.label(card);
        const was = card.iid;
        this.setFaceDown(card, m.down);
        if (card.iid !== was) {
          // The fresh iid stays in the owner's look; a card turned face down is no longer revealed.
          p.looking = p.looking.map((x) => (x === was ? card.iid : x));
          p.revealed = p.revealed.filter((x) => x !== was);
        }
        this.log(`${this.name(seat)} turns ${m.down ? shown : this.label(card)} face ${m.down ? 'down' : 'up'}`);
        return true;
      }
      case 'transform': {
        const { card, zone } = this.ownCard(seat, m.iid);
        const was = this.label(card, zone);
        const result = transform(card, zone, m.ref);
        if ('refused' in result) throw new Refused(result.refused);
        // A face-down card gets no log line: even "transforms" would say what kind of card it is.
        if (result.changed && !card.faceDown) this.log(`${this.name(seat)} transforms ${was} into ${card.ref.name}`);
        return result.changed;
      }
      case 'life': {
        if (!v.intIn(m.delta, -LIMITS.maxDelta, LIMITS.maxDelta) || m.delta === 0) throw new Refused('Bad life change.');
        const was = p.life;
        p.life = Math.max(-VALUE_LIMIT, Math.min(VALUE_LIMIT, p.life + m.delta));
        this.log(`${this.name(seat)}: life ${was} -> ${p.life}`);
        return true;
      }
      case 'counter': {
        const kind = v.counterKind(m.kind);
        if (kind === null || !v.intIn(m.delta, -LIMITS.maxDelta, LIMITS.maxDelta) || m.delta === 0) {
          throw new Refused('Bad counter change.');
        }
        if (m.iid === null) {
          bump(p.counters, kind, m.delta);
          this.log(`${this.name(seat)}: ${kind} ${m.delta > 0 ? '+' : ''}${m.delta}`);
        } else {
          const { card } = this.ownCard(seat, m.iid);
          bump(card.counters, kind, m.delta);
          this.log(`${this.name(seat)}: ${kind} ${m.delta > 0 ? '+' : ''}${m.delta} on ${this.label(card)}`);
        }
        return true;
      }
      case 'token': {
        const ref = v.cardRef(m.ref);
        if (!ref) throw new Refused('Malformed token.');
        if (p.zones.battlefield.length >= LIMITS.maxBattlefield) {
          throw new Refused(`Your battlefield is full (${LIMITS.maxBattlefield} cards); no more tokens.`);
        }
        p.zones.battlefield.push(this.newCard(ref, seat, { token: true }));
        this.log(`${this.name(seat)} creates a ${ref.name} token`);
        return true;
      }
      case 'phase': {
        const target = v.phase(m.phase);
        if (!target) throw new Refused('Unknown phase.');
        if (this.turn().activeSeat !== seat) throw new Refused('Only the active player changes the phase.');
        this.enterPhase(target);
        this.log(`${this.name(seat)} moves to ${target}`);
        return true;
      }
      case 'attack': {
        const result = declareAttack(seat, m.seat, this.turn().activeSeat, this.seats.length);
        if ('refused' in result) throw new Refused(result.refused);
        this.log(`${this.name(seat)} declares an attack on ${this.name(result.to)}`);
        this.broadcastCue({ t: 'cue', cue: 'attack', from: seat, to: result.to });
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
    if (this.table.started) throw new Refused('Decks can only be changed in the lobby.');
    const cards = v.cardRefs(m.cards, LIMITS.maxDeckSize);
    const commanders = v.cardRefs(m.commanders, LIMITS.maxCommanders);
    if (!cards || !commanders) throw new Refused('Malformed deck.');
    // As start() builds it: a commander listed among the cards is one card, not two.
    if (libraryOf({ cards, commanders }).length + commanders.length > LIMITS.maxDeckSize) {
      throw new Refused('A deck holds at most 400 cards.');
    }
    this.player(seat).deck = { cards, commanders };
    const cmdr = commanders.length ? `; commander: ${commanders.map((c) => c.name).join(', ')}` : '';
    this.log(`${this.name(seat)} chose a deck (${cards.length} cards${cmdr})`);
  }

  private changeSettings(seat: number, m: Record<string, unknown>): void {
    if (this.table.started) throw new Refused('Settings can only be changed before the game starts.');
    const result = changeSettings(this.chosen, m, this.seats.length);
    if (!result) throw new Refused('Malformed settings.');
    this.chosen = result.chosen;
    for (const p of this.table.players) p.life = this.chosen.startingLife;
    if (result.notes.length > 0) this.log(`${this.name(seat)} changed the settings: ${result.notes.join(', ')}`);
  }

  /** Every seated player must have sent a deck. */
  private start(): void {
    if (this.table.started) throw new Refused('The game has already started.');
    const waiting = this.seats.filter((_, i) => !this.table.players[i]?.deck).map((s) => s.name);
    if (waiting.length) throw new Refused(`Waiting for decks from: ${waiting.join(', ')}`);
    this.table.players.forEach((p, seat) => {
      const deck = p.deck!;
      p.zones = emptyZones();
      p.zones.library = libraryOf(deck).map((ref) => this.newCard(ref, seat));
      p.zones.command = deck.commanders.map((ref) => this.newCard(ref, seat, { commander: true }));
      p.life = this.settings.startingLife;
      p.counters = {};
      p.mulligans = 0;
      p.owedBottom = 0;
      p.looking = [];
      p.revealed = [];
      this.shuffleLibrary(p);
      this.drawQuiet(p, HAND_SIZE);
    });
    const first = this.randomInt(this.table.players.length);
    this.table.started = true;
    this.table.turn = { activeSeat: first, phase: 'Untap', number: 1 };
    this.table.drewThisTurn = false;
    this.log(`The game starts. ${this.name(first)} goes first.`);
  }

  // ---- turn flow ---------------------------------------------------------------------------

  /**
   * Active player only; any seat may pass for a disconnected active player. The next player
   * untaps (autoUntap), draws (autoDraw), and lands in Main1.
   */
  private passTurn(seat: number): void {
    const turn = this.turn();
    if (turn.activeSeat !== seat && this.seats[turn.activeSeat]?.connected !== false) {
      throw new Refused('Only the active player can pass the turn.');
    }
    const next = (turn.activeSeat + 1) % this.table.players.length;
    this.table.turn = { activeSeat: next, phase: 'Untap', number: turn.number + 1 };
    this.table.drewThisTurn = false;
    if (this.settings.autoUntap) for (const c of this.player(next).zones.battlefield) c.tapped = false;
    const passes = seat === turn.activeSeat ? 'passes the turn.' : `passes the turn for ${this.name(turn.activeSeat)}, who is disconnected.`;
    this.log(`${this.name(seat)} ${passes} Turn ${turn.number + 1}: ${this.name(next)}`);
    this.enterPhase('Main1');
  }

  /** Crossing into the Draw step (or later) for the first time this turn performs the turn draw. */
  private enterPhase(target: Phase): void {
    const turn = this.turn();
    if (PHASES.indexOf(target) >= DRAW_INDEX && !this.table.drewThisTurn) {
      this.table.drewThisTurn = true;
      const skip = turn.number === 1 && this.settings.skipFirstDraw;
      if (this.settings.autoDraw && !skip) this.draw(turn.activeSeat, 1);
    }
    turn.phase = target;
  }

  // ---- cards -------------------------------------------------------------------------------

  private move(seat: number, m: Record<string, unknown>): void {
    const to = v.zone(m.to);
    if (!to) throw new Refused('Unknown zone.');
    const pos = m.pos === undefined ? undefined : v.position(m.pos);
    if (pos === null) throw new Refused('Bad position.');
    if (m.index !== undefined && !v.intIn(m.index, -1000, 1000)) throw new Refused('Bad index.');
    if (m.faceDown !== undefined && typeof m.faceDown !== 'boolean') throw new Refused('Bad face-down flag.');
    const p = this.player(seat);
    const { card, zone: from } = this.ownCard(seat, m.iid);
    const before = this.label(card, from);

    const src = p.zones[from];
    src.splice(src.indexOf(card), 1);
    const staysHidden = !isPublic(from) && !isPublic(to);
    if (!staysHidden) this.forget(p, card.iid);

    if (card.token && to !== 'battlefield') {
      // A face-down token is not named. That it was a token shows anyway: it turns up nowhere.
      this.log(`${this.name(seat)}'s ${card.faceDown ? 'face-down' : before} token leaves the battlefield and ceases to exist`);
      return;
    }
    if (card.commander && from === 'command' && to !== 'command') bump(card.counters, 'tax', TAX_STEP);
    if (from === 'battlefield' && to !== 'battlefield') {
      card.tapped = false;
      this.clearCounters(card);
      delete card.pos;
      restoreFace(card);
    }
    if (staysHidden) {
      this.hide(p, card);
    } else if (to === 'hand' || to === 'library') {
      this.enterHidden(card);
    } else {
      if (to === 'graveyard' || to === 'command') this.setFaceDown(card, false);
      if (typeof m.faceDown === 'boolean') this.setFaceDown(card, m.faceDown);
      if (to === 'battlefield' && pos) card.pos = pos;
    }

    const dest = p.zones[to];
    const index = typeof m.index === 'number' ? m.index : to === 'library' ? 0 : dest.length;
    const at = index < 0 ? Math.max(0, dest.length + 1 + index) : Math.min(index, dest.length);
    dest.splice(at, 0, card);

    // Only the bottom counts toward what a mulligan owes. (In an empty library it is also the top.)
    if (from === 'hand' && to === 'library' && at === dest.length - 1 && p.owedBottom > 0) p.owedBottom -= 1;
    const shown = isPublic(to) && !card.faceDown ? this.label(card, to) : before;
    const where = to === 'library' ? (at === 0 ? 'the top of their library' : at === dest.length - 1 ? 'the bottom of their library' : 'their library') : to;
    if (from !== to) this.log(`${this.name(seat)} moves ${shown} from ${from} to ${where}`);
  }

  private draw(seat: number, n: number): void {
    const p = this.player(seat);
    const drawn = this.drawQuiet(p, n);
    if (drawn < n) this.log(`${this.name(seat)} tries to draw from an empty library`);
    if (drawn > 0) this.log(`${this.name(seat)} draws ${drawn === 1 ? 'a card' : `${drawn} cards`}`);
  }

  private drawQuiet(p: PlayerState, n: number): number {
    let drawn = 0;
    while (drawn < n) {
      const card = p.zones.library.shift();
      if (!card) break;
      this.hide(p, card);
      p.zones.hand.push(card);
      drawn += 1;
    }
    if (drawn > 0) this.showedHidden = true;
    return drawn;
  }

  /** Fisher-Yates with the injected RNG. Ends any look and un-reveals library cards. */
  private shuffleLibrary(p: PlayerState): void {
    const lib = p.zones.library;
    p.looking = [];
    p.revealed = p.revealed.filter((id) => p.zones.hand.some((c) => c.iid === id));
    for (let i = lib.length - 1; i > 0; i--) {
      const j = this.randomInt(i + 1);
      [lib[i], lib[j]] = [lib[j]!, lib[i]!];
    }
  }

  private randomInt(n: number): number {
    const r = this.rng();
    const x = Number.isFinite(r) ? Math.floor(r * n) : 0;
    return Math.min(n - 1, Math.max(0, x));
  }

  private newCard(ref: CardRef, owner: number, flags: { token?: boolean; commander?: boolean } = {}): CardState {
    return {
      iid: this.nextIid(),
      ref,
      owner,
      tapped: false,
      faceDown: false,
      counters: {},
      token: flags.token ?? false,
      commander: flags.commander ?? false,
    };
  }

  /**
   * A random id from the game's RNG: one that counted up would tell opponents how long ago a card
   * was drawn. iids are never reused (the record is outside undo snapshots).
   */
  private nextIid(): string {
    const part = (): string => this.randomInt(IID_PART).toString(36).padStart(5, '0');
    let id = `c${part()}${part()}`;
    // Only a random source that repeats itself gets here.
    if (this.issued.has(id)) id = `${id}-${this.issued.size}`;
    this.issued.add(id);
    return id;
  }

  /**
   * A card entering a hidden zone gets a fresh iid and loses its table state, so nobody can link
   * it to what it was before (e.g. a bounced card later played face-down).
   */
  private enterHidden(card: CardState): void {
    card.iid = this.nextIid();
    card.tapped = false;
    card.faceDown = false;
    this.clearCounters(card);
    delete card.pos;
  }

  /**
   * A card moving between hand and library. One that is revealed stays revealed under the same
   * iid, so the revealed list does not show that it moved (which would give away a draw).
   */
  private hide(p: PlayerState, card: CardState): void {
    const iid = card.iid;
    p.looking = p.looking.filter((x) => x !== iid);
    this.enterHidden(card);
    if (p.revealed.includes(iid)) card.iid = iid;
  }

  /** A card leaving its place stops being looked at or revealed. */
  private forget(p: PlayerState, id: string): void {
    p.looking = p.looking.filter((x) => x !== id);
    p.revealed = p.revealed.filter((x) => x !== id);
  }

  /** Turning a card face-down gives it a fresh iid, so opponents cannot link it to its face. */
  private setFaceDown(card: CardState, down: boolean): void {
    if (down && !card.faceDown) card.iid = this.nextIid();
    card.faceDown = down;
  }

  /** Counters go away when a card changes zones; a commander keeps its tax. */
  private clearCounters(card: CardState): void {
    const tax = Object.hasOwn(card.counters, 'tax') ? card.counters.tax : undefined;
    card.counters = card.commander && tax !== undefined ? { tax } : {};
  }

  /**
   * The seat's own card by iid, outside the library. The same refusal covers unknown ids and other
   * players' cards, so probing ids learns nothing. Library cards are hidden from their owner too,
   * so they are reached through draw / mulligan / shuffle, never by id.
   */
  private ownCard(seat: number, rawIid: unknown): { card: CardState; zone: Zone } {
    const id = v.iid(rawIid);
    const p = this.player(seat);
    if (id !== null) {
      for (const zone of ZONES) {
        const card = p.zones[zone].find((c) => c.iid === id);
        if (!card) continue;
        if (zone === 'library' && !p.looking.includes(id)) {
          throw new Refused('Cards in a library cannot be picked by id; look at or draw them.');
        }
        return { card, zone };
      }
    }
    throw new Refused('You can only act on your own cards.');
  }

  /** How a card may be named in the public log. */
  private label(card: CardState, zone?: Zone): string {
    const where = zone ?? this.zoneOf(card);
    return where !== undefined && isPublic(where) && !card.faceDown ? card.ref.name : card.faceDown ? 'a face-down card' : 'a card';
  }

  private zoneOf(card: CardState): Zone | undefined {
    const p = this.table.players[card.owner];
    return p ? ZONES.find((z) => p.zones[z].includes(card)) : undefined;
  }

  // ---- undo --------------------------------------------------------------------------------

  /** One step: the seat's own last action, only while no other seat has acted since. */
  private undo(seat: number): void {
    if (!this.undoSlot || this.undoSlot.seat !== seat) {
      throw new Refused("Nothing to undo: draws, looks, mills, reveals, shuffles, mulligans and the start are final, and so is anything before another player's action.");
    }
    this.table = this.undoSlot.table;
    this.undoSlot = null;
    // In the lobby the snapshot may be older than the settings; life always shows the current ones.
    if (!this.table.started) for (const p of this.table.players) p.life = this.settings.startingLife;
    this.log(`${this.name(seat)} undoes their last action`);
  }

  // ---- views -------------------------------------------------------------------------------

  /** What one seat may see. An unknown seat gets the public view with no hand. */
  viewFor(seat: number): PlayerView {
    const players: PlayerSummary[] = this.seats.map((info, i) => {
      const p = this.table.players[i]!;
      const zones = {} as Record<PublicZone, CardView[]>;
      for (const z of PUBLIC_ZONES) zones[z] = p.zones[z].map((c) => this.cardView(c, seat));
      return {
        seat: i,
        name: info.name,
        connected: info.connected,
        life: p.life,
        counters: { ...p.counters },
        handCount: p.zones.hand.length,
        libraryCount: p.zones.library.length,
        zones,
        hasDeck: p.deck !== null,
        ...(p.deck?.commanders.length ? { commanders: p.deck.commanders.map((c) => ({ ...c })) } : {}),
        mulligans: p.mulligans,
        owedBottom: p.owedBottom,
      };
    });
    const own = this.table.players[seat];
    return {
      seat,
      started: this.table.started,
      turn: this.table.turn ? { ...this.table.turn } : null,
      players,
      hand: own ? own.zones.hand.map((c) => this.cardView(c, seat)) : [],
      looking: own ? own.zones.library.filter((c) => own.looking.includes(c.iid)).map((c) => this.cardView(c, seat)) : [],
      // In the order they were revealed, wherever each card is now: the order must not show a draw.
      revealed: this.table.players.flatMap((p, owner) => {
        const hidden = [...p.zones.hand, ...p.zones.library];
        return p.revealed.flatMap((id) => {
          const c = hidden.find((x) => x.iid === id);
          return c ? [{ owner, card: { ...this.cardView(c, owner), ref: { ...c.ref } } }] : [];
        });
      }),
      log: this.recentLog(),
      settings: { ...this.settings },
    };
  }

  private cardView(card: CardState, viewer: number): CardView {
    const hidden = card.faceDown && card.owner !== viewer;
    const counters = { ...card.counters };
    if (hidden) delete counters.tax;
    const view: CardView = {
      iid: card.iid,
      ref: hidden ? null : { ...card.ref },
      owner: card.owner,
      tapped: card.tapped,
      faceDown: card.faceDown,
      counters,
      token: hidden ? false : card.token,
      commander: hidden ? false : card.commander,
    };
    if (card.pos) view.pos = { ...card.pos };
    if (card.front && !hidden) view.transformed = true;
    return view;
  }

  // ---- helpers -----------------------------------------------------------------------------

  private player(seat: number): PlayerState {
    const p = this.table.players[seat];
    if (!p) throw new Refused('No such seat.');
    return p;
  }

  private turn(): TurnInfo {
    if (!this.table.turn) throw new Refused('The game has not started yet.');
    return this.table.turn;
  }

  private name(seat: number): string {
    return this.seats[seat]?.name ?? `Seat ${seat + 1}`;
  }

  /** The newest lines, oldest first: at most LOG_VIEW of them and LOG_VIEW_CHARS characters. */
  private recentLog(): string[] {
    let from = this.logLines.length;
    let size = 0;
    while (from > 0 && this.logLines.length - from < LOG_VIEW) {
      size += this.logLines[from - 1]!.length;
      if (size > LOG_VIEW_CHARS) break;
      from -= 1;
    }
    return this.logLines.slice(from);
  }

  private log(line: string): void {
    const text = line.length > LOG_LINE_MAX ? `${line.slice(0, LOG_LINE_MAX - 1)}…` : line;
    this.logLines.push(text);
    if (this.logLines.length > LOG_KEEP) this.logLines.splice(0, this.logLines.length - LOG_KEEP);
    this.seats.forEach((s, i) => {
      if (s.connected) this.outbox.get(i)?.push({ t: 'log', text });
    });
  }

  private broadcastCue(message: ServerMsg): void {
    this.seats.forEach((s, i) => {
      if (s.connected) this.outbox.get(i)?.push(message);
    });
  }

  private error(seat: number, text: string): void {
    if (this.seats[seat]?.connected) this.outbox.get(seat)?.push({ t: 'error', text });
  }
}
