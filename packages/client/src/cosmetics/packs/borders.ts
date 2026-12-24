// The themed borders. A tier adds layers: a Generic is one rail, a Super Epic Legendary is everything.
import { glow, rng } from '../fx.js';
import { TAU, edge, frac } from '../frames/common.js';
import { around, border, dot, rail, sparkle, sweep, type Pen } from '../frames/kit.js';
import type { FrameCosmetic } from '../types.js';
import { MATERIALS, paintThemed, trimOf } from '../frames/themed.js';
import { paintMotif } from './motifs.js';
import { seeds, slugOf, WAYS, type Flavour, type Ink, type Seed } from './themes.js';

/** `#rrggbb` as `r,g,b`, for glow(). */
export const rgb = (hex: string): string => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

type Rail = (pen: Pen, a: string, b: string, dark: string) => void;

const RAILS: readonly Rail[] = [
  (p, a, _b, dark) => (rail(p, 4, 7, dark), rail(p, 5, 3, a)),
  (p, a, b) => (rail(p, 2, 2.2, a), rail(p, 8, 2.2, b)),
  (p, a, _b, dark) => (rail(p, 4.5, 6, dark), (p.c.lineDashOffset = -p.s * p.u * 9), rail(p, 4.5, 2.6, a, [9, 6])),
  (p, a, b, dark) => (rail(p, 4, 6, dark), around(p, 56, 4, (i) => dot(p.c, 0, Math.sin(i * 0.9 + p.s * 2) * 2.4 * p.u, 1.8 * p.u, i % 2 ? a : b))),
  (p, a, _b, dark) => {
    rail(p, 3, 5, dark);
    around(p, 48, 4, (i) => {
      p.c.fillStyle = a;
      p.c.beginPath();
      const up = i % 2 ? 6 : 3.5;
      p.c.moveTo(-3 * p.u, -1.5 * p.u);
      p.c.lineTo(0, up * p.u);
      p.c.lineTo(3 * p.u, -1.5 * p.u);
      p.c.closePath();
      p.c.fill();
    });
  },
  (p, a, b, dark) => (rail(p, 4, 7, dark), around(p, 40, 4, (i) => dot(p.c, 0, 0, (i % 4 ? 2 : 3.1) * p.u, i % 4 ? a : b))),
  (p, a, b, dark) => {
    rail(p, 4, 9, dark);
    around(p, 34, 4, (i) => {
      p.c.fillStyle = i % 2 ? a : b;
      p.c.globalAlpha = 0.75 + 0.25 * Math.sin(i * 2.3);
      p.c.fillRect(-4.2 * p.u, -3.4 * p.u, 8.4 * p.u, 6.8 * p.u);
      p.c.globalAlpha = 1;
    });
  },
  (p, a, b) => around(p, 36, 4, (i) => {
    p.c.strokeStyle = i % 2 ? a : b;
    p.c.lineWidth = 1.8 * p.u;
    p.c.beginPath();
    p.c.ellipse(0, 0, (i % 2 ? 5 : 2.2) * p.u, 2.8 * p.u, 0, 0, TAU);
    p.c.stroke();
  }, p.s * 0.01),
  (p, a, b, dark) => {
    rail(p, 4, 8, dark);
    p.c.lineDashOffset = p.s * p.u * 6;
    rail(p, 4, 7, a, [4, 7]);
    rail(p, 8.5, 1.4, b);
  },
  (p, a, b, dark) => (rail(p, 3, 4, dark), around(p, 64, 5, (i) => {
    p.c.fillStyle = i % 8 ? a : b;
    p.c.fillRect(-0.8 * p.u, -2 * p.u, 1.6 * p.u, (i % 8 ? 4 : 7) * p.u);
  })),
  (p, a, b) => (rail(p, 4, 6, sweep(p, [a, b, a, b, a], Math.sin(p.s * 0.8) * p.r.width * 0.4)), rail(p, 8, 1, a)),
  (p, a, b, dark) => {
    rail(p, 3.5, 5, dark);
    rail(p, 3.5, 2, a);
    const { c, r, u } = p;
    c.strokeStyle = b;
    c.lineWidth = 2.6 * u;
    for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.width, r.y, -1, 1], [r.x, r.y + r.height, 1, -1], [r.x + r.width, r.y + r.height, -1, -1]] as const) {
      c.beginPath();
      c.moveTo(x - dx * 9 * u, y + dy * 18 * u);
      c.lineTo(x - dx * 9 * u, y - dy * 9 * u);
      c.lineTo(x + dx * 18 * u, y - dy * 9 * u);
      c.stroke();
    }
  },
];

const corners = ({ r, u }: Pen): [number, number][] => [[r.x - 3 * u, r.y - 3 * u], [r.x + r.width + 3 * u, r.y - 3 * u], [r.x - 3 * u, r.y + r.height + 3 * u], [r.x + r.width + 3 * u, r.y + r.height + 3 * u]];

/** Where the main shape sits: the corners, the top and bottom, the sides or all eight. */
function places(pen: Pen, layout: number): [number, number][] {
  const { r, u } = pen;
  const mid = r.x + r.width / 2;
  const half = r.y + r.height / 2;
  if (layout === 1) return [[mid, r.y - 7 * u], [mid, r.y + r.height + 7 * u]];
  if (layout === 2) return [[r.x - 7 * u, half], [r.x + r.width + 7 * u, half]];
  if (layout === 3) return [...corners(pen), [mid, r.y - 6 * u], [mid, r.y + r.height + 6 * u]];
  return corners(pen);
}

export function paintBorder(seed: Seed, ink: Ink): Parameters<typeof border>[4] {
  const { tier, motif, other, n } = seed;
  const [a, b, dark] = ink;
  const random = rng(n * 977 + 11);
  const rand = Array.from({ length: 40 }, () => random());
  const style = RAILS[(n * 5 + Math.floor(n / RAILS.length)) % RAILS.length]!;
  const layout = (n + Math.floor(n / 4)) % 4;
  const inner = Math.floor(n / 3) % 3;
  return (pen, under) => {
    const { c, r, u, s } = pen;
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    if (tier >= 6) {
      // A halo behind the card, breathing.
      const breath = 0.85 + 0.15 * Math.sin(s * 2 + n);
      glow(under, cx, cy, r.height * 0.66, rgb(a), 0.55 * breath);
      if (tier >= 8) {
        under.fillStyle = b;
        under.globalAlpha = 0.28;
        for (let i = 0; i < 14; i++) {
          const at = (i / 14) * TAU + s * 0.25;
          under.beginPath();
          under.moveTo(cx, cy);
          under.lineTo(cx + Math.cos(at) * r.width * 0.78, cy + Math.sin(at) * r.width * 0.78);
          under.lineTo(cx + Math.cos(at + 0.18) * r.width * 0.78, cy + Math.sin(at + 0.18) * r.width * 0.78);
          under.fill();
        }
        under.globalAlpha = 1;
      }
    }
    style(pen, a, b, dark);
    if (tier >= 2) {
      if (inner === 0) rail(pen, -1.6, 1.1, b);
      else if (inner === 1) rail(pen, 10, 0.9, a, [2, 5]);
      else (c.lineDashOffset = s * u * 14), rail(pen, 10, 1.4, b, [14, 22]);
    }
    if (tier >= 5) {
      // Small copies of the shape marching round.
      around(pen, 8 + (n % 3) * 2, 11, () => paintMotif(c, other, 0, 0, 4.6 * u, b, dark, Math.PI), s * 0.02 * (n % 2 ? 1 : -1));
    }
    if (tier >= 1) {
      const size = (tier >= 3 ? 9.5 : 7.5) * u;
      for (const [x, y] of places(pen, layout)) {
        dot(c, x, y, size * 1.06, dark);
        paintMotif(c, motif, x, y, size * (tier >= 4 ? 1 + 0.07 * Math.sin(s * 3 + x) : 1), a, b);
      }
    }
    if (tier >= 3) {
      // A crest across the top.
      const y = r.y - 10 * u;
      c.fillStyle = dark;
      c.strokeStyle = a;
      c.lineWidth = 1.4 * u;
      c.beginPath();
      c.ellipse(cx, y, 19 * u, 11 * u, 0, 0, TAU);
      c.fill();
      c.stroke();
      paintMotif(c, motif, cx, y, 10.5 * u, a, b, tier >= 7 ? Math.sin(s * 1.6) * 0.18 : 0);
      if (tier >= 5) for (const side of [-1, 1]) paintMotif(c, other, cx + side * 27 * u, y + 2 * u, 6 * u, b, a, side * 0.25);
    }
    if (tier >= 4) {
      const count = 5 + tier * 2;
      for (let i = 0; i < count; i++) {
        const at = frac(rand[i]! + s * 0.06 * (i % 2 ? 1 : -1));
        const p = edge(r, at, -u * (5 + 9 * rand[i + 12]!));
        const twinkle = Math.max(0, Math.sin(s * (2 + rand[i + 4]!) + i * 2));
        sparkle(c, p.x, p.y, u * 4.2 * twinkle, i % 3 ? b : '#ffffff');
      }
    }
    if (tier >= 7) {
      for (let i = 0; i < 3; i++) {
        const at = s * (0.9 + (n % 3) * 0.2) + (i * TAU) / 3;
        const x = cx + Math.cos(at) * r.width * 0.68;
        const y = cy + Math.sin(at) * r.height * 0.58;
        const layer = Math.sin(at) > 0 ? c : under;
        glow(layer, x, y, 9 * u, rgb(a), 0.8);
        paintMotif(layer, tier >= 8 ? motif : other, x, y, 6 * u, '#ffffff', a, at);
      }
    }
    if (tier >= 8) {
      c.globalAlpha = 0.55;
      rail(pen, 13, 1.6, sweep(pen, ['#ff5a5a', '#ffd23f', '#5fd07a', '#4a9dff', '#c07bff', '#ff5a5a'], frac(s * 0.3) * r.width - r.width / 2));
      c.globalAlpha = 1;
    }
  };
}

const BLURB = ['A plain', 'A tidy', 'A sharp', 'A crisp', 'A bold', 'A lively', 'A blazing', 'A towering', 'The loudest'];

const counts: Record<Flavour, number> = { magic: 0, scrolls: 0, hoops: 0, usa: 0 };

/** The Magic borders are drawn above; the other three themes wear the materials in frames/themed.ts. */
export const PACK_BORDERS: readonly FrameCosmetic[] = seeds(300, 0, ['Trim', 'Frame', 'Ward', 'Edge', 'Crest', 'Bind', 'Lining']).map((seed) => {
  const { flavour, rarity, tier } = seed;
  const nth = counts[flavour]++;
  if (flavour === 'magic') {
    return border(seed.slug, seed.name, rarity, `${BLURB[tier]} ${seed.name.split(' ').slice(0, -1).join(' ').toLowerCase()} border.`, paintBorder(seed, seed.ink));
  }
  const materials = MATERIALS[flavour];
  const material = materials[nth % materials.length]!;
  const ways = WAYS[flavour];
  const [word, a, b, d] = ways[(Math.floor(nth / materials.length) + (nth % materials.length) + 5) % ways.length]!;
  const name = `${word} ${material.name}`;
  return border(slugOf(name), name, rarity, material.blurb, paintThemed(material, trimOf(a, b, d, tier)));
});
