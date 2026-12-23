// Durations that end in a later turn of one player (CR 611.2a-b): "until the end of your next
// turn", "until the beginning of your next end step", "until your next upkeep". The stored form
// (state.EffectDuration untilTurnOf) says whose turn, which step and after which turn, so every list
// of effects ends them the same way (turn.expire). Only data is read here.
import type { Duration } from './ir.js';
import type { EffectDuration, GameState, Seat, Step } from './state.js';
import { isPlaying, STEPS } from './state.js';

export type LaterDuration = Extract<EffectDuration, { untilTurnOf: Seat }>;
export type LaterWords = Extract<Duration, 'untilEndOfYourNextTurn' | 'untilYourNextEndStep' | 'untilYourNextUpkeep'>;

const STEP_OF: Readonly<Record<LaterWords, Step>> = { untilEndOfYourNextTurn: 'cleanup', untilYourNextEndStep: 'end', untilYourNextUpkeep: 'upkeep' };

export function isLaterWords(dur: Duration | 'nextUntap'): dur is LaterWords {
  return dur === 'untilEndOfYourNextTurn' || dur === 'untilYourNextEndStep' || dur === 'untilYourNextUpkeep';
}

/**
 * The stored duration for an effect made now by seat. "Your next turn" is never the turn being
 * played; "your next end step" is this turn's while it is still to come, and the one of the next
 * turn once it has begun (CR 611.2a, 500.1).
 */
export function laterDuration(state: GameState, seat: Seat, dur: LaterWords): LaterDuration {
  const t = state.turn;
  const step = STEP_OF[dur];
  const thisTurn = t.active === seat && step !== 'cleanup' && STEPS.indexOf(t.step) < STEPS.indexOf(step);
  return { untilTurnOf: seat, step, after: thisTurn ? t.number - 1 : t.number };
}

/**
 * Whether such a duration has run out. Asked as each step begins; one that lasts through a turn
 * ends at the moment of that turn's cleanup step when "until end of turn" effects end (CR 514.2),
 * which only turn.ts knows (atCleanup). A turn that came and went without the moment (a skipped
 * step, a player who left: CR 800.4m) ends it as well, so nothing lasts a round too long.
 */
export function laterEnds(state: GameState, d: EffectDuration | 'nextUntap' | 'untilEndOfYourNextTurn', atCleanup = false): boolean {
  if (typeof d !== 'object' || !('untilTurnOf' in d)) return false;
  const t = state.turn;
  const seat = d.untilTurnOf;
  if (!isPlaying(state, seat)) return true;
  if (t.active !== seat) return (state.players[seat]?.lastTurn ?? 0) > d.after;
  if (t.number <= d.after) return false;
  if (d.step === 'cleanup') return atCleanup;
  return STEPS.indexOf(t.step) >= STEPS.indexOf(d.step);
}
