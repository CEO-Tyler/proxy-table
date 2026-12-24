// The themed auras: what drifts, spins and shines behind a card.
import { aura, type Air } from '../auras/base.js';
import { glow, rng } from '../fx.js';
import { TAU, addBox, edge, frac } from '../frames/common.js';
import type { AuraCosmetic } from '../types.js';
import { rgb } from './borders.js';
import { paintMotif } from './motifs.js';
import { seeds, type Seed } from './themes.js';

type Style = (air: Air, seed: Seed, count: number, rand: readonly number[]) => void;

const STYLES: readonly Style[] = [
  // Rising.
  ({ c, r, u, s }, { motif, ink: [a, b] }, count, rand) => {
    for (let i = 0; i < count; i++) {
      const life = frac(rand[i]! + s * (0.18 + rand[i + 20]! * 0.14));
      c.globalAlpha = Math.sin(life * Math.PI);
      paintMotif(c, motif, r.x + r.width * (rand[i + 40]! * 1.4 - 0.2), r.y + r.height + 12 * u - life * (r.height + 34 * u), (5 + rand[i + 60]! * 4) * u, a, b, Math.sin(s + i) * 0.3);
    }
  },
  // Falling and turning.
  ({ c, r, u, s }, { motif, ink: [a, b] }, count, rand) => {
    for (let i = 0; i < count; i++) {
      const life = frac(rand[i]! + s * (0.14 + rand[i + 20]! * 0.12));
      c.globalAlpha = Math.sin(life * Math.PI);
      paintMotif(c, motif, r.x + r.width * (rand[i + 40]! * 1.5 - 0.25) + Math.sin(s * 2 + i) * 4 * u, r.y - 24 * u + life * (r.height + 40 * u), (4 + rand[i + 60]! * 4) * u, a, b, s * (i % 2 ? 1.4 : -1.4) + i);
    }
  },
  // Orbit.
  ({ c, r, cx, cy, u, s }, { motif, ink: [a, b] }, count) => {
    const n = Math.min(10, 4 + Math.floor(count / 3));
    for (let i = 0; i < n; i++) {
      const at = (i / n) * TAU + s * 0.7;
      paintMotif(c, motif, cx + Math.cos(at) * r.width * 0.68, cy + Math.sin(at) * r.height * 0.6, 8.5 * u, a, b);
    }
  },
  // Sun rays.
  ({ c, r, cx, cy, s }, { ink: [a, b], n }, count) => {
    const spokes = 8 + (n % 4) * 2 + Math.floor(count / 4);
    for (let i = 0; i < spokes; i++) {
      const at = (i / spokes) * TAU + s * (n % 2 ? 0.2 : -0.2);
      c.globalAlpha = 0.3 + 0.2 * Math.sin(s * 2 + i);
      c.fillStyle = i % 2 ? a : b;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(at) * r.width * 0.79, cy + Math.sin(at) * r.width * 0.79);
      c.lineTo(cx + Math.cos(at + 0.14) * r.width * 0.79, cy + Math.sin(at + 0.14) * r.width * 0.79);
      c.fill();
    }
  },
  // Rings going out.
  ({ c, r, u, s }, { ink: [a, b] }, count) => {
    const n = 3 + Math.floor(count / 8);
    for (let i = 0; i < n; i++) {
      const life = frac(i / n + s * 0.4);
      c.globalAlpha = (1 - life) * 0.9;
      c.strokeStyle = i % 2 ? a : b;
      c.lineWidth = (4 - 3 * life) * u;
      c.beginPath();
      addBox(c, r, life * 24 * u, (6 + life * 24) * u);
      c.stroke();
    }
  },
  // Flying outward.
  ({ c, r, u, s }, { motif, ink: [a, b] }, count, rand) => {
    for (let i = 0; i < count; i++) {
      const life = frac(rand[i]! + s * (0.22 + rand[i + 20]! * 0.2));
      const p = edge(r, rand[i + 40]!);
      c.globalAlpha = 1 - life;
      paintMotif(c, motif, p.x + p.nx * life * 22 * u, p.y + p.ny * life * 22 * u, (3 + 5 * life) * u, a, b, life * 3 * (i % 2 ? 1 : -1));
    }
  },
  // Wings: fans of the shape on both sides, beating.
  ({ c, r, u, s }, { motif, ink: [a, b] }, count) => {
    const feathers = 3 + Math.min(4, Math.floor(count / 6));
    const beat = Math.sin(s * 2.4) * 0.14;
    for (const side of [-1, 1]) {
      const x = side < 0 ? r.x : r.x + r.width;
      for (let i = 0; i < feathers; i++) {
        const spread = (i / Math.max(1, feathers - 1) - 0.55) * 1.7 + beat * (1 + i * 0.3);
        paintMotif(c, motif, x + side * Math.cos(spread) * 17 * u, r.y + r.height * 0.34 + Math.sin(spread) * 40 * u, (10 - i * 0.6) * u, i % 2 ? a : b, i % 2 ? b : a, side * spread);
      }
    }
  },
  // A turning circle on the floor.
  ({ c, r, cx, u, s }, { motif, other, ink: [a, b] }, count) => {
    const y = r.y + r.height + 4 * u;
    c.strokeStyle = a;
    c.lineWidth = 2 * u;
    for (const k of [1, 0.72]) {
      c.beginPath();
      c.ellipse(cx, y, r.width * 0.76 * k, 20 * u * k, 0, 0, TAU);
      c.stroke();
    }
    const n = 6 + Math.floor(count / 5);
    for (let i = 0; i < n; i++) {
      const at = (i / n) * TAU + s * 0.6;
      paintMotif(c, i % 2 ? motif : other, cx + Math.cos(at) * r.width * 0.67, y + Math.sin(at) * 17 * u, 5.5 * u, b, a);
    }
  },
  // Crackling arcs.
  ({ c, r, u, s }, { ink: [a, b] }, count, rand) => {
    const frame = Math.floor(s * 12);
    const bolts = 3 + Math.floor(count / 5);
    for (let i = 0; i < bolts; i++) {
      const start = frac(rand[(frame + i * 7) % 60]!);
      c.strokeStyle = i % 2 ? a : b;
      c.lineWidth = 1.4 * u;
      c.beginPath();
      for (let j = 0; j <= 6; j++) {
        const p = edge(r, start + j * 0.02);
        const jag = (rand[(frame + i + j * 3) % 90]! * 16 + 2) * u;
        if (j === 0) c.moveTo(p.x, p.y);
        else c.lineTo(p.x + p.nx * jag, p.y + p.ny * jag);
      }
      c.stroke();
    }
  },
  // Spiralling out from behind.
  ({ c, r, cx, cy, u, s }, { motif, ink: [a, b] }, count) => {
    const n = 8 + Math.floor(count / 2);
    for (let i = 0; i < n; i++) {
      const life = frac(i / n + s * 0.12);
      const at = life * TAU * 2 + s * 0.4;
      const reach = r.width * (0.35 + life * 0.43);
      c.globalAlpha = Math.min(1, (1 - life) * 2);
      paintMotif(c, motif, cx + Math.cos(at) * reach, cy + Math.sin(at) * reach * 1.15, (3 + life * 5) * u, a, b, at);
    }
  },
];

const BLURB = ['A faint', 'A soft', 'A steady', 'A bright', 'A restless', 'A surging', 'A roaring', 'An overwhelming', 'A world-ending'];

export function paintAura(seed: Seed): (air: Air) => void {
  const { tier, ink, n } = seed;
  const random = rng(n * 613 + 3);
  const rand = Array.from({ length: 100 }, () => random());
  const first = STYLES[(n * 3 + Math.floor(n / STYLES.length)) % STYLES.length]!;
  const second = STYLES[(n * 7 + 4) % STYLES.length]!;
  const count = 6 + tier * 2;
  return (air) => {
    const { c, r, cx, cy, s } = air;
    glow(c, cx, cy, r.height * (0.52 + tier * 0.012 + Math.sin(s * 1.7 + n) * 0.03), rgb(ink[0]), 0.25 + tier * 0.06);
    if (tier >= 8) glow(c, cx, cy, r.height * 0.6, rgb(ink[1]), 0.35 + 0.25 * Math.sin(s * 3));
    if (tier >= 5 && second !== first) {
      c.save();
      second(air, { ...seed, motif: seed.other, ink: [ink[1], ink[0], ink[2]] }, Math.floor(count / 2), rand.slice().reverse());
      c.restore();
    }
    if (tier >= 7) {
      c.save();
      STYLES[3]!(air, seed, count, rand);
      c.restore();
    }
    c.save();
    first(air, seed, count, rand);
    c.restore();
  };
}

export const PACK_AURAS: readonly AuraCosmetic[] = seeds(150, 1, ['Aura', 'Presence', 'Halo', 'Surge', 'Mantle']).map((seed) =>
  aura(seed.slug, seed.name, seed.rarity, `${BLURB[seed.tier]} ${seed.name.split(' ').slice(0, -1).join(' ').toLowerCase()} aura.`, paintAura(seed)),
);
