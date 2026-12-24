import { CLASSIC_ATTACKS } from '../moves/classics.js';
import { PACK_ATTACKS } from '../moves/pack.js';
import type { AimCosmetic } from '../types.js';

export const AIM: readonly AimCosmetic[] = [...CLASSIC_ATTACKS, ...PACK_ATTACKS];
