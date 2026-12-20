// Which seat a join without a working key may take back, and which names are in use. A closed tab or a crashed
// browser loses the key, and the name is what the player still has. Only a disconnected seat can be
// taken, so nobody is ever pushed out of a seat that is in use. Pure, because game.ts also runs in
// the browser demo.
import { LIMITS } from '@proxytable/shared';
import * as v from './validate.js';

/** A name as compared: trimmed and without regard to case; null when it is no name at all. */
const fold = (name: unknown): string | null => v.cleanText(name, 1, LIMITS.maxName)?.toLowerCase() ?? null;

/** The name, as its holder wrote it, of a seat already using this name; `except` leaves one seat out. */
export function nameHolder(seats: readonly { name: string }[], name: unknown, except = -1): string | null {
  const wanted = fold(name);
  if (wanted === null) return null;
  return seats.find((s, seat) => seat !== except && fold(s.name) === wanted)?.name ?? null;
}

export function seatToReclaim(seats: readonly { name: string; connected: boolean }[], name: unknown): number | { error: string } {
  const wanted = fold(name);
  const named = seats.map((s, seat) => ({ ...s, seat })).filter((s) => wanted !== null && fold(s.name) === wanted);
  const free = named.filter((s) => !s.connected);

  if (free.length === 1) return free[0]!.seat;
  if (free.length > 1) {
    return {
      error: `${free.length === 2 ? 'Two' : 'Several'} disconnected players are called "${free[0]!.name}", so it is not clear which seat is yours. If the others can return from their own tabs first, try again.`,
    };
  }
  if (named.length > 0) {
    return {
      error: `"${named[0]!.name}" is still connected to this game. If that is you, close the other tab or window (or wait a minute for the server to notice it is gone), then join again.`,
    };
  }
  return { error: 'The game has already started and takes no new players. To get your seat back, join with the exact name you played as.' };
}
