import { PACK_ENTRANCES } from '../packs/entrances.js';
import { retier } from '../rarity.js';
import type { GroundCosmetic } from '../types.js';
import { ARCANE } from './arcane.js';
import { restage } from './classicScenes.js';
import { EXTRA_GROUND } from './extra.js';
import { FROST } from './frost.js';
import { MOLTEN } from './molten.js';
import { MORE_GROUND } from './more.js';
import { VOID } from './void.js';
import { WILD } from './wild.js';

/** The "card played" animations. */
export const GROUND: readonly GroundCosmetic[] = [...retier([WILD, FROST, MOLTEN, ARCANE, VOID, ...MORE_GROUND, ...EXTRA_GROUND]).map(restage), ...PACK_ENTRANCES];
