// The room's settings: what a player may choose in the lobby, and the one default that depends on how
// many are seated. Pure, because game.ts also runs in the browser demo.
import { DEFAULT_SETTINGS, type GameSettings } from '@proxytable/shared';
import * as v from './validate.js';

/** What has been chosen. `skipFirstDraw` stays unset until someone picks it. */
export type ChosenSettings = Omit<GameSettings, 'skipFirstDraw'> & { skipFirstDraw?: boolean };

const validLife = (x: unknown): x is number => v.intIn(x, 1, 1000);
const FLAGS = ['autoUntap', 'autoDraw', 'skipFirstDraw'] as const;

/** The choices a game starts with; anything missing or out of range keeps the default. */
export function initialSettings(given: Partial<GameSettings> = {}): ChosenSettings {
  const s = { ...DEFAULT_SETTINGS, ...given };
  const chosen: ChosenSettings = {
    startingLife: validLife(s.startingLife) ? s.startingLife : DEFAULT_SETTINGS.startingLife,
    autoUntap: s.autoUntap === true,
    autoDraw: s.autoDraw === true,
  };
  if (given.skipFirstDraw !== undefined) chosen.skipFirstDraw = given.skipFirstDraw === true;
  return chosen;
}

/** The settings in force: unless chosen, two-player games skip the first draw and pods do not. */
export function settingsFor(chosen: ChosenSettings, players: number): GameSettings {
  return { ...chosen, skipFirstDraw: chosen.skipFirstDraw ?? players <= 2 };
}

/** How one value reads in the log. */
function describe(key: keyof GameSettings, value: number | boolean): string {
  if (key === 'startingLife') return `starting life ${value}`;
  if (key === 'skipFirstDraw') return value ? 'first player skips the first draw' : 'first player draws on the first turn';
  return `automatic ${key === 'autoUntap' ? 'untap' : 'draw'} ${value ? 'on' : 'off'}`;
}

/**
 * Applies a `settings` message: the new choices, and a note for each value in force that changed.
 * Null, with nothing applied, when a field is bad or there is none.
 */
export function changeSettings(
  chosen: ChosenSettings,
  message: Record<string, unknown>,
  players: number,
): { chosen: ChosenSettings; notes: string[] } | null {
  const next: ChosenSettings = { ...chosen };
  let named = 0;
  if (message.startingLife !== undefined) {
    if (!validLife(message.startingLife)) return null;
    next.startingLife = message.startingLife;
    named += 1;
  }
  for (const key of FLAGS) {
    const value = message[key];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') return null;
    next[key] = value;
    named += 1;
  }
  if (named === 0) return null;

  const before = settingsFor(chosen, players);
  const after = settingsFor(next, players);
  const changed = (['startingLife', ...FLAGS] as const).filter((key) => before[key] !== after[key]);
  return { chosen: next, notes: changed.map((key) => describe(key, after[key])) };
}
