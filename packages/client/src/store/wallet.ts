// What the player has: Pizza Rolls, what they own and what is equipped. Read from their profile
// (progress/profile.ts).
import { STARTERS, copiesOf, grantItem, ownsItem, type Bought } from '@proxytable/shared';
import { act, changeLocal, onProfile, profile, resetLocal } from '../progress/profile.js';
import { ITEMS, itemById } from './catalog.js';
import type { Category } from './types.js';

export { SLOTS, STARTERS, type Bought } from '@proxytable/shared';

export const coins = (): number => profile().rolls;
export const owns = (id: string): boolean => STARTERS.includes(id) || ownsItem(profile(), id);
/** The ids in use, without a wheel's empty positions. */
export const equipped = (category: Category): string[] => (profile().equipped[category] ?? []).filter(Boolean);
export const copies = (id: string): number => copiesOf(profile(), id);
export const isEquipped = (id: string): boolean => {
  const item = itemById(id);
  return !!item && equipped(item.category).includes(id);
};
export const onWallet = (fn: () => void): (() => void) => onProfile(fn);

/** Null when it could not be asked. */
export const buy = (id: string): Promise<Bought | null> => act({ k: 'buy', item: id }).then((r) => r.bought ?? null);

/** Equips or takes off. */
export const toggle = (id: string): Promise<void> => act({ k: 'equip', item: id }).then(() => undefined);

// ---- testing screen and demos only -------------------------------------------------------------

export function earn(amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  changeLocal((p) => (p.rolls += Math.floor(amount)));
}
export const grant = (id: string): boolean => changeLocal((p) => grantItem(p, id));
export const unlockAll = (): void => void changeLocal((p) => (p.owned = ITEMS.map((i) => i.id)));
export const resetWallet = (): void => resetLocal();
