// The level curve and the dividers drawn across the XP bar.

/** XP for winning, before the streak multiplier. Also what it takes to reach level 1. */
export const WIN_XP = 50;
/** The least a finished game is worth. */
export const FLOOR_XP = 10;

/** XP needed to go from `level - 1` to `level`: 50 for level 1, then 100, 200, 300 and so on. */
export const costOf = (level: number): number => (level <= 1 ? WIN_XP : (level - 1) * 100);

/** How much XP each divider stands for on a bar `needed` long, so the bar never turns to fuzz. */
export const dividerStep = (needed: number): number => (needed <= 600 ? 50 : needed <= 3000 ? 100 : 1000);

/** Where the dividers go, as fractions of the bar. */
export function dividers(needed: number): number[] {
  const step = dividerStep(needed);
  const out: number[] = [];
  for (let xp = step; xp < needed; xp += step) out.push(xp / needed);
  return out;
}
