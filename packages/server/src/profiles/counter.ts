// Counts what one seat does in a rules game, from the events and views that seat is sent.
import { MANA, noStats, type Mana, type MatchStats } from '@proxytable/shared';
import type { GameEvent, SeatView } from '@proxytable/rules';

/** Everything counted so far: plain data, so that an undo can put it back. */
export interface Count {
  stats: MatchStats;
  /** Damage by a thing nobody had seen; whose it was is settled at the end. */
  hits: [string, number][];
  owners: Record<string, number>;
  started: boolean;
}

export const newCount = (): Count => ({ stats: noStats(), hits: [], owners: {}, started: false });

/** `byHand`: these come from a correction with the fix tool, which is not play. */
export function countEvents(count: Count, seat: number, events: readonly GameEvent[], byHand = false): void {
  const { stats, owners } = count;
  const mine = (s: number): boolean => s === seat;
  for (const { e } of events) {
    if (byHand && e.k !== 'step' && e.k !== 'zone') continue;
    switch (e.k) {
      case 'step':
        count.started = true;
        stats.turns = Math.max(stats.turns, e.turn);
        break;
      case 'draw':
        // The opening hand is dealt before the first step, and is nobody's doing.
        if (count.started && mine(e.seat)) stats.draws += e.n;
        break;
      case 'damage':
        if ('player' in e.to && mine(e.to.player)) break;
        // Whose it was is who controlled it when it dealt it; a source not seen yet is settled at the end.
        if (owners[e.src] === undefined) count.hits.push([e.src, e.n]);
        else if (mine(owners[e.src]!)) {
          stats.hits += 1;
          stats.damage += e.n;
        }
        break;
      case 'mana':
        if (mine(e.seat)) for (const m of e.added) if ((MANA as readonly string[]).includes(m)) stats.mana[m as Mana] += 1;
        break;
      case 'zone': {
        if (e.new !== null) owners[e.new] = e.lki.controller;
        // Cards swept away by leaving, mulligans and hand corrections are not play.
        if (byHand || !mine(e.seat) || !count.started || e.cause === 'left' || e.cause === 'mulligan' || e.cause === 'fix') break;
        const real = e.card !== null;
        if (real && e.to === 'exile') stats.exiled += 1;
        if (real && e.to === 'graveyard') stats.graveyard += 1;
        if (real && e.from === 'graveyard' && (e.to === 'hand' || e.to === 'battlefield' || e.to === 'stack')) stats.recurred += 1;
        const name = e.lki.name;
        if (e.to === 'stack' && real) {
          stats.spells += 1;
          if (e.new !== null) owners[e.new] = seat;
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
}

/** Notes who controls what is on the table and the stack. */
export function countView(count: Count, view: SeatView): void {
  for (const o of view.battlefield) count.owners[o.id] = o.controller;
  for (const s of view.stack) count.owners[s.id] = s.controller;
}

/** The seat's game, once it is over. */
export function finalStats(count: Count, seat: number, turn: number): MatchStats {
  const stats = structuredClone(count.stats);
  stats.turns = Math.max(stats.turns, turn);
  for (const [src, n] of count.hits) {
    if (count.owners[src] !== seat) continue;
    stats.hits += 1;
    stats.damage += n;
  }
  return stats;
}
