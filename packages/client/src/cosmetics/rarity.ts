// The nine tiers live in shared/src/progress/catalog.ts, which the server reads too.
import { TIERS, type Rarity } from '@proxytable/shared';

export { TIERS, tierOf, type Rarity } from '@proxytable/shared';

/** Where each of the old four tiers goes: its items alternate between two of the nine. */
const SPLIT: Record<string, readonly [Rarity, Rarity]> = {
  common: ['generic', 'common'],
  rare: ['uncommon', 'rare'],
  epic: ['epic', 'super-epic'],
  legendary: ['legendary', 'super-legendary'],
};

/** Moves a list written with the old four tiers onto the nine. */
export function retier<T extends { rarity: Rarity }>(items: readonly T[]): T[] {
  const seen: Record<string, number> = {};
  return items.map((item) => {
    const split = SPLIT[item.rarity];
    if (!split) return item;
    const n = (seen[item.rarity] = (seen[item.rarity] ?? 0) + 1);
    return { ...item, rarity: split[n % 2 === 1 ? 1 : 0] };
  });
}

/** How `n` new items spread over the tiers: the higher the tier, the fewer. Lowest first. */
export function spread(n: number): Rarity[] {
  const share = [0.19, 0.18, 0.16, 0.14, 0.11, 0.09, 0.065, 0.04, 0.025];
  const counts = share.map((s) => Math.floor(s * n));
  for (let i = 0, left = n - counts.reduce((a, b) => a + b, 0); left > 0; i++, left--) counts[i % 9]! += 1;
  return TIERS.flatMap((t, i) => Array.from({ length: counts[i]! }, () => t.id));
}
