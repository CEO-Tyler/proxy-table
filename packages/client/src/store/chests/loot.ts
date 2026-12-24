// What comes out of a chest: any of the six rarities, from its own theme, across every category.
import { CATEGORIES, ITEMS } from '../catalog.js';
import type { Rarity, StoreItem } from '../types.js';
import { grant, owns } from '../wallet.js';
import type { Chest, ChestTheme, Pull } from './types.js';

/** Per cent. Placeholder drop rates, to be settled later: this is the one place to change them. */
export const DROPS: readonly { rarity: Rarity; chance: number }[] = [
  { rarity: 'common', chance: 50 },
  { rarity: 'uncommon', chance: 25 },
  { rarity: 'rare', chance: 13 },
  { rarity: 'epic', chance: 7 },
  { rarity: 'legendary', chance: 4 },
  { rarity: 'super-epic-legendary', chance: 1 },
];

/** Everything a chest of this theme can give at this rarity. */
export function poolOf(theme: ChestTheme, rarity: Rarity): readonly StoreItem[] {
  return ITEMS.filter((i) => i.rarity === rarity && (theme === 'universal' || i.flavour === theme));
}

const oneOf = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** Draws the rarity by its odds, then a category, then an item: a new one if that category has any. */
export function roll(chest: Chest, random: () => number = Math.random): StoreItem {
  let left = random() * 100;
  const { rarity } = DROPS.find((o) => (left -= o.chance) < 0) ?? DROPS[0]!;
  const pool = poolOf(chest.theme, rarity);
  if (!pool.length) throw new Error(`${chest.name} has nothing ${rarity} in it`);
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
