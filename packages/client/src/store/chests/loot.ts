// What comes out of a chest: its own tier or better, from its own theme, across every category.
import { tierOf } from '../../cosmetics/rarity.js';
import { CATEGORIES, ITEMS } from '../catalog.js';
import type { Rarity, StoreItem } from '../types.js';
import { grant, owns } from '../wallet.js';
import { CHEST_TIERS, type Chest, type ChestTheme, type ChestTier, type Pull } from './types.js';

/** From the chest's own tier upward, cut off at the top tier and shared out to 100%. */
const WEIGHTS = [100, 28, 8.5, 2.6, 0.8, 0.2];

/** Per cent, lowest rarity first; adds up to 100. */
export function odds(tier: ChestTier): readonly { rarity: Rarity; chance: number }[] {
  const tiers = CHEST_TIERS.slice(CHEST_TIERS.findIndex((t) => t.id === tier));
  const total = tiers.reduce((sum, _, i) => sum + WEIGHTS[i]!, 0);
  return tiers.map((t, i) => ({ rarity: t.id, chance: (WEIGHTS[i]! / total) * 100 }));
}

/** Everything a chest of this theme can give at this rarity. Nothing at or below uncommon. */
export function poolOf(theme: ChestTheme, rarity: Rarity): readonly StoreItem[] {
  if (tierOf(rarity) <= tierOf('uncommon')) return [];
  return ITEMS.filter((i) => i.rarity === rarity && (theme === 'universal' || (i.flavour ?? 'original') === theme));
}

const oneOf = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** Draws the rarity by its odds, then a category, then an item: a new one if that category has any. */
export function roll(chest: Chest, random: () => number = Math.random): StoreItem {
  const table = odds(chest.tier)
    .map((o) => ({ ...o, pool: poolOf(chest.theme, o.rarity) }))
    .filter((o) => o.pool.length);
  if (!table.length) throw new Error(`${chest.name} has nothing in it`);
  let left = random() * table.reduce((sum, o) => sum + o.chance, 0);
  const { pool } = table.find((o) => (left -= o.chance) < 0) ?? table[table.length - 1]!;
  const category = oneOf(CATEGORIES.filter((c) => pool.some((i) => i.category === c.id)), random);
  const items = pool.filter((i) => i.category === category.id);
  const unowned = items.filter((i) => !owns(i.id));
  return oneOf(unowned.length ? unowned : items, random);
}

/** Rolls and hands the item over. */
export function openChest(chest: Chest, random: () => number = Math.random): Pull {
  const item = roll(chest, random);
  return { item, duplicate: !grant(item.id) };
}
