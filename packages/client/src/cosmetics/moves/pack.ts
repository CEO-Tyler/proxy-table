// Three hundred themed attacks: each is one of the moves in this folder in one of its theme's
// colourways, and is named for both. Also gives the older attacks the same landing.
import { line } from '../aim/kit.js';
import { seeds, type Flavour, type Seed } from '../packs/themes.js';
import type { AimCosmetic } from '../types.js';
import { HOOPS } from './hoops.js';
import { dim, impact, paintOf, type Move } from './kit.js';
import { MAGIC } from './magic.js';
import { SCROLLS } from './scrolls.js';
import { USA } from './usa.js';

export const MOVES: Record<Flavour, readonly Move[]> = { magic: MAGIC, scrolls: SCROLLS, hoops: HOOPS, usa: USA };

/** A first word and the colours that go with it: bright, second, dark. */
type Way = readonly [name: string, a: string, b: string, d: string];
export const WAYS: Record<Flavour, readonly Way[]> = {
  magic: [
    ['Infernal', '#ff8a2a', '#ff2a1a', '#3a0602'], ['Tidal', '#4ac4ff', '#2a5aff', '#031436'], ['Verdant', '#7ee05a', '#2aa84a', '#08260c'], ['Umbral', '#b06cff', '#5a2ac0', '#160430'],
    ['Radiant', '#ffe27a', '#ffb02a', '#4a2c00'], ['Spectral', '#6fffd0', '#2ab8c8', '#032a28'], ['Frostbound', '#bfefff', '#5ab0ff', '#0a2a4a'], ['Eldritch', '#ff6ad5', '#8a2ae0', '#2a042a'],
  ],
  scrolls: [
    ['Daedric', '#ff3a2a', '#7a1a22', '#1a0204'], ['Winterhold', '#8fdcff', '#4a7ab8', '#06182e'], ['Sovngarde', '#6fffd8', '#4a8a9a', '#052a26'], ['Dwemer', '#ffc85a', '#9a7a3a', '#2a1a02'],
    ['Nightingale', '#a89aff', '#3a3a7a', '#0a0820'], ['Falkreath', '#a8e06a', '#4a7a3a', '#0c1e06'], ['Solitude', '#ffe6a0', '#a83a3a', '#2a0808'], ['Blackreach', '#4affff', '#2a5aa8', '#021428'],
  ],
  hoops: [
    ['Hardwood', '#ff9a2a', '#552583', '#2a1002'], ['Purple Reign', '#ffd23f', '#6a2ab0', '#180a2a'], ['Green Machine', '#4aff9a', '#0a7a3a', '#02200e'], ['Red Rocket', '#ff4a4a', '#b8101e', '#2a0206'],
    ['Royal Blue', '#4a9dff', '#1d428a', '#040e28'], ['South Beach', '#ff6ac1', '#1ac8c8', '#220a2a'], ['Midnight', '#dfe8ff', '#2a2a3a', '#06060c'], ['Golden State', '#ffc72c', '#1d428a', '#0a1020'],
  ],
  usa: [
    ['Old Glory', '#ff4a55', '#2a4ab0', '#0a1030'], ['Liberty', '#7fffd0', '#2a8a74', '#062a22'], ['Frontier', '#ffb45a', '#8a4a1a', '#2a1202'], ['Gold Rush', '#ffd86b', '#b8860b', '#2e1c02'],
    ['Lone Star', '#ffffff', '#c8102e', '#06123a'], ['Great Lakes', '#6ac8ff', '#1a5a9a', '#031830'], ['Prairie', '#e8f07a', '#8a9a2a', '#1e2402'], ['Yellowstone', '#ff8a3a', '#c8401a', '#2a0c02'],
  ],
};

const FLY = [420, 420, 440, 460, 480, 500, 520, 540, 560];
const HIT = [620, 640, 660, 700, 760, 800, 840, 870, 890];

/** A move in a colourway at a tier, ready to be an item. */
export function attack(info: { id: string; name: string; rarity: AimCosmetic['rarity']; blurb: string }, move: Move, way: readonly [string, string, string], tier: number): AimCosmetic {
  const paint = paintOf(way[0], way[1], way[2], tier);
  return line({
    ...info,
    flyMs: FLY[tier]!,
    hitMs: HIT[tier]!,
    aim: (shot) => move.aim(shot, paint),
    fly: (shot, k) => move.fly(shot, k, paint),
    hit: (shot, k) => {
      shot.c.save();
      dim(shot, paint, k);
      shot.c.restore();
      shot.c.save();
      impact(shot, paint, k);
      shot.c.restore();
      shot.c.save();
      move.hit(shot, k, paint);
      shot.c.restore();
    },
  });
}

/** Which move and colourway a themed seed gets: neighbours differ in both. */
function make(seed: Seed, nth: number): AimCosmetic {
  const moves = MOVES[seed.flavour];
  const move = moves[nth % moves.length]!;
  const ways = WAYS[seed.flavour];
  const [word, a, b, d] = ways[(Math.floor(nth / moves.length) + (nth % moves.length)) % ways.length]!;
  const name = `${word} ${move.name}`;
  return attack({ id: name.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-'), name, rarity: seed.rarity, blurb: move.blurb }, move, [a, b, d], seed.tier);
}

const counts: Record<Flavour, number> = { magic: 0, scrolls: 0, hoops: 0, usa: 0 };
export const PACK_ATTACKS: readonly AimCosmetic[] = seeds(300, 3, ['Strike']).map((seed) => make(seed, counts[seed.flavour]++));
