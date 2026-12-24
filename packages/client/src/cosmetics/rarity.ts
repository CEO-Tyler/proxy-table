// The nine tiers, lowest first. `price` is what the store asks in Pizza Rolls; null is never sold
// (those come out of chests only, at the odds in store/chests/loot.ts). `drop` is per cent and adds
// up to 100.
export const TIERS = [
  { id: 'generic', label: 'Generic', price: 500, drop: 30, color: '#8b93a7' },
  { id: 'common', label: 'Common', price: 1250, drop: 24, color: '#c9d1e0' },
  { id: 'uncommon', label: 'Uncommon', price: 2000, drop: 18, color: '#5fd07a' },
  { id: 'rare', label: 'Rare', price: null, drop: 12, color: '#4a9dff' },
  { id: 'epic', label: 'Epic', price: null, drop: 7, color: '#b45cff' },
  { id: 'super-epic', label: 'Super Epic', price: null, drop: 4.5, color: '#ff4fc3' },
  { id: 'legendary', label: 'Legendary', price: null, drop: 2.5, color: '#ffae22' },
  { id: 'super-legendary', label: 'Super Legendary', price: null, drop: 1.5, color: '#ff5136' },
  { id: 'super-epic-legendary', label: 'Super Epic Legendary', price: null, drop: 0.5, color: '#4dfff0' },
] as const;

export type Rarity = (typeof TIERS)[number]['id'];

export const tierOf = (rarity: Rarity): number => TIERS.findIndex((t) => t.id === rarity);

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
