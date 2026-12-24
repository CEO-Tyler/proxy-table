// What the player has: Pizza Rolls (saved as `coins`), what they own and what is equipped. Kept in
// this browser only, so it is not secure: once they cost anything, the server has to keep this.
import { getPref, onPref, setPref } from '../prefs.js';
import { ITEMS, PRICE, itemById } from './catalog.js';
import type { Category } from './types.js';

const KEY = 'store';
/** How many of a kind can be equipped at once. */
export const SLOTS: Record<Category, number> = { border: 1, aura: 1, play: 1, attack: 1, theme: 1, back: 1, emote: 8, sound: 8 };
/** Everyone owns these from the start. */
export const STARTERS: readonly string[] = ['emote-buckets-benny', 'emote-brick-city', 'emote-good-game-gigi', 'emote-goblin-guide-gus', 'sound-buzzer', 'sound-swish'];

interface Saved {
  coins: number;
  owned: string[];
  equipped: Partial<Record<Category, string[]>>;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function load(): Saved {
  const raw = getPref<Partial<Saved>>(KEY, {});
  const equipped: Saved['equipped'] = {};
  for (const [category, ids] of Object.entries(raw.equipped ?? { emote: STARTERS.slice(0, 4), sound: STARTERS.slice(4) })) {
    equipped[category as Category] = strings(ids).filter((id) => itemById(id)?.category === category);
  }
  // Emotes that were replaced must not leave the picker empty.
  if (strings(raw.equipped?.emote).length && !equipped.emote?.length) equipped.emote = STARTERS.slice(0, 4);
  return { coins: typeof raw.coins === 'number' && Number.isFinite(raw.coins) ? Math.max(0, raw.coins) : 0, owned: strings(raw.owned), equipped };
}

const save = (state: Saved): void => setPref(KEY, state);

export const coins = (): number => load().coins;
export const owns = (id: string): boolean => STARTERS.includes(id) || load().owned.includes(id);
export const equipped = (category: Category): string[] => load().equipped[category] ?? [];
export const isEquipped = (id: string): boolean => {
  const item = itemById(id);
  return !!item && equipped(item.category).includes(id);
};
export const onWallet = (fn: () => void): (() => void) => onPref(KEY, fn);

/** For whatever ends up paying out: finishing a match, winning, a daily bonus. */
export function earn(amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const state = load();
  state.coins += Math.floor(amount);
  save(state);
}

export type Bought = 'bought' | 'owned' | 'chest-only' | 'short' | 'unknown';

export function buy(id: string): Bought {
  const item = itemById(id);
  if (!item) return 'unknown';
  if (owns(id)) return 'owned';
  const price = PRICE[item.rarity];
  if (price === null) return 'chest-only';
  const state = load();
  if (state.coins < price) return 'short';
  state.coins -= price;
  state.owned.push(id);
  save(state);
  return 'bought';
}

/** Hands over an item for nothing, as a chest does. True if it was not owned already. */
export function grant(id: string): boolean {
  if (!itemById(id) || owns(id)) return false;
  const state = load();
  state.owned.push(id);
  save(state);
  return true;
}

/** Equips or takes off. A full row of emotes or sounds drops the oldest. */
export function toggle(id: string): void {
  const item = itemById(id);
  if (!item || !owns(id)) return;
  const state = load();
  const current = state.equipped[item.category] ?? [];
  state.equipped[item.category] = current.includes(id) ? current.filter((x) => x !== id) : [...current, id].slice(-SLOTS[item.category]);
  save(state);
}

/** Demo only: owns the lot without paying. */
export function unlockAll(): void {
  const state = load();
  state.owned = ITEMS.map((i) => i.id);
  save(state);
}

export function resetWallet(): void {
  setPref(KEY, undefined);
}
