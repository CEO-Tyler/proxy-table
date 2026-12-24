// The six rarities of the store, and where the older nine land on them.
import { TIERS } from '../cosmetics/rarity.js';
import { RARITIES } from '../set/spec.js';
import type { Rarity } from './types.js';

export const STORE_TIERS = RARITIES.map((id) => TIERS.find((t) => t.id === id)!);

const CONDENSE: Partial<Record<Rarity, Rarity>> = { generic: 'common', 'super-epic': 'epic', 'super-legendary': 'legendary' };
export const condense = (rarity: Rarity): Rarity => CONDENSE[rarity] ?? rarity;
