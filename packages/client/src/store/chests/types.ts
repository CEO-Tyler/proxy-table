// What a chest is, and the list of all of them. Art, loot and the opening all build on this.
import type { StoreItem } from '../types.js';

export { CHESTS, CHEST_THEMES, CHEST_TIERS, type Chest, type ChestTheme, type ChestTier } from '@proxytable/shared';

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
