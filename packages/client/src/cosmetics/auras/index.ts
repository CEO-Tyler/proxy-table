import { PACK_AURAS } from '../packs/auras.js';
import type { AuraCosmetic } from '../types.js';
import { BASE_AURAS } from './base.js';

export const AURAS: readonly AuraCosmetic[] = [...BASE_AURAS, ...PACK_AURAS];
