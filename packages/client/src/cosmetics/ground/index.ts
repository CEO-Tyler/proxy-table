import type { GroundCosmetic } from '../types.js';
import { ARCANE } from './arcane.js';
import { FROST } from './frost.js';
import { MOLTEN } from './molten.js';
import { VOID } from './void.js';
import { WILD } from './wild.js';

/** The "card played" ground effects, commonest first. */
export const GROUND: readonly GroundCosmetic[] = [WILD, FROST, MOLTEN, ARCANE, VOID];
