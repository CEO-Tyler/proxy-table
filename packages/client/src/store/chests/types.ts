// What a chest is, and the list of all of them. Art, loot and the opening all build on this.
import type { Rarity, StoreItem } from '../types.js';

export type ChestTheme = 'magic' | 'scrolls' | 'hoops' | 'usa' | 'original' | 'universal';
export type ChestTier = Extract<Rarity, 'rare' | 'epic' | 'super-epic' | 'legendary' | 'super-legendary' | 'super-epic-legendary'>;

export const CHEST_THEMES: readonly { id: ChestTheme; label: string; name: string }[] = [
  { id: 'magic', label: 'Magic', name: 'Planeswalker' },
  { id: 'scrolls', label: 'Elder Scrolls', name: 'Dragonborn' },
  { id: 'hoops', label: 'Basketball', name: 'Courtside' },
  { id: 'usa', label: 'America', name: 'Liberty' },
  { id: 'original', label: 'Original', name: 'Tinker' },
  { id: 'universal', label: 'Universal', name: 'Omni' },
];

/** Lowest first. */
export const CHEST_TIERS: readonly { id: ChestTier; label: string }[] = [
  { id: 'rare', label: 'Rare' },
  { id: 'epic', label: 'Epic' },
  { id: 'super-epic', label: 'Super Epic' },
  { id: 'legendary', label: 'Legendary' },
  { id: 'super-legendary', label: 'Super Legendary' },
  { id: 'super-epic-legendary', label: 'Super Epic Legendary' },
];

export interface Chest {
  id: string;
  theme: ChestTheme;
  tier: ChestTier;
  name: string;
}

export const CHESTS: readonly Chest[] = CHEST_THEMES.flatMap((theme) =>
  CHEST_TIERS.map((tier) => ({ id: `chest-${theme.id}-${tier.id}`, theme: theme.id, tier: tier.id, name: `${tier.label} ${theme.name} Chest` })),
);

/** What came out. `duplicate` when it was owned already. */
export interface Pull {
  item: StoreItem;
  duplicate: boolean;
}

/** How far along a chest is; drawn by art.ts, driven by the grid and the opening. */
export interface ChestPose {
  /** Milliseconds since it appeared, for idle motion. */
  t: number;
  /** 0..1 while it shakes and fills with light before opening. */
  charge: number;
  /** 0 shut, 1 lid fully thrown back. */
  open: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
