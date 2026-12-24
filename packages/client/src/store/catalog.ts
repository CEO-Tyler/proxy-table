// Everything on sale, in one list: the set, and the soundboard and card backs condensed onto its
// six rarities.
import { TIERS } from '../cosmetics/rarity.js';
import { FLAVOURS } from '../cosmetics/packs/themes.js';
import { ATTACKS, AURAS, BORDERS, ENTRANCES } from '../set/index.js';
import { BACKS } from './content/backs.js';
import { EMOTES } from './content/emotes.js';
import { SOUNDS } from './content/sounds.js';
import { THEMES } from './content/themes.js';
import { condense } from './rarities.js';
import type { Category, Rarity, StoreItem } from './types.js';

export const CURRENCY = 'Pizza Rolls';

/** Null: not for sale, crates only. */
export const PRICE = Object.fromEntries(TIERS.map((t) => [t.id, t.price])) as Record<Rarity, number | null>;

export const CATEGORIES: readonly { id: Category; label: string; note: string }[] = [
  { id: 'border', label: 'Borders', note: 'Worn round a card. Not shown in real matches yet.' },
  { id: 'aura', label: 'Auras', note: 'Sits behind a card, with or without a border. Not shown in real matches yet.' },
  { id: 'play', label: 'Entrances', note: 'Plays when the card lands. Point at one to replay it. Not shown in real matches yet.' },
  { id: 'attack', label: 'Attacks', note: 'Your line while aiming, and the hit. Point at one to replay it. Not shown in real matches yet.' },
  { id: 'emote', label: 'Emojis', note: 'Equip up to 8, then send them from the chat box during a match.' },
  { id: 'sound', label: 'Soundboard', note: 'Equip up to 8, then fire them from the chat box during a match.' },
  { id: 'theme', label: 'UI themes', note: 'Equip one and the whole app changes. Only you see it.' },
  { id: 'back', label: 'Card backs', note: 'Equip one and face-down cards and decks use it on your screen.' },
];

type Listed = { id: string; name: string; rarity: Rarity; blurb: string; flavour?: string };
const tag = (category: Category, list: readonly Listed[]): StoreItem[] =>
  list.map(({ id, name, rarity, blurb, flavour }) => ({ id, category, name, rarity: condense(rarity), blurb, flavour: flavour ?? 'magic' }));

/** Sounds and backs: the last `added` of each are the themed ones. The rest belong to Magic. */
const themed = (list: readonly Listed[], added: number, themeOf: (n: number) => number): Listed[] =>
  list.map((item, i) => {
    const n = i - (list.length - added);
    return n < 0 || item.flavour ? item : { ...item, flavour: FLAVOURS[themeOf(n)]! };
  });

export const ITEMS: readonly StoreItem[] = [
  ...tag('border', BORDERS),
  ...tag('aura', AURAS),
  ...tag('play', ENTRANCES),
  ...tag('attack', ATTACKS),
  ...tag('emote', EMOTES),
  ...tag('sound', themed(SOUNDS, 200, (n) => Math.floor(n / 50))),
  ...tag('theme', THEMES),
  ...tag('back', themed(BACKS, 100, (n) => n % 4)),
];

const BY_ID = new Map(ITEMS.map((i) => [i.id, i]));
export const itemById = (id: string): StoreItem | undefined => BY_ID.get(id);
