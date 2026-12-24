import type { Category } from '@proxytable/shared';
import type { Rarity } from '../cosmetics/types.js';

export type { Rarity };

export type { Category } from '@proxytable/shared';

export interface StoreItem {
  /** Unique across the whole store; saved as owned. */
  id: string;
  category: Category;
  name: string;
  rarity: Rarity;
  blurb: string;
  /** The theme of the second set; absent on the original items. */
  flavour?: string;
}
