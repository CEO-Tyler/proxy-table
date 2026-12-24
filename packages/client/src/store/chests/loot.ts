// What comes out of a chest. The drop rates and the roll are shared with the server; this adds the
// store's full items, and the testing screen's free chests.
import { entriesOf, rollChest, type ChestTheme, type Rarity } from '@proxytable/shared';
import { itemById } from '../catalog.js';
import type { StoreItem } from '../types.js';
import { grant, owns } from '../wallet.js';
import type { Chest, Pull } from './types.js';

export { DROPS } from '@proxytable/shared';

/** Everything a chest of this theme can give at this rarity. */
export const poolOf = (theme: ChestTheme, rarity: Rarity): readonly StoreItem[] => entriesOf(theme, rarity).map((e) => itemById(e.id)!);

export const roll = (chest: Chest, random: () => number = Math.random): StoreItem => itemById(rollChest(chest, owns, random).id)!;

/** Testing only: a chest nobody had to earn. */
export function openChest(chest: Chest, random: () => number = Math.random): Pull {
  const item = roll(chest, random);
  return { item, duplicate: !grant(item.id) };
}
