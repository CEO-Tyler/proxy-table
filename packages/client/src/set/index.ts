// The set: every border, aura, entrance and attack, seventy a theme. Emojis and UI themes are in
// emoji.ts and uiThemes.ts.
import { SAMPLE_BORDERS } from '../sample/borders.js';
import { LEBRON } from '../sample/lebron.js';
import type { AimCosmetic, AuraCosmetic, FrameCosmetic, GroundCosmetic } from '../cosmetics/types.js';
import { auraOf, borderOf, dress, type Dress } from './frames.js';
import { nameOf, QUALITY } from './names.js';
import { attackOf, entranceOf } from './moves.js';
import { SLOTS_OF_ONE_TYPE, type Slot } from './spec.js';

export type Flavoured<T> = T & { flavour: string };

function all<T extends { name: string; blurb: string }>(prefix: string, salt: number, make: (id: string, name: string, blurb: string, d: Dress) => T): Flavoured<T>[] {
  return SLOTS_OF_ONE_TYPE.map((slot: Slot) => {
    const d = dress(slot, salt);
    return { ...make(`${prefix}-${slot.theme.id}-${slot.tier}-${slot.n}`, nameOf(slot, d.motif.name), QUALITY[slot.tier]!, d), flavour: slot.theme.id };
  });
}

export const BORDERS: readonly Flavoured<FrameCosmetic>[] = all('frame', 0, borderOf);
export const AURAS: readonly Flavoured<AuraCosmetic>[] = all('aura', 1, auraOf);
export const ENTRANCES: readonly Flavoured<GroundCosmetic>[] = all('ground', 2, entranceOf);
export const ATTACKS: readonly Flavoured<AimCosmetic>[] = all('aim', 3, attackOf);

// The hand-made pieces from the sample take the first basketball place of their rarity.
const swap = <T extends { id: string; rarity: string }>(list: readonly Flavoured<T>[], made: T): void => {
  const writable = list as Flavoured<T>[];
  const at = writable.findIndex((i) => i.flavour === 'hoops' && i.rarity === made.rarity);
  writable[at] = { ...made, id: writable[at]!.id, flavour: 'hoops' };
};
for (const border of SAMPLE_BORDERS) swap(BORDERS, border);
swap(ENTRANCES, LEBRON);
