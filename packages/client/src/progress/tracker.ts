// Counts what the seated player does in a rules game, from the events and views the server sends,
// and pays out once when the game is over.
import type { GameEvent, SeatView } from '@proxytable/rules';
import { getPref, setPref } from '../prefs.js';
import { MANA, noStats, type Mana, type MatchStats } from './stats.js';
import { finishGame, type Receipt } from './state.js';

/** What survives a reload, so a rejoined game is neither forgotten nor paid twice. */
interface Kept {
  room: string;
  stats: MatchStats;
  /** Damage by the thing that dealt it; whose it was is settled at the end. */
  hits: [string, number][];
  owners: Record<string, number>;
  /** Seats that are out of the game, first out first: it settles who came where. */
  out: number[];
  /** The game was seen being played: a finished one met for the first time pays nothing. */
  live: boolean;
  paid: boolean;
}

const KEY = 'progress.match';
const blank = (room: string): Kept => ({ room, stats: noStats(), hits: [], owners: {}, out: [], live: false, paid: false });

export class MatchTracker {
  private kept: Kept;
  private seat: number | null = null;
  private started = false;

  constructor(
    private readonly room: () => string,
    private readonly paid: (receipt: Receipt) => void,
  ) {
    const saved = getPref<Partial<Kept>>(KEY, {});
    this.kept = { ...blank(''), ...saved };
    this.started = this.kept.stats.turns > 0;
  }

  private sync(): void {
    const room = this.room();
    if (this.kept.room !== room) {
      this.kept = blank(room);
      this.started = false;
    }
  }

  private save(): void {
    setPref(KEY, this.kept);
  }

  events(events: readonly GameEvent[]): void {
    this.sync();
    if (this.kept.paid) return;
    const { stats, owners } = this.kept;
    const mine = (seat: number): boolean => seat === this.seat;
    for (const { e } of events) {
      switch (e.k) {
        case 'step':
          this.started = true;
          stats.turns = Math.max(stats.turns, e.turn);
          break;
        case 'lost':
        case 'left':
          if (!this.kept.out.includes(e.seat)) this.kept.out.push(e.seat);
          break;
        case 'draw':
          // The opening hand is dealt before the first step, and is nobody's doing.
          if (this.started && mine(e.seat)) stats.draws += e.n;
          break;
        case 'damage':
          if (!('player' in e.to) || !mine(e.to.player)) this.kept.hits.push([e.src, e.n]);
          break;
        case 'mana':
          if (mine(e.seat)) for (const m of e.added) if ((MANA as readonly string[]).includes(m)) stats.mana[m as Mana] += 1;
          break;
        case 'zone': {
          if (e.new !== null) owners[e.new] = e.lki.controller;
          // Cards swept away by leaving, mulligans and hand corrections are not play.
          if (!mine(e.seat) || !this.started || e.cause === 'left' || e.cause === 'mulligan' || e.cause === 'fix') break;
          const real = e.card !== null;
          if (real && e.to === 'exile') stats.exiled += 1;
          if (real && e.to === 'graveyard') stats.graveyard += 1;
          if (real && e.from === 'graveyard' && (e.to === 'hand' || e.to === 'battlefield' || e.to === 'stack')) stats.recurred += 1;
          const name = e.lki.name;
          if (e.to === 'stack' && real) {
            stats.spells += 1;
            if (e.new !== null) owners[e.new] = this.seat!;
            for (const type of ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'] as const) if (e.lki.types.includes(type)) stats[type] += 1;
          }
          const land = e.to === 'battlefield' && e.from === 'hand' && e.lki.types.includes('land');
          if (land) stats.lands += 1;
          if (name && (land || (e.to === 'stack' && real))) stats.played[name] = (stats.played[name] ?? 0) + 1;
          break;
        }
        default:
          break;
      }
    }
    this.save();
  }

  /** 1 for a winner. Otherwise one behind everybody who lasted longer. */
  private place(view: SeatView, won: boolean): number {
    if (won) return 1;
    const seats = view.players.length;
    const out = this.kept.out.indexOf(view.viewer!);
    if (out >= 0) return Math.max(2, seats - out);
    // Still standing at the end without winning: a draw shares the places left.
    const standing = seats - this.kept.out.length;
    return view.result!.draw ? (1 + standing) / 2 : Math.max(2, view.result!.winners.length + 1);
  }

  view(view: SeatView): void {
    this.sync();
    this.seat = view.viewer;
    if (view.viewer === null) return;
    for (const o of view.battlefield) this.kept.owners[o.id] = o.controller;
    for (const s of view.stack) this.kept.owners[s.id] = s.controller;
    // A new game in the same room.
    if (view.stage === 'mulligan' && (this.kept.paid || this.kept.stats.turns > 0)) {
      this.kept = blank(this.kept.room);
      this.started = false;
    }
    if (!view.result) {
      this.kept.live = true;
      this.save();
      return;
    }
    // A table of one would be free money: concede, collect, repeat.
    if (!this.kept.live || this.kept.paid || view.players.length < 2) return;
    this.kept.paid = true;
    const stats = this.kept.stats;
    stats.turns = Math.max(stats.turns, view.turn.number);
    for (const [src, n] of this.kept.hits) {
      if (this.kept.owners[src] !== view.viewer) continue;
      stats.hits += 1;
      stats.damage += n;
    }
    this.save();
    const won = view.result.winners.includes(view.viewer);
    this.paid(finishGame(stats, { won, draw: view.result.draw, players: view.players.length, place: this.place(view, won) }));
  }
}
