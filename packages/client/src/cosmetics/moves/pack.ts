// Three hundred themed attacks: each is one of the moves in this folder in one of its theme's
// colourways, and is named for both. Also gives the older attacks the same landing.
import { line } from '../aim/kit.js';
import { seeds, WAYS, type Flavour, type Seed } from '../packs/themes.js';
import type { AimCosmetic } from '../types.js';
import { HOOPS } from './hoops.js';
import { dim, impact, paintOf, type Move } from './kit.js';
import { MAGIC } from './magic.js';
import { SCROLLS } from './scrolls.js';
import { USA } from './usa.js';

export const MOVES: Record<Flavour, readonly Move[]> = { magic: MAGIC, scrolls: SCROLLS, hoops: HOOPS, usa: USA };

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
