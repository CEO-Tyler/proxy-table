// What the server needs to know of the store: tiers, prices, chests and every item's id, category,
// rarity and theme (items.ts, generated from the client's catalogue). No pictures, no sounds.
import { ITEM_LINES } from './items.js';

// The nine tiers, lowest first. `price` is what the store asks in Pizza Rolls; null is never sold
// (those come out of chests only). `drop` is per cent and adds up to 100.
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

/** In the order a chest picks among them. */
export const CATEGORY_IDS = ['border', 'aura', 'play', 'attack', 'emote', 'sound', 'theme', 'back'] as const;
export type Category = (typeof CATEGORY_IDS)[number];

/** How many of a kind can be equipped at once. */
export const SLOTS: Record<Category, number> = { border: 1, aura: 1, play: 1, attack: 1, theme: 1, back: 1, emote: 6, sound: 6 };
/** The kinds a card wears. They are owned in copies and put on a card, not equipped. */
export const CARD_KINDS = ['border', 'aura', 'play', 'attack'] as const;
export type LookKind = (typeof CARD_KINDS)[number];
/** What one card wears: item ids. */
export type Look = Partial<Record<LookKind, string>>;
/** The kinds with a wheel of numbered positions; '' in the list is an empty one. */
export const WHEEL_KINDS = ['emote', 'sound'] as const;
export type WheelKind = (typeof WHEEL_KINDS)[number];
export const isCardKind = (c: Category): c is LookKind => (CARD_KINDS as readonly string[]).includes(c);
export const isWheelKind = (c: Category): c is WheelKind => (WHEEL_KINDS as readonly string[]).includes(c);
/** Everyone owns these from the start. */
export const STARTERS: readonly string[] = ['emote-hoops-2-0', 'emote-scrolls-2-0', 'emote-usa-2-0', 'emote-magic-2-0', 'sound-buzzer', 'sound-swish'];

export interface ItemEntry {
  id: string;
  category: Category;
  rarity: Rarity;
  /** Absent on the original items. */
  flavour?: string;
}

export const ITEM_ENTRIES: readonly ItemEntry[] = CATEGORY_IDS.flatMap((category) =>
  ITEM_LINES[category].split(' ').map((line) => {
    const [id, tier, flavour] = line.split(':') as [string, string, string?];
    const rarity = TIERS[Number(tier)]!.id;
    return flavour ? { id, category, rarity, flavour } : { id, category, rarity };
  }),
);

const BY_ID = new Map(ITEM_ENTRIES.map((i) => [i.id, i]));
export const itemEntry = (id: string): ItemEntry | undefined => BY_ID.get(id);

// 'original' has no chest any more; its painting is still in the art.
export type ChestTheme = 'magic' | 'scrolls' | 'hoops' | 'usa' | 'original' | 'universal';
export type ChestTier = Extract<Rarity, 'rare' | 'epic' | 'super-epic' | 'legendary' | 'super-legendary' | 'super-epic-legendary'>;

export const CHEST_THEMES: readonly { id: ChestTheme; label: string; name: string }[] = [
  { id: 'magic', label: 'Magic', name: 'Planeswalker' },
  { id: 'scrolls', label: 'Elder Scrolls', name: 'Dragonborn' },
  { id: 'hoops', label: 'Basketball', name: 'Courtside' },
  { id: 'usa', label: 'America', name: 'Liberty' },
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

/** One chest a theme, and one holding everything. The tier only picks how the chest is painted. */
export const CHESTS: readonly Chest[] = CHEST_THEMES.map((theme) => ({ id: `chest-${theme.id}`, theme: theme.id, tier: 'legendary', name: `${theme.name} Chest` }));

/** A chest saved when every theme had six tiers becomes its theme's chest; anything else is not one. */
export function chestId(id: string): string | null {
  if (CHESTS.some((c) => c.id === id)) return id;
  const old = /^chest-([a-z]+)-(rare|epic|super-epic|legendary|super-legendary|super-epic-legendary)$/.exec(id);
  if (!old) return null;
  return CHESTS.find((c) => c.theme === old[1])?.id ?? 'chest-universal';
}

/** What a chest gives, in per cent. Placeholder drop rates: this is the one place to change them. */
export const DROPS: readonly { rarity: Rarity; chance: number }[] = [
  { rarity: 'common', chance: 50 },
  { rarity: 'uncommon', chance: 25 },
  { rarity: 'rare', chance: 13 },
  { rarity: 'epic', chance: 7 },
  { rarity: 'legendary', chance: 4 },
  { rarity: 'super-epic-legendary', chance: 1 },
];

/** Everything a chest of this theme can give at this rarity. */
export function entriesOf(theme: ChestTheme, rarity: Rarity): readonly ItemEntry[] {
  return ITEM_ENTRIES.filter((i) => i.rarity === rarity && (theme === 'universal' || i.flavour === theme));
}

const oneOf = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;

/** Draws the rarity by its odds, then a category, then an item: a new one if that category has any. */
export function rollChest(chest: Chest, owns: (id: string) => boolean, random: () => number = Math.random): ItemEntry {
  let left = random() * 100;
  const { rarity } = DROPS.find((o) => (left -= o.chance) < 0) ?? DROPS[0]!;
  const pool = entriesOf(chest.theme, rarity);
  if (!pool.length) throw new Error(`${chest.name} has nothing ${rarity} in it`);
  const category = oneOf(CATEGORY_IDS.filter((c) => pool.some((i) => i.category === c)), random);
  const items = pool.filter((i) => i.category === category);
  const unowned = items.filter((i) => !owns(i.id));
  return oneOf(unowned.length ? unowned : items, random);
}
