// Everything on sale, in one list.
import { AIM } from '../cosmetics/aim/index.js';
import { AURAS } from '../cosmetics/auras/index.js';
import { FRAMES } from '../cosmetics/frames/index.js';
import { GROUND } from '../cosmetics/ground/index.js';
import { FLAVOURS } from '../cosmetics/packs/themes.js';
import { TIERS } from '../cosmetics/rarity.js';
import { BACKS } from './content/backs.js';
import { EMOTES } from './content/emotes.js';
import { SOUNDS } from './content/sounds.js';
import { THEMES } from './content/themes.js';
import type { Category, Rarity, StoreItem } from './types.js';

export const CURRENCY = 'Pizza Rolls';

/** Null: not for sale, chests only. */
export const PRICE = Object.fromEntries(TIERS.map((t) => [t.id, t.price])) as Record<Rarity, number | null>;

export const CATEGORIES: readonly { id: Category; label: string; note: string }[] = [
  { id: 'border', label: 'Borders', note: 'Worn round a card. Try them in the card playground; they are not shown in real matches yet.' },
  { id: 'aura', label: 'Auras', note: 'Sits behind a card, with or without a border. Not shown in real matches yet.' },
  { id: 'play', label: 'Entrances', note: 'Plays when the card lands. Point at one to replay it. Not shown in real matches yet.' },
  { id: 'attack', label: 'Attacks', note: 'Your line while aiming, and the hit. Point at one to replay it. Not shown in real matches yet.' },
  { id: 'emote', label: 'Emojis', note: 'Equip up to 8, then send them from the chat box during a match.' },
  { id: 'sound', label: 'Soundboard', note: 'Equip up to 8, then fire them from the chat box during a match.' },
  { id: 'theme', label: 'UI themes', note: 'Equip one and the whole app changes colour. Only you see it.' },
  { id: 'back', label: 'Card backs', note: 'Equip one and face-down cards and decks use it on your screen.' },
];

/** The original set had nothing in the top tier, which would leave its best chest empty. */
const TOP_ORIGINALS = new Set(['frame-accretion', 'aura-powered-up', 'ground-goat', 'aim-dragonfire', 'theme-prismatic', 'back-founders-edition', 'sound-victory']);

const tag = (category: Category, list: readonly { id: string; name: string; rarity: Rarity; blurb: string; flavour?: string }[], added: number): StoreItem[] =>
  // The last `added` of each list are the second set, a quarter per theme (the generators alternate or group them).
  list.map(({ id, name, rarity, blurb, flavour }, i) => {
    const n = i - (list.length - added);
    const theme = flavour ?? (n < 0 ? undefined : FLAVOURS[category === 'theme' || category === 'sound' ? Math.floor(n / (added / 4)) : n % 4]);
    const tier: Rarity = TOP_ORIGINALS.has(id) ? 'super-epic-legendary' : rarity;
    return theme ? { id, category, name, rarity: tier, blurb, flavour: theme } : { id, category, name, rarity: tier, blurb };
  });

export const ITEMS: readonly StoreItem[] = [
  ...tag('border', FRAMES, 300),
  ...tag('aura', AURAS, 150),
  ...tag('play', GROUND, 200),
  ...tag('attack', AIM, 300),
  ...tag('emote', EMOTES, 50),
  ...tag('sound', SOUNDS, 200),
  ...tag('theme', THEMES, 100),
  ...tag('back', BACKS, 100),
];

export const itemById = (id: string): StoreItem | undefined => ITEMS.find((i) => i.id === id);
