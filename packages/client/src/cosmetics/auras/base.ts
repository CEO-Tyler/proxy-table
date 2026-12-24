// Auras live under the card and spill round it. A border and an aura can be worn together. Each is a
// stack of layers from layers.ts; the first twenty-five are put together here.
import { disc, lines, oval, poly, shine, star, TAU } from '../art/kit.js';
import * as art from '../art/things.js';
import { rng } from '../fx.js';
import { frac } from '../frames/common.js';
import { retier, tierOf } from '../rarity.js';
import type { AuraCosmetic, Rarity } from '../types.js';
import * as L from './layers.js';
import type { Air, Layer, Look } from './layers.js';

export type { Air };

export const lookOf = (a: string, b: string, d: string, tier: number): Look => ({ a, b, d, tier, ra: L.hexRgb(a), rb: L.hexRgb(b) });

export function aura(id: string, name: string, rarity: Rarity, blurb: string, look: Look, layers: readonly Layer[]): AuraCosmetic {
  return {
    kind: 'aura',
    id: `aura-${id}`,
    name,
    rarity,
    blurb,
    create(r) {
      const random = rng(id.length * 53 + id.charCodeAt(0));
      const rand = Array.from({ length: 160 }, () => random());
      return {
        draw(c, _over, t) {
          c.save();
          c.lineCap = 'round';
          c.lineJoin = 'round';
          const air: Air = { c, r, cx: r.x + r.width / 2, cy: r.y + r.height / 2, u: r.width / 100, s: t / 1000, rand };
          for (const layer of layers) {
            c.save();
            layer(air, look);
            c.restore();
          }
          c.restore();
        },
      };
    },
  };
}

// ---- pieces only the originals use -------------------------------------------------------------

const bills: Layer = L.particles('fall', (c, z) => {
  poly(c, [-z * 1.5, -z * 0.8, z * 1.5, -z * 0.8, z * 1.5, z * 0.8, -z * 1.5, z * 0.8], '#3fae5f', '#0c3a1c', z * 0.14);
  poly(c, [-z * 1.2, -z * 0.55, z * 1.2, -z * 0.55, z * 1.2, z * 0.55, -z * 1.2, z * 0.55], 'rgba(0,0,0,0)', '#cff0d6', z * 0.08);
  disc(c, 0, 0, z * 0.5, '#d8f5df');
  lines(c, '#1c6a34', z * 0.14, [z * 0.2, -z * 0.25, -z * 0.2, -z * 0.15, z * 0.2, z * 0.15, -z * 0.2, z * 0.25], [0, -z * 0.4, 0, z * 0.4]);
}, 8, 12);

const butterflies: Layer = L.particles('swarm', (c, z, i, _look, s) => {
  const open = Math.abs(Math.sin(s * 9 + i)) * 0.8 + 0.2;
  const hue = (i * 47) % 360;
  for (const side of [-1, 1]) {
    oval(c, side * z * 0.8 * open, -z * 0.35, z * 0.85 * open, z * 0.65, `hsl(${hue} 85% 66%)`, '#1a0a24', z * 0.14, side * 0.5);
    oval(c, side * z * 0.55 * open, z * 0.45, z * 0.55 * open, z * 0.42, `hsl(${hue} 85% 52%)`, '#1a0a24', z * 0.14);
    disc(c, side * z * 0.9 * open, -z * 0.4, z * 0.16, '#ffffff');
  }
  lines(c, '#1a0a24', z * 0.24, [0, -z * 0.6, 0, z * 0.7]);
}, 8, 7);

const clovers: Layer = L.particles('rise', (c, z) => {
  for (let k = 0; k < 4; k++) {
    c.rotate(TAU / 4);
    oval(c, 0, -z * 0.6, z * 0.5, z * 0.55, '#57e07c', '#0c4a20', z * 0.12);
    lines(c, '#c8ffd8', z * 0.08, [0, -z * 0.1, 0, -z * 0.85]);
  }
  disc(c, 0, 0, z * 0.18, '#eaffef');
}, 8, 12);

const sleeping: Layer = ({ c, r, u, s }) => {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let i = 0; i < 5; i++) {
    const k = frac(s * 0.3 + i / 5);
    c.globalAlpha = Math.sin(k * Math.PI);
    c.font = `900 ${Math.round((8 + k * 17) * u)}px Georgia, serif`;
    const x = r.x + r.width - 6 * u + k * 30 * u + Math.sin(k * 8) * 5 * u;
    const y = r.y + 12 * u - k * 38 * u;
    c.lineWidth = 3 * u;
    c.strokeStyle = '#1a1a4a';
    c.strokeText('Z', x, y);
    c.fillStyle = '#d8e4ff';
    c.fillText('Z', x, y);
  }
};

/** A crescent moon to nap under. */
const moon: Layer = L.crest((c) => {
  c.beginPath();
  c.arc(0, 0, 40, -1.9, 1.9, false);
  c.arc(18, 0, 32, 2.3, -2.3, true);
  c.closePath();
  c.fillStyle = '#fff2b8';
  c.fill();
  star(c, 30, -22, 10, '#ffffff', '#c8b060', 4, 0.3);
}, 13);

const neonFloor: Layer = ({ c, r, cx, u, s }) => {
  const top = r.y + r.height * 0.66;
  const low = r.y + r.height + 28 * u;
  oval(c, cx, top, 60 * u, 40 * u, 'rgba(255,120,200,0.35)');
  for (let i = -6; i <= 6; i++) {
    lines(c, 'rgba(255,79,216,0.35)', 3.4 * u, [cx + i * 8 * u, top, cx + i * 17 * u, low]);
    lines(c, '#ff9ae8', u, [cx + i * 8 * u, top, cx + i * 17 * u, low]);
  }
  for (let i = 0; i < 7; i++) {
    const k = frac(i / 7 + s * 0.4);
    const y = top + k * k * (low - top);
    lines(c, `rgba(78,230,255,${0.3 + k * 0.7})`, (0.8 + k * 2) * u, [r.x - 30 * u, y, r.x + r.width + 30 * u, y]);
  }
};

const speedLines: Layer = ({ c, r, u, s, rand }) => {
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    const k = frac(rand[i]! + s * (0.8 + rand[i + 30]!));
    const y = r.y - 10 * u + rand[i + 60]! * (r.height + 20 * u);
    const x = r.x + r.width + 30 * u - k * (r.width + 60 * u);
    const long = (16 + rand[i + 90]! * 20) * u;
    c.globalAlpha = Math.sin(k * Math.PI);
    poly(c, [x, y, x + long, y - (0.8 + rand[i + 120]!) * u, x + long, y + (0.8 + rand[i + 120]!) * u], i % 3 ? '#8fd0ff' : '#ffffff');
  }
};

const speakers: Layer = ({ c, r, u, s }) => {
  const thump = 1 + Math.max(0, Math.sin(s * 10)) * 0.14;
  for (const x of [r.x - 11 * u, r.x + r.width + 11 * u]) {
    for (const y of [r.y + r.height * 0.24, r.y + r.height * 0.76]) {
      shine(c, x, y, 22 * u * thump, '190,90,255', 0.5);
      disc(c, x, y, 14 * u * thump, '#1a1024', '#c87aff', 2 * u);
      disc(c, x, y, 9 * u * thump, '#2c1c40', '#6a4a8a', u);
      disc(c, x, y, 4 * u * thump, '#e0b8ff');
    }
  }
};

const moons: Layer = L.orbit((c, i) => {
  const hue = ['#ffd27a', '#7ae0ff', '#ff8fd0', '#b8ff9a', '#c8a8ff', '#ffffff'][i % 6]!;
  disc(c, 0, 0, 34, hue, '#10102a', 5);
  oval(c, -8, -10, 9, 7, 'rgba(255,255,255,0.6)');
  disc(c, 10, 8, 8, 'rgba(0,0,0,0.2)');
  if (i % 2) oval(c, 0, 0, 52, 12, 'rgba(0,0,0,0)', hue, 5, -0.4);
}, 15, 4, 0.9);

const giftedStars: Layer = L.orbit((c) => {
  star(c, 0, 0, 46, '#ffd23f', '#6a4a00', 5, 0.45);
  star(c, -6, -6, 16, '#fff6c0', undefined, 5, 0.45);
}, 12, 7, 0.9);

// ---- the originals -----------------------------------------------------------------------------

type Recipe = [id: string, name: string, rarity: Rarity, blurb: string, colors: [string, string, string], layers: Layer[]];

const glowOf = (id: string, name: string, a: string, b: string, d: string, bit: keyof typeof L.BITS): Recipe => [id, name, 'common', 'A deep coloured light that breathes and flows.', [a, b, d], [L.bloom, L.mist, L.particles('rise', L.BITS[bit], 4.5, 14)]];

const RECIPES: Recipe[] = [
  ['powered-up', 'Powered Up', 'legendary', 'Golden fighting spirit roars up off the card.', ['#ffd23f', '#ff8a00', '#5a2a00'], [L.bloom, L.flames, L.arcs, L.particles('rise', L.BITS.spark, 5), L.pulse]],
  ['mvp-halo', 'MVP Ring', 'epic', 'A ring of stars orbits your card.', ['#ffe47a', '#ff9a2a', '#3a2000'], [L.bloom, L.rays, L.particles('rise', L.BITS.glitter, 5), giftedStars, L.crest((c) => art.trophy(c), 14)]],
  ['chosen-one', 'Chosen One', 'legendary', 'Light pours out from behind you.', ['#fff2b0', '#ffc02a', '#4a3000'], [L.bloom, L.rays, L.wings('light'), L.particles('rise', L.BITS.glitter, 5), L.pulse]],
  ['planetary', 'Planetary', 'epic', 'Moons on tilted orbits.', ['#8fb4ff', '#c87aff', '#0a0e30'], [L.bloom, L.aurora, L.particles('swarm', L.BITS.glitter, 4), moons]],
  ['big-contract', 'Big Contract', 'epic', 'Bills flutter off a max deal.', ['#7ee89a', '#e8c14a', '#0c3a1c'], [L.bloom, L.rays, bills, L.particles('burst', L.BITS.coin, 6, 10), L.floor('stars')]],
  ['dark-arts', 'Dark Arts', 'epic', 'Living shadow coils behind the card.', ['#b06cff', '#4a1a7a', '#10041e'], [L.bloom, L.mist, L.ribbons, L.floor('runes'), L.particles('rise', L.BITS.soul, 6, 10)]],
  ['spectrum', 'Spectrum', 'epic', 'Every colour, all the time.', ['#ff6ad5', '#4ad8ff', '#1a0a30'], [L.bloom, L.aurora, L.prism, L.particles('rise', L.BITS.glitter, 5), L.pulse]],
  ['sound-system', 'Sound System', 'rare', 'Thumping rings, like you parked on the court.', ['#c87aff', '#ff4ad0', '#1a0430'], [L.bloom, L.pulse, speakers, L.particles('rise', L.BITS.note, 6, 10)]],
  ['crowd-favorite', 'Crowd Favorite', 'rare', 'Hearts stream off your card.', ['#ff6fa3', '#ff2a68', '#4a0420'], [L.bloom, L.mist, L.particles('rise', L.BITS.heart, 7), L.particles('burst', L.BITS.glitter, 4, 8)]],
  ['anthem', 'Walk-Up Music', 'rare', 'Your theme song, visibly.', ['#7ae8ff', '#ff8ad8', '#08203a'], [L.bloom, L.ribbons, L.particles('rise', L.BITS.note, 7), L.particles('swarm', L.BITS.glitter, 4, 6)]],
  ['cold-blooded', 'Cold Blooded', 'rare', 'Ice in the veins, snow on the card.', ['#bfefff', '#4aa8ff', '#062038'], [L.bloom, L.mist, L.particles('fall', L.BITS.snow, 5, 22), L.orbit((c) => art.iceShard(c), 14, 4)]],
  ['flutter', 'Flutter', 'rare', 'Butterflies circle and settle.', ['#ffc2ee', '#8affc8', '#1a2a20'], [L.bloom, L.particles('rise', L.BITS.petal, 4.5, 14), butterflies]],
  ['vapor', 'Vapor Floor', 'rare', 'A neon floor slides under the card.', ['#ff4fd8', '#4ae6ff', '#1a0430'], [L.bloom, neonFloor, L.particles('rise', L.BITS.glitter, 4, 10), L.crest((c) => {
    for (let i = 0; i < 6; i++) oval(c, 0, -30 + i * 12, Math.sqrt(Math.max(0, 1600 - (-30 + i * 12) ** 2)), 4.5, i < 3 ? '#ffd23f' : '#ff4fd8');
  }, 14)]],
  ['lucky-charm', 'Lucky Charm', 'rare', 'Four-leaf clovers for the bank shot.', ['#6aff9a', '#e8d040', '#04300f'], [L.bloom, L.mist, clovers, L.particles('burst', L.BITS.coin, 5, 8), L.floor('stars')]],
  ['ahead-of-the-game', 'Fast Lane', 'common', 'Wind streaks whip past.', ['#bfe6ff', '#4a8aff', '#06182e'], [L.bloom, speedLines, L.particles('swarm', L.BITS.spark, 3.5, 6)]],
  ['fizz', 'Fizz', 'common', 'Soda bubbles rising all round.', ['#bdf1ff', '#4ad8c8', '#04282a'], [L.bloom, L.tide, L.particles('rise', L.BITS.bubble, 5.5, 26)]],
  ['fireflies', 'Summer Night', 'common', 'Lazy fireflies blinking around you.', ['#e8ff6a', '#2a7a5a', '#04160e'], [L.bloom, L.mist, L.particles('swarm', L.BITS.firefly, 4.5, 22), L.particles('fall', L.BITS.leaf, 4, 5)]],
  ['forge', 'Forge Sparks', 'common', 'Hot sparks spit off the edges.', ['#ffb02a', '#ff4a10', '#2a0a00'], [L.bloom, L.particles('burst', L.BITS.spark, 4.5, 26), L.particles('rise', L.BITS.ember, 3.5, 12), L.floor('gear')]],
  ['load-management', 'Load Management', 'common', 'Resting. Do not disturb.', ['#a8b8ff', '#3a3a8a', '#06061e'], [L.bloom, L.mist, L.particles('swarm', L.BITS.glitter, 4, 6), moon, sleeping]],
  glowOf('glow-gold', 'Gold Glow', '#ffd25a', '#ff9a1a', '#3a2000', 'ember'),
  glowOf('glow-crimson', 'Crimson Glow', '#ff5a70', '#c80a34', '#2a0008', 'ember'),
  glowOf('glow-azure', 'Azure Glow', '#5ac8ff', '#1a5aff', '#00102e', 'bubble'),
  glowOf('glow-emerald', 'Emerald Glow', '#5affa8', '#0a9a5a', '#002a16', 'firefly'),
  glowOf('glow-violet', 'Violet Glow', '#c08aff', '#6a2ae0', '#14002e', 'glitter'),
  glowOf('glow-ice', 'White Glow', '#ffffff', '#a8c8ff', '#10182e', 'glitter'),
];

export const BASE_AURAS: readonly AuraCosmetic[] = retier(RECIPES.map(([id, name, rarity, blurb, colors, layers]) => ({ id, name, rarity, blurb, colors, layers }))).map(
  ({ id, name, rarity, blurb, colors, layers }) => aura(id, name, rarity, blurb, lookOf(...colors, tierOf(rarity)), layers),
);

