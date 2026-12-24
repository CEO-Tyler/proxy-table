import { PACK_BORDERS } from '../packs/borders.js';
import { retier } from '../rarity.js';
import type { FrameCosmetic } from '../types.js';
import { ARCADE } from './arcade.js';
import { CRAFT } from './craft.js';
import { gilded } from './gilded.js';
import { hellfire } from './hellfire.js';
import { NATURE } from './nature.js';
import { prism } from './prism.js';
import { rime } from './rime.js';
import { SPORT } from './sport.js';
import { STRANGE } from './strange.js';
import { voidGaze } from './void.js';

export const FRAMES: readonly FrameCosmetic[] = [...retier([gilded, rime, prism, hellfire, voidGaze, ...SPORT, ...ARCADE, ...NATURE, ...CRAFT, ...STRANGE]), ...PACK_BORDERS];
