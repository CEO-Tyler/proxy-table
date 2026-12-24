// The themed entrances: what happens on the table as a card lands.
import { glow, rng } from '../fx.js';
import { out, part, pop, splash, type Splash } from '../ground/kit.js';
import type { GroundCosmetic } from '../types.js';
import { TAU } from '../frames/common.js';
import { rgb } from './borders.js';
import { cinema, lookOf, SCENES } from '../ground/cinema.js';
import { paintMotif } from './motifs.js';
import { seeds, slugOf, WAYS, type Flavour, type Seed } from './themes.js';

/** `k` runs 0 to 1 over the step's own life. */
type Step = (fx: Splash, seed: Seed, k: number, rand: readonly number[]) => void;

const ring = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, width: number, color: string): void => {
  if (rx <= 0 || ry <= 0 || width <= 0) return;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.stroke();
};

const fade = (c: CanvasRenderingContext2D, k: number): void => {
  c.globalAlpha *= Math.max(0, Math.min(1, (1 - k) * 3));
};

export const STEPS: readonly Step[] = [
  // Shockwave along the ground.
  ({ u, cx, cy, p }, { ink: [a, b] }, k) => {
    fade(u, k);
    for (let i = 0; i < 3; i++) {
      const q = out(part(k, i * 0.14, 0.7 + i * 0.14));
      ring(u, cx, cy + 30 * p, (20 + 95 * q) * p, (8 + 34 * q) * p, (7 - 5 * q) * p, i % 2 ? b : a);
    }
  },
  // Burst.
  ({ o, cx, cy, p }, { motif, ink: [a, b], tier }, k, rand) => {
    fade(o, k);
    const n = 8 + tier * 2;
    for (let i = 0; i < n; i++) {
      const at = (i / n) * TAU + rand[i]!;
      const reach = out(k) * (45 + rand[i + 30]! * 80) * p;
      paintMotif(o, motif, cx + Math.cos(at) * reach, cy + Math.sin(at) * reach + k * k * 40 * p, (8 + rand[i + 60]! * 7) * p * (1 - k * 0.4), a, b, k * 5 * (i % 2 ? 1 : -1));
    }
  },
  // Giant stamp.
  ({ o, u, cx, cy, p }, { motif, ink: [a, b, dark] }, k) => {
    const q = pop(part(k, 0, 0.35));
    fade(o, k);
    glow(u, cx, cy, 110 * p * q, rgb(a), 0.7 * (1 - k));
    paintMotif(o, motif, cx, cy, (110 - 65 * q) * p, dark, dark);
    paintMotif(o, motif, cx, cy, (100 - 62 * q) * p, a, b);
  },
  // Gathering in a spiral.
  ({ o, u, cx, cy, p }, { motif, ink: [a, b], tier }, k) => {
    fade(o, k);
    const n = 9 + tier;
    for (let i = 0; i < n; i++) {
      const q = part(k, (i / n) * 0.35, 0.65 + (i / n) * 0.35);
      if (q <= 0 || q >= 1) continue;
      const at = (i / n) * TAU + q * 5;
      const reach = (1 - out(q)) * 140 * p;
      paintMotif(o, motif, cx + Math.cos(at) * reach, cy + Math.sin(at) * reach, (5 + 8 * q) * p, a, b, at);
    }
    glow(u, cx, cy, 90 * p * part(k, 0.55, 0.8), rgb(b), (1 - k) * 2);
  },
  // Raining down.
  ({ o, r, p, s }, { motif, ink: [a, b], tier }, k, rand) => {
    fade(o, k);
    const n = 10 + tier * 3;
    for (let i = 0; i < n; i++) {
      const q = part(k, rand[i]! * 0.5, rand[i]! * 0.5 + 0.45);
      if (q <= 0 || q >= 1) continue;
      paintMotif(o, motif, r.x + r.width * (rand[i + 40]! * 2 - 0.5), r.y - 90 * p + q * q * (r.height + 100 * p), (6 + rand[i + 80]! * 6) * p, a, b, s * 3 + i);
    }
  },
  // A portal tearing open.
  ({ u, o, cx, cy, p, s }, { motif, ink: [a, b, dark] }, k) => {
    const open = out(part(k, 0, 0.3)) * (1 - part(k, 0.8, 1));
    glow(u, cx, cy, 130 * p * open, rgb(a), 0.8);
    u.fillStyle = dark;
    u.beginPath();
    u.ellipse(cx, cy, Math.max(0, 66 * p * open), Math.max(0, 96 * p * open), 0, 0, TAU);
    u.fill();
    for (let i = 0; i < 4; i++) ring(u, cx, cy, (66 - i * 11) * p * open, (96 - i * 17) * p * open, (5 - i) * p, i % 2 ? b : a);
    fade(o, k);
    for (let i = 0; i < 10; i++) {
      const at = (i / 10) * TAU + s * 2.6;
      paintMotif(o, motif, cx + Math.cos(at) * 68 * p * open, cy + Math.sin(at) * 98 * p * open, 8 * p * open, a, b, at);
    }
  },
  // Pillars of light.
  ({ u, o, r, cx, p }, { motif, ink: [a, b] }, k) => {
    const floor = r.y + r.height;
    for (const [i, side] of [-1, 0, 1].entries()) {
      const q = out(part(k, i * 0.1, 0.3 + i * 0.1));
      const w = (side ? 13 : 30) * p * (1 - part(k, 0.6, 1));
      const x = cx + side * 66 * p;
      u.fillStyle = side ? b : a;
      u.globalAlpha *= 0.55;
      u.fillRect(x - w / 2, floor - 210 * p * q, w, 210 * p * q);
      u.globalAlpha /= 0.55;
      o.globalAlpha = q * Math.max(0, (1 - k) * 2);
      if (side) paintMotif(o, motif, x, floor - 170 * p * q, 14 * p, a, b);
    }
  },
  // Cracks splitting the table.
  ({ u, cx, cy, p }, { ink: [a, b, dark] }, k, rand) => {
    fade(u, k);
    const q = out(part(k, 0, 0.35));
    for (let i = 0; i < 9; i++) {
      let at = (i / 9) * TAU + rand[i]!;
      let x = cx;
      let y = cy;
      u.beginPath();
      u.moveTo(x, y);
      for (let j = 0; j < 6; j++) {
        at += rand[i * 6 + j]! - 0.5;
        x += Math.cos(at) * 22 * p * q;
        y += Math.sin(at) * 22 * p * q;
        u.lineTo(x, y);
      }
      u.strokeStyle = dark;
      u.lineWidth = 8 * p * (1 - k);
      u.stroke();
      u.strokeStyle = i % 2 ? a : b;
      u.lineWidth = 3 * p * (1 - k);
      u.stroke();
    }
  },
  // Fireworks.
  ({ o, r, p }, { motif, ink: [a, b], tier }, k, rand) => {
    const shells = 3 + Math.floor(tier / 2);
    for (let i = 0; i < shells; i++) {
      const q = part(k, (i / shells) * 0.55, (i / shells) * 0.55 + 0.42);
      if (q <= 0 || q >= 1) continue;
      const x = r.x + r.width * (rand[i]! * 2 - 0.5);
      const y = r.y + r.height * (rand[i + 20]! * 0.9 - 0.25);
      o.globalAlpha = 1 - q;
      for (let j = 0; j < 14; j++) {
        const at = (j / 14) * TAU;
        o.fillStyle = j % 2 ? a : b;
        o.beginPath();
        o.arc(x + Math.cos(at) * out(q) * 46 * p, y + Math.sin(at) * out(q) * 46 * p + q * q * 18 * p, 3 * p, 0, TAU);
        o.fill();
      }
      paintMotif(o, motif, x, y, 14 * p * out(q), '#ffffff', a);
    }
  },
  // Slammed down from above.
  ({ u, o, r, cx, p }, { motif, other, ink: [a, b, dark] }, k) => {
    const floor = r.y + r.height;
    const q = part(k, 0, 0.28);
    fade(o, k);
    paintMotif(o, motif, cx, r.y - 34 * p - (1 - q * q) * 180 * p, 34 * p, a, b);
    if (k <= 0.28) return;
    const dust = out(part(k, 0.28, 0.75));
    ring(u, cx, floor, 110 * p * dust, 30 * p * dust, 9 * p * (1 - dust), a);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      paintMotif(o, other, cx + side * (18 + i * 7) * p * dust, floor - Math.sin(dust * Math.PI) * (12 + (i % 4) * 14) * p, 7 * p * (1 - dust * 0.5), b, dark, i);
    }
  },
  // Two waves sweeping across.
  ({ o, r, p, cy }, { motif, ink: [a, b] }, k) => {
    fade(o, k);
    for (let i = 0; i < 14; i++) {
      const q = out(part(k, (i % 7) * 0.04, 0.6 + (i % 7) * 0.04));
      const side = i < 7 ? 1 : -1;
      const from = side > 0 ? r.x - 120 * p : r.x + r.width + 120 * p;
      paintMotif(o, motif, from + side * q * (r.width + 240 * p), cy + ((i % 7) - 3) * 24 * p + Math.sin(q * 6 + i) * 8 * p, 10 * p, i % 2 ? a : b, i % 2 ? b : a, q * 6 * side);
    }
  },
  // A fountain from the floor.
  ({ o, r, cx, p }, { motif, ink: [a, b], tier }, k, rand) => {
    fade(o, k);
    const n = 12 + tier * 2;
    const floor = r.y + r.height;
    for (let i = 0; i < n; i++) {
      const q = part(k, rand[i]! * 0.4, rand[i]! * 0.4 + 0.6);
      if (q <= 0) continue;
      paintMotif(o, motif, cx + (rand[i + 40]! - 0.5) * 190 * p * q, floor - (150 + rand[i + 70]! * 90) * p * q + 250 * p * q * q, (5 + rand[i + 20]! * 7) * p, a, b, q * 8);
    }
  },
];

const BLURB = ['A quick', 'A neat', 'A snappy', 'A striking', 'A heavy', 'A huge', 'A legendary', 'A screen-shaking', 'The most absurd'];

const staged: Record<Flavour, number> = { magic: 0, scrolls: 0, hoops: 0, usa: 0 };

/** Epic and up are staged shots from ground/cinema.ts, in the colours of a name's first word. */
function showpiece({ flavour, rarity, tier }: Seed): GroundCosmetic {
  const nth = staged[flavour]++;
  const scenes = SCENES[flavour];
  const scene = scenes[nth % scenes.length]!;
  const ways = WAYS[flavour];
  const [word, a, b, d] = ways[(Math.floor(nth / scenes.length) + (nth % scenes.length) * 3 + 9) % ways.length]!;
  const name = `${word} ${scene.name}`;
  return cinema(slugOf(name), name, rarity, scene.blurb, scene, lookOf(a, b, d, tier));
}

export const PACK_ENTRANCES: readonly GroundCosmetic[] = seeds(200, 2, ['Arrival', 'Entrance', 'Descent', 'Landing', 'Summons']).map((seed) => {
  if (seed.tier >= 4) return showpiece(seed);
  const { tier, ink, n, name, rarity, slug } = seed;
  const random = rng(n * 419 + 5);
  const rand = Array.from({ length: 120 }, () => random());
  const first = (n * 5 + Math.floor(n / STEPS.length)) % STEPS.length;
  const second = (first + 1 + (n % 5)) % STEPS.length;
  const third = (first + 6 + (n % 4)) % STEPS.length;
  const layers: [number, number, number][] = [[first, 0, 1]];
  if (tier >= 3) layers.push([0, 0.1, 0.85]);
  if (tier >= 5) layers.push([second, 0.22, 1]);
  if (tier >= 8) layers.push([third, 0.4, 1]);
  return splash(slug, name, rarity, `${BLURB[tier]} ${name.split(' ').slice(0, -1).join(' ').toLowerCase()} entrance.`, 1500 + tier * 240, (fx) => {
    const { o, u, cx, cy, p, k } = fx;
    if (tier >= 7 && k < 0.22) {
      o.save();
      o.globalAlpha = 0.7 * (1 - k / 0.22);
      glow(o, cx, cy, 190 * p, rgb(ink[1]), 1);
      o.restore();
    }
    for (const [step, from, to] of layers) {
      if (k < from || k > to) continue;
      u.save();
      o.save();
      STEPS[step]!(fx, seed, part(k, from, to), rand);
      o.restore();
      u.restore();
    }
  });
});
