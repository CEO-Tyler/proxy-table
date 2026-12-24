// The shape of the set: four themes, six rarities, and how many of each rarity every theme has in
// every drop type.
import type { Rarity } from '../cosmetics/types.js';

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'super-epic-legendary'] as const satisfies readonly Rarity[];
/** Per theme, per drop type. */
export const COUNTS = [25, 15, 10, 10, 5, 5] as const;

export type SetTheme = 'hoops' | 'scrolls' | 'usa' | 'magic';

export interface ThemeKit {
  id: SetTheme;
  label: string;
  /** Three colours each: bright, second, and a deep one for edges and shade. */
  palettes: readonly (readonly [string, string, string])[];
  /** What an entrance or an attack shouts. */
  shouts: readonly string[];
  /** Words on a top-tier banner, one for each of its five. */
  banners: readonly string[];
  /** Places, for naming UI themes: ten of them. */
  places: readonly string[];
}

export const THEMES: readonly ThemeKit[] = [
  {
    id: 'hoops', label: 'Basketball',
    palettes: [['#ff8c1a', '#2f6fe0', '#2a1002'], ['#fdb927', '#9a5cd8', '#1c0b38'], ['#ff3b47', '#f4f4f8', '#2a0508'], ['#3ddc84', '#f5e6a8', '#04240f'], ['#3fa9ff', '#ff6a3d', '#06182e'], ['#ff66c4', '#56d4ff', '#2a0824'], ['#e8d9a0', '#c8102e', '#14100a']],
    shouts: ['SWISH!', 'BOOM!', 'AND ONE!', 'SPLASH!', 'GET OUT!', 'BUCKETS!', 'DAGGER!'],
    banners: ['G . O . A . T', 'MAMBA', 'THE DYNASTY', 'CHEF CURRY', 'HIS AIRNESS'],
    places: ['Blacktop', 'Locker Room', 'Hardwood', 'Rucker Park', 'Courtside', 'Jumbotron', 'Draft Night', 'Buzzer', 'Parquet', 'Finals'],
  },
  {
    id: 'scrolls', label: 'Elder Scrolls',
    palettes: [['#d8b45a', '#4a6a8a', '#141a26'], ['#7ad0ff', '#e8f4ff', '#0a2238'], ['#ff5a3a', '#ffb04a', '#2a0802'], ['#8fc77a', '#d9b56a', '#10200c'], ['#a86cff', '#ff6adf', '#1c0a3a'], ['#c9a227', '#7a1a1a', '#1a0c04'], ['#5ee7d0', '#2a7ab8', '#04201c']],
    shouts: ['FUS RO DAH!', 'DOVAHKIIN!', 'SKYRIM!', 'YOL!', 'BY SHOR!', 'CRITICAL!', 'LEVEL UP!'],
    banners: ['DOVAHKIIN', 'SOVNGARDE', 'ALDUIN', 'NEREVAR', 'THE GREYBEARDS'],
    places: ['Whiterun', 'Solitude', 'Windhelm', 'Riften', 'Markarth', 'Winterhold', 'Riverwood', 'Blackreach', 'Vivec', 'Sovngarde'],
  },
  {
    id: 'usa', label: 'America',
    palettes: [['#e3233b', '#f4f6ff', '#0a1f5c'], ['#3a6ae8', '#ffffff', '#1a0a2a'], ['#ffd23f', '#e3233b', '#14203a'], ['#c8783a', '#f2d9a8', '#2a1404'], ['#4fbf7a', '#ffe278', '#06281a'], ['#ff7a2a', '#8fd0ff', '#1c1030'], ['#b8c4d8', '#c41e32', '#101828']],
    shouts: ['FREEDOM!', 'YEEHAW!', 'BOOYAH!', 'HUZZAH!', 'LET IT RING!', 'BIG STICK!', 'ALL CAPS!'],
    banners: ['LIBERTY', 'E PLURIBUS UNUM', 'THE FOUNDERS', 'MANIFEST', 'OLD GLORY'],
    places: ['Texas', 'New York', 'Grand Canyon', 'Route 66', 'Alaska', 'Yellowstone', 'Philadelphia', 'New Orleans', 'Vegas', 'Capitol Hill'],
  },
  {
    id: 'magic', label: 'Magic',
    palettes: [['#f8e7a0', '#d8c27a', '#3a3018'], ['#3fa9ff', '#a8e0ff', '#06223e'], ['#a86cff', '#6a3a8a', '#10041c'], ['#ff5a3a', '#ffb04a', '#300802'], ['#4fd66a', '#c8f08a', '#04240c'], ['#ff6ad0', '#7affe0', '#1a0630'], ['#ffd35a', '#7ad0ff', '#141030']],
    shouts: ['COUNTERED!', 'TOPDECK!', 'RESOLVES!', 'LETHAL!', 'MILLED!', 'UNTAP!', 'RESPOND?'],
    banners: ['PLANESWALKER', 'THE SPARK', 'MYTHIC RARE', 'ELDRAZI', 'THE MULTIVERSE'],
    places: ['Academy', 'Swamp', 'Island', 'Mountain', 'Forest', 'Plains', 'Phyrexia', 'Zendikar', 'Ravnica', 'The Void'],
  },
];

export interface Slot {
  theme: ThemeKit;
  /** 0 common to 5 super epic legendary. */
  tier: number;
  /** Which one of that theme and tier. */
  n: number;
  rarity: Rarity;
}

/** Every slot of one drop type: 70 a theme. */
export const SLOTS_OF_ONE_TYPE: readonly Slot[] = THEMES.flatMap((theme) => COUNTS.flatMap((count, tier) => Array.from({ length: count }, (_, n) => ({ theme, tier, n, rarity: RARITIES[tier]! }))));
