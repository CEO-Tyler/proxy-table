// Which items a store search shows.
import { FLAVOUR_LABEL, type Flavour } from '../cosmetics/packs/themes.js';
import { STORE_TIERS } from './rarities.js';
import type { StoreItem } from './types.js';

/** Every word typed must be found in the item's name, description, theme or rarity. */
export function matches(item: StoreItem, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const theme = item.flavour ? FLAVOUR_LABEL[item.flavour as Flavour] : 'Original';
  const tier = STORE_TIERS.find((t) => t.id === item.rarity)!.label;
  const text = `${item.name} ${item.blurb} ${theme} ${tier}`.toLowerCase();
  return words.every((w) => text.includes(w));
}
