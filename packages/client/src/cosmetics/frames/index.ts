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
import { SPORT, SPORT_RECIPES, sportBorder } from './sport.js';
import { STRANGE } from './strange.js';
import { voidGaze } from './void.js';

// The hardwood borders draw more at a higher tier, so they are built again once they have one.
const originals = retier([gilded, rime, prism, hellfire, voidGaze, ...SPORT, ...ARCADE, ...NATURE, ...CRAFT, ...STRANGE]).map((item) => {
  const recipe = SPORT_RECIPES.find((r) => item.id === `frame-${r.id}`);
  return recipe ? sportBorder({ ...recipe, rarity: item.rarity }) : item;
});

export const FRAMES: readonly FrameCosmetic[] = [...originals, ...PACK_BORDERS];
