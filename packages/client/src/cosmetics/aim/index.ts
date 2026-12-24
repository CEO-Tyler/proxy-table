import { PACK_ATTACKS } from '../packs/attacks.js';
import { retier } from '../rarity.js';
import type { AimCosmetic } from '../types.js';
import { ARSENAL } from './arsenal.js';
import { chains } from './chains.js';
import { dragon } from './dragon.js';
import { SILLY } from './more.js';
import { rift } from './rift.js';
import { storm } from './storm.js';
import { volley } from './volley.js';

export const AIM: readonly AimCosmetic[] = [...retier([volley, chains, storm, rift, dragon, ...SILLY, ...ARSENAL]), ...PACK_ATTACKS];
