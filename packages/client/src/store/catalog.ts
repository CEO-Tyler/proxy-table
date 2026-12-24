// Everything on sale, in one list.
import { AIM } from '../cosmetics/aim/index.js';
import { AURAS } from '../cosmetics/auras/index.js';
import { FRAMES } from '../cosmetics/frames/index.js';
import { GROUND } from '../cosmetics/ground/index.js';
import { BACKS } from './content/backs.js';
import { EMOTES } from './content/emotes.js';
import { SOUNDS } from './content/sounds.js';
import { THEMES } from './content/themes.js';
import type { Category, Rarity, StoreItem } from './types.js';

export const CURRENCY = 'Coins';

export const PRICE: Record<Rarity, number> = { common: 200, rare: 500, epic: 1200, legendary: 2500 };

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

const tag = (category: Category, list: readonly { id: string; name: string; rarity: Rarity; blurb: string }[]): StoreItem[] =>
  list.map(({ id, name, rarity, blurb }) => ({ id, category, name, rarity, blurb }));

export const ITEMS: readonly StoreItem[] = [
  ...tag('border', FRAMES),
  ...tag('aura', AURAS),
  ...tag('play', GROUND),
  ...tag('attack', AIM),
  ...tag('emote', EMOTES),
  ...tag('sound', SOUNDS),
  ...tag('theme', THEMES),
  ...tag('back', BACKS),
];

export const itemById = (id: string): StoreItem | undefined => ITEMS.find((i) => i.id === id);
