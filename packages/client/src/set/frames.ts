// Borders and auras: one painter for each of the six qualities, dressed by theme.
import { disc, linear, lit, poly, shine, sprite, star, TAU, type C } from '../cosmetics/art/kit.js';
import type { FrameCosmetic, AuraCosmetic, FrameEffect, Rect } from '../cosmetics/types.js';
import { icon as draw, R, rgb, type Look } from './icon.js';
import { MOTIFS, type Motif } from './motifs.js';
import type { Slot } from './spec.js';

/** The pieces on a border or aura, drawn large enough to tell what they are on a small card. */
const icon: typeof draw = (c, motif, tier, look, x, y, size, t, turn, seed) => draw(c, motif, tier, look, x, y, size * 1.5, t, turn, seed);

export interface Dress {
  slot: Slot;
  motif: Motif;
  other: Motif;
  look: Look;
  /** 0, 1 or 2: where the pieces sit. */
  lay: number;
  seed: number;
}

export function dress(slot: Slot, salt: number): Dress {
  const motifs = MOTIFS[slot.theme.id];
  const i = slot.n % motifs.length;
  const round = Math.floor(slot.n / motifs.length);
  const [a, b, d] = slot.theme.palettes[(slot.n * 3 + round + slot.tier + salt) % slot.theme.palettes.length]!;
  return { slot, motif: motifs[i]!, other: motifs[(i + 3 + round) % motifs.length]!, look: { a, b, d }, lay: (round + slot.n + salt) % 3, seed: slot.n * 17 + slot.tier * 101 + salt };
}

/** A point `k` (0..1) of the way round the card, `out` pixels outside it. */
export function at(r: Rect, k: number, out: number): { x: number; y: number } {
  const w = r.width + out * 2;
  const h = r.height + out * 2;
  let d = (((k % 1) + 1) % 1) * (w + h) * 2;
  const x = r.x - out;
  const y = r.y - out;
  if (d < w) return { x: x + d, y };
  d -= w;
  if (d < h) return { x: x + w, y: y + d };
  d -= h;
  if (d < w) return { x: x + w - d, y: y + h };
  return { x, y: y + h - (d - w) };
}

export const path = (c: C, pts: readonly { x: number; y: number }[], color: string, width: number): void => {
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.5, width);
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke();
};
export function box(c: C, r: Rect, out: number, width: number, style: string | CanvasGradient, radius: number): void {
  c.strokeStyle = style;
  c.lineWidth = Math.max(0.5, width);
  c.beginPath();
  c.roundRect(r.x - out, r.y - out, r.width + out * 2, r.height + out * 2, Math.max(0, radius));
  c.stroke();
}
export function words(c: C, value: string, x: number, y: number, size: number, fill: string | CanvasGradient, edge: string, font = 'Impact, sans-serif', max?: number): void {
  if (size < 2) return;
  c.font = `900 ${size.toFixed(1)}px ${font}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = size * 0.2;
  c.strokeStyle = edge;
  c.strokeText(value, x, y, max);
  c.fillStyle = fill;
  c.fillText(value, x, y, max);
}
export const metal = (c: C, r: Rect, s: number, look: Look): CanvasGradient => {
  const shift = ((s * 0.35) % 2) - 1;
  return linear(c, r.x + shift * r.width, r.y, r.x + (shift + 1.2) * r.width, r.y + r.height, [[0, look.d], [0.25, look.a], [0.45, '#ffffff'], [0.65, look.a], [0.85, look.b], [1, look.d]]);
};
export function beam(c: C, x: number, y: number, angle: number, length: number, spread: number, color: string, alpha: number): void {
  const ex = x + Math.cos(angle) * length;
  const ey = y + Math.sin(angle) * length;
  lit(c, () => poly(c, [x, y, ex - spread, ey, ex + spread, ey], linear(c, x, y, ex, ey, [[0, `rgba(${color},${alpha})`], [1, `rgba(${color},0)`]])));
}
export function embers(c: C, x: number, y: number, size: number, s: number, seed: number, count: number, color: string): void {
  lit(c, () => {
    for (let i = 0; i < count; i++) {
      const k = (s * (1.2 + R(seed + i)) + R(seed + i + 7)) % 1;
      disc(c, x + (R(seed + i + 3) - 0.5) * size * 1.8 * (1 - k), y - k * size * 2.4, size * (1 - k) * 0.4, `rgba(${color},${0.75 * (1 - k)})`);
    }
  });
}
/** The far-off shape behind a top-tier card: city, mountains, or spires. */
export function skyline(c: C, r: Rect, u: number, s: number, d: Dress): void {
  const base = r.y + r.height + 16 * u;
  const theme = d.slot.theme.id;
  for (let i = 0; i < 13; i++) {
    const w = 11 * u;
    const x = r.x - 22 * u + i * w;
    const h = (16 + R(d.seed + i) * 34) * u;
    c.fillStyle = d.look.d;
    if (theme === 'scrolls') poly(c, [x - w * 0.6, base, x + w / 2, base - h * 1.2, x + w * 1.6, base], d.look.d);
    else if (theme === 'magic') poly(c, [x, base, x + w * 0.25, base - h, x + w / 2, base - h - 9 * u, x + w * 0.75, base - h, x + w, base], d.look.d);
    else c.fillRect(x, base - h, w - u, h);
    for (let j = 0; j < 6; j++) if (R(i * 9 + j + d.seed) > 0.6) disc(c, x + (j % 2) * 4 * u + 3 * u, base - h + 6 * u + Math.floor(j / 2) * 7 * u, 1.1 * u, Math.sin(s * 2 + i * j) > -0.6 ? '#ffe6a0' : d.look.b);
  }
}

type Paint = (under: C, over: C, r: Rect, u: number, s: number, d: Dress) => void;
const PIXEL_HUES = (d: Dress): string[] => [d.look.a, d.look.b, '#ffffff', d.look.a];
const paper = '#f7f4ea';
const INK = '#1d2a6b';

export const BORDER: readonly Paint[] = [
  // Common: crayon, by someone small.
  (_under, c, r, u, s, d) => {
    const boil = Math.floor(s * 5);
    const shake = (i: number): number => (R(i + boil * 31 + d.seed) - 0.5) * 6 * u;
    const scrawl = (out: number, color: string, seed: number): void => {
      const n = 29;
      c.globalAlpha = 0.85;
      path(c, Array.from({ length: n }, (_, i) => {
        const p = at(r, i / (n - 1), out * u);
        const zig = d.lay === 1 ? (i % 2 ? 2.5 : -2.5) * u : d.lay === 2 ? Math.sin(i * 1.9) * 3 * u : 0;
        return { x: p.x + shake(seed + i) + zig, y: p.y + shake(seed + i + 50) + zig };
      }), color, 3.4 * u);
      c.globalAlpha = 1;
    };
    scrawl(3, d.look.a, 0);
    scrawl(7, d.look.b, 100);
    const spots = [[r.x - 2 * u, r.y - 3 * u], [r.x + r.width + 2 * u, r.y - 2 * u], [r.x + r.width + 4 * u, r.y + r.height]] as const;
    icon(c, d.motif, 0, d.look, spots[d.lay]![0], spots[d.lay]![1], 13 * u, s * 1000, 0.1 - d.lay * 0.15, d.seed);
    icon(c, d.other, 0, d.look, spots[(d.lay + 2) % 3]![0], spots[(d.lay + 2) % 3]![1], 9 * u, s * 1000, -0.2, d.seed + 5);
    words(c, `${d.motif.name.toUpperCase()}!!`, r.x + r.width / 2, d.lay === 2 ? r.y + r.height + 13 * u : r.y - 14 * u + shake(3) / 2, 11 * u, d.look.a, '#ffffff', '"Comic Sans MS", cursive');
  },
  // Uncommon: the back of a school notebook.
  (_under, c, r, u, s, d) => {
    const band = 11 * u;
    c.save();
    c.beginPath();
    c.rect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2);
    c.rect(r.x + 2 * u, r.y + 2 * u, r.width - 4 * u, r.height - 4 * u);
    c.clip('evenodd');
    c.fillStyle = d.lay === 2 ? '#fff3b0' : paper;
    c.fillRect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2);
    for (let y = r.y - band; y < r.y + r.height + band; y += 6 * u) path(c, [{ x: r.x - band, y }, { x: r.x + r.width + band, y }], '#9fc0e8', 0.8 * u);
    if (d.lay === 1) for (let x = r.x - band; x < r.x + r.width + band; x += 6 * u) path(c, [{ x, y: r.y - band }, { x, y: r.y + r.height + band }], '#9fc0e8', 0.8 * u);
    else path(c, [{ x: r.x - 5 * u, y: r.y - band }, { x: r.x - 5 * u, y: r.y + r.height + band }], '#e2707a', 0.9 * u);
    c.restore();
    c.strokeStyle = INK;
    c.lineWidth = 1.2 * u;
    for (const out of [band, -2 * u]) c.strokeRect(r.x - out, r.y - out, r.width + out * 2, r.height + out * 2);
    for (let i = 0; i < 4; i++) star(c, r.x + (R(d.seed + i) * r.width), i % 2 ? r.y - 5 * u : r.y + r.height + 5 * u, 3.4 * u, d.look.a, INK);
    const p = at(r, s * 0.08 + d.lay * 0.3, band * 0.6);
    icon(c, d.motif, 1, d.look, p.x, p.y, 10 * u, s * 1000, Math.sin(s * 2) * 0.3, d.seed);
    icon(c, d.other, 1, d.look, r.x + r.width + 2 * u, r.y, 11 * u, s * 1000, 0.25, d.seed + 3);
    words(c, d.slot.theme.places[d.slot.n % 10]!.toUpperCase(), r.x + r.width / 2, r.y + r.height + 5.5 * u, 7.5 * u, INK, paper, '"Comic Sans MS", cursive', r.width);
  },
  // Rare: clean work from art class.
  (under, c, r, u, s, d) => {
    const band = 9 * u;
    shine(under, r.x + r.width / 2, r.y + r.height / 2, r.height * 0.72, rgb(d.look.a), 0.35);
    c.fillStyle = linear(c, r.x, r.y, r.x + r.width, r.y + r.height, [[0, d.look.d], [0.35, d.look.a], [0.65, d.look.d], [1, d.look.a]]);
    c.beginPath();
    c.roundRect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2, 8 * u);
    c.rect(r.x + u, r.y + u, r.width - 2 * u, r.height - 2 * u);
    c.fill('evenodd');
    for (let i = 0; i < 40; i++) {
      const a = at(r, i / 40, u);
      const b = at(r, (i + d.lay * 0.5) / 40, band);
      path(c, [a, b], 'rgba(0,0,0,0.3)', 0.7 * u);
    }
    box(c, r, band * 0.55, 1.2 * u, d.look.b, 5 * u);
    box(c, r, band, u, d.look.d, 8 * u);
    if (d.lay === 0) for (const k of [0, 0.5]) icon(c, d.other, 2, d.look, at(r, k + 0.17, 4 * u).x, at(r, k + 0.17, 4 * u).y, 7 * u, s * 1000);
    else for (let i = 0; i < 4; i++) {
      const p = at(r, [0, 0.21, 0.5, 0.71][i]!, 5 * u);
      disc(c, p.x, p.y, 3.4 * u, d.look.b, d.look.d, u);
    }
    icon(c, d.motif, 2, d.look, r.x + r.width / 2, r.y - 10 * u + Math.sin(s * 2) * u, 16 * u, s * 1000);
    const hop = Math.abs(Math.sin(s * 3.2));
    icon(c, d.lay === 2 ? d.other : d.motif, 2, d.look, r.x + r.width + 3 * u, r.y + r.height - 2 * u - hop * 16 * u, 10 * u, s * 1000, Math.sin(s * 3) * 0.3);
  },
  // Epic: an indie game.
  (under, c, r, u, s, d) => {
    const px = Math.max(2, Math.round(3.2 * u));
    const snap = (v: number): number => Math.round(v / px) * px;
    const dot = (x: number, y: number, w: number, h: number, color: string): void => {
      c.fillStyle = color;
      c.fillRect(snap(x), snap(y), w, h);
    };
    shine(under, r.x + r.width / 2, r.y + r.height / 2, r.height * 0.8, rgb(d.look.b), 0.4 + 0.1 * Math.sin(s * 4));
    const hues = PIXEL_HUES(d);
    for (let i = 0; i < 112; i++) {
      const k = i / 112;
      for (const ring of [1, 2, 3]) {
        const p = at(r, k, ring * px);
        dot(p.x, p.y, px, px, ring === 2 ? d.look.d : '#10081f');
      }
      if (i % (3 + d.lay) === 0) {
        const p = at(r, k, 2 * px);
        dot(p.x, p.y, px, px, hues[(i + Math.floor(s * 8)) % 4]!);
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = r.x + (i / 12) * (r.width - px * 2);
      const h = (1 + Math.floor(R(i + d.seed) * 3)) * px;
      const y = r.y + r.height + px * 6 - h - (Math.floor(s * 4 + i) % 3 === 0 ? px : 0);
      dot(x, y, px * 2, h, hues[(i + d.lay) % 4]!);
    }
    const frame = Math.floor(s * 12) / 12;
    const p = at(r, frame * 0.16 + d.lay * 0.33, px * 3);
    for (let t = 1; t <= 4; t++) {
      const q = at(r, frame * 0.16 + d.lay * 0.33 - t * 0.025, px * 3);
      dot(q.x, q.y, px, px, hues[t - 1]!);
    }
    icon(c, d.motif, 3, d.look, p.x, p.y, px * 4.6, s * 1000);
    icon(c, d.other, 3, d.look, r.x + r.width / 2, r.y - px * 6, px * 5, s * 1000, 0, d.seed);
    if (Math.floor(s * 2) % 2 === 0) words(c, d.slot.theme.shouts[d.slot.n % 7]!, r.x + r.width / 2, r.y + r.height + px * 10, px * 3.4, '#ffd23f', '#1a1033', '"Courier New", monospace', r.width * 1.4);
  },
  // Legendary: a big-budget title.
  (under, c, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    beam(under, r.x - 8 * u, r.y - 26 * u, 1.15 + Math.sin(s) * 0.25, 190 * u, 26 * u, rgb(d.look.b), 0.4);
    beam(under, r.x + r.width + 8 * u, r.y - 26 * u, 1.99 - Math.sin(s * 1.1) * 0.25, 190 * u, 26 * u, rgb(d.look.a), 0.4);
    shine(under, cx, r.y + r.height / 2, r.height * 0.85, rgb(d.look.a), 0.45);
    box(c, r, 5 * u, 9 * u, '#0c0806', 9 * u);
    box(c, r, 5 * u, 6.5 * u, metal(c, r, s, d.look), 9 * u);
    box(c, r, 1.6 * u, 0.9 * u, 'rgba(255,245,220,0.9)', 6 * u);
    box(c, r, 9 * u, 0.9 * u, d.look.b, 12 * u);
    const studs = 36 + d.lay * 6;
    for (let i = 0; i < studs; i++) {
      const p = at(r, i / studs, 5 * u);
      const on = (i + Math.floor(s * 14)) % 5 === 0;
      disc(c, p.x, p.y, 1.4 * u, on ? '#ffffff' : d.look.d);
      if (on) shine(c, p.x, p.y, 6 * u, rgb(d.look.b), 0.8);
    }
    const k = s * 0.22;
    for (let i = 14; i > 0; i--) {
      const q = at(r, k - i * 0.012, 8 * u);
      shine(c, q.x, q.y, (12 - i * 0.6) * u, rgb(d.look.a), 0.5 * (1 - i / 15));
    }
    const p = at(r, k, 8 * u);
    embers(c, p.x, p.y, 9 * u, s, d.seed, 16, rgb(d.look.a));
    icon(c, d.other, 4, d.look, p.x, p.y, 9.5 * u, s * 1000, Math.sin(s * 3) * 0.4, d.seed);
    icon(c, d.motif, 4, d.look, cx, r.y - 11 * u, 17 * u + Math.sin(s * 2) * u, s * 1000, 0, d.seed);
  },
  // Super epic legendary: everything.
  (under, c, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const slam = (s % 3.2) / 3.2;
    const boom = slam < 0.22 ? 1 - slam / 0.22 : 0;
    shine(under, cx, cy, r.height * 0.95, rgb(d.look.b), 0.55);
    shine(under, cx, r.y + r.height, r.height * 0.6, rgb(d.look.a), 0.5 + boom * 0.3);
    for (let i = 0; i < 6; i++) beam(under, cx + (i - 2.5) * 24 * u, r.y + r.height + 14 * u, -Math.PI / 2 + Math.sin(s * 0.7 + i * 1.7) * 0.55, 185 * u, 9 * u, rgb(i % 2 ? d.look.a : d.look.b), 0.3);
    skyline(under, r, u, s, d);
    for (let i = 0; i < 48; i++) {
      const a = at(r, i / 48 + s * 0.05, 13 * u);
      const b = at(r, i / 48 + s * 0.05 + 0.011, 13 * u);
      lit(under, () => path(under, [a, b], i % 2 ? d.look.a : d.look.b, 1.8 * u));
    }
    const push = boom * 2.5 * u;
    box(c, r, 6 * u + push, 12 * u, '#0b0716', 11 * u);
    box(c, r, 6 * u + push, 9 * u, metal(c, r, s, d.look), 11 * u);
    box(c, r, 6 * u + push, 2.6 * u, d.look.d, 11 * u);
    box(c, r, 11 * u + push, 0.9 * u, '#fff5cd', 15 * u);
    box(c, r, 1.2 * u, 0.9 * u, '#fff5cd', 5 * u);
    for (let i = 0; i < 56; i++) {
      const p = at(r, i / 56, 6 * u + push);
      disc(c, p.x, p.y, 1.25 * u, (i + Math.floor(s * 18)) % 4 === 0 ? '#ffffff' : d.look.a);
    }
    for (let i = 0; i < 18; i++) {
      const q = at(r, s * 0.3 - i * 0.008, 6 * u + push);
      shine(c, q.x, q.y, (9 - i * 0.4) * u, '255,250,220', 0.55 * (1 - i / 18));
    }
    for (const offset of [0, 0.5]) {
      const k = s * 0.2 + offset;
      for (let i = 16; i > 0; i--) {
        const q = at(r, k - i * 0.01, 14 * u);
        shine(c, q.x, q.y, (13 - i * 0.6) * u, rgb(offset ? d.look.b : d.look.a), 0.55 * (1 - i / 17));
      }
      const p = at(r, k, 14 * u);
      if (!offset) embers(c, p.x, p.y, 10 * u, s, d.seed + 9, 22, rgb(d.look.a));
      icon(c, offset ? d.other : d.motif, 4, d.look, p.x, p.y, 10 * u, s * 1000, (offset ? -1 : 1) * s * 2, d.seed);
    }
    icon(c, d.motif, 5, d.look, cx, r.y - 18 * u - push, (16 + boom * 3) * u, s * 1000, 0, d.seed);
    for (let i = -2; i <= 2; i++) if (i) star(c, cx + i * 14 * u, r.y - (10 - Math.abs(i) * 1.5) * u - push, (4.6 - Math.abs(i)) * u, '#fff2b8', d.look.d);
    const by = r.y + r.height + 14 * u + push;
    poly(c, [cx - 52 * u, by - 9 * u, cx + 52 * u, by - 9 * u, cx + 45 * u, by, cx + 52 * u, by + 9 * u, cx - 52 * u, by + 9 * u, cx - 45 * u, by], linear(c, cx, by - 9 * u, cx, by + 9 * u, [[0, d.look.d], [1, '#0a0614']]), '#ffd86b', u);
    words(c, d.slot.theme.banners[d.slot.n % 5]!, cx, by + 0.4 * u, 11.5 * u, metal(c, r, s * 2, d.look), '#0a0614', 'Impact, sans-serif', 84 * u);
    for (let i = 0; i < 34; i++) {
      const k = (s * (0.14 + R(i + 300) * 0.16) + R(i + 340)) % 1;
      const x = r.x - 22 * u + R(i + 260) * (r.width + 44 * u) + Math.sin(s * 3 + i) * 3 * u;
      const y = r.y - 30 * u + k * (r.height + 58 * u);
      if (x > r.x + 4 * u && x < r.x + r.width - 4 * u && y > r.y + 4 * u && y < r.y + r.height - 4 * u) continue;
      sprite(c, x, y, 2.4 * u, s * 5 + i, () => poly(c, [-50, -25, 50, -25, 50, 25, -50, 25], [d.look.a, d.look.b, '#ffffff', '#ffd23f'][i % 4]!), Math.sin(s * 8 + i) || 0.1);
    }
    if (boom > 0) box(c, r, (6 + (1 - boom) * 22) * u, 3 * u * boom, `rgba(255,240,200,${boom})`, 18 * u);
  },
];

export const AURA: readonly Paint[] = [
  (c, _over, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const boil = Math.floor(s * 5);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + (d.lay === 1 ? boil * 0.1 : 0);
      const j = (R(i + boil * 13 + d.seed) - 0.5) * 8 * u;
      const from = { x: cx + Math.cos(a) * 50 * u, y: cy + Math.sin(a) * 70 * u };
      const to = { x: cx + Math.cos(a) * (68 * u + j), y: cy + Math.sin(a) * (92 * u + j) };
      const mid = { x: (from.x + to.x) / 2 + j, y: (from.y + to.y) / 2 - j };
      path(c, d.lay === 2 ? [from, mid, to] : [from, to], i % 2 ? d.look.a : d.look.b, 3.4 * u);
    }
    for (let i = 0; i < 3; i++) icon(c, d.motif, 0, d.look, cx + (i - 1) * 60 * u, i === 1 ? r.y - 18 * u : r.y + r.height + 8 * u, 11 * u, s * 1000, (i - 1) * 0.3, d.seed + i);
  },
  (c, _over, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    for (let loop = 0; loop < 3; loop++) {
      c.strokeStyle = loop === 1 ? d.look.a : INK;
      c.lineWidth = 1.6 * u;
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * TAU;
        const wob = Math.sin(a * (7 + loop * 2 + d.lay) + s * 2) * 4 * u + loop * 4 * u;
        const x = cx + Math.cos(a) * (58 * u + wob);
        const y = cy + Math.sin(a) * (80 * u + wob);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const p = at(r, i / 4 + s * 0.05, 18 * u);
      icon(c, i % 2 ? d.other : d.motif, 1, d.look, p.x, p.y, 9 * u, s * 1000, Math.sin(s + i) * 0.3, d.seed + i);
    }
  },
  (c, _over, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    shine(c, cx, cy, r.height * 0.82, rgb(d.look.a), 0.65 + 0.15 * Math.sin(s * 2));
    for (let ring = 0; ring < 3; ring++) {
      const k = (s * 0.5 + ring / 3) % 1;
      box(c, r, 4 * u + k * 22 * u, 2.4 * u * (1 - k), `rgba(${rgb(ring % 2 ? d.look.b : d.look.a)},${1 - k})`, (8 + k * 20) * u);
    }
    for (let i = 0; i < 5 + d.lay; i++) {
      const p = at(r, i / (5 + d.lay) + s * 0.06 * (d.lay === 1 ? -1 : 1), 19 * u);
      icon(c, d.motif, 2, d.look, p.x, p.y, 7.5 * u, s * 1000, Math.sin(s * 2 + i) * 0.25);
    }
  },
  (c, _over, r, u, s, d) => {
    const px = Math.max(2, Math.round(3.4 * u));
    const snap = (v: number): number => Math.round(v / px) * px;
    const hues = PIXEL_HUES(d);
    shine(c, r.x + r.width / 2, r.y + r.height / 2, r.height * 0.8, rgb(d.look.b), 0.5);
    for (let i = 0; i < 46; i++) {
      const k = (s * (0.25 + R(i + d.seed) * 0.4) + R(i + 90)) % 1;
      const x = r.x - 22 * u + R(i + d.seed + 40) * (r.width + 44 * u);
      const y = d.lay === 1 ? r.y - 26 * u + k * (r.height + 46 * u) : r.y + r.height + 20 * u - k * (r.height + 46 * u);
      const size = px * (k < 0.5 ? 2 : 1);
      c.fillStyle = hues[i % 4]!;
      c.fillRect(snap(x), snap(y), size, size);
    }
    for (let i = 0; i < 4; i++) {
      const p = at(r, i / 4 + Math.floor(s * 8) / 60, 18 * u);
      icon(c, i % 2 ? d.other : d.motif, 3, d.look, p.x, p.y + (Math.floor(s * 6 + i) % 2) * px, px * 3.6, s * 1000);
    }
  },
  (c, _over, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    for (let i = 0; i < 12; i++) beam(c, cx, cy, (i / 12) * TAU + s * 0.25 * (d.lay === 1 ? -1 : 1), 125 * u, 10 * u, rgb(i % 2 ? d.look.a : d.look.b), 0.4);
    shine(c, cx, cy, r.height * 0.85, rgb(d.look.a), 0.75);
    for (let i = 0; i < 5; i++) embers(c, r.x + (i / 4) * r.width, r.y + r.height + 14 * u, 12 * u, s, d.seed + i * 20, 12, rgb(d.look.a));
    for (let i = 0; i < 5; i++) {
      const p = at(r, i / 5 + s * 0.08, 20 * u);
      icon(c, i % 2 ? d.other : d.motif, 4, d.look, p.x, p.y, 8.5 * u, s * 1000, 0, d.seed + i);
    }
  },
  (c, _over, r, u, s, d) => {
    const cx = r.x + r.width / 2;
    const cy = r.y + r.height / 2;
    const pulse = 0.5 + 0.5 * Math.sin(s * 2.6);
    for (let i = 0; i < 18; i++) beam(c, cx, cy, (i / 18) * TAU + s * 0.3, 135 * u, 7 * u, rgb(i % 2 ? d.look.a : '#ffffff'), 0.35);
    shine(c, cx, cy, r.height, rgb(d.look.b), 0.7);
    shine(c, cx, cy, r.height * 0.65, rgb(d.look.a), 0.6 + 0.3 * pulse);
    // A two-armed vortex pulled in towards the card.
    lit(c, () => {
      for (let i = 0; i < 120; i++) {
        const k = (i / 120 + s * 0.12) % 1;
        const a = k * TAU * 2 + (i % 2) * Math.PI + s;
        disc(c, cx + Math.cos(a) * (88 - k * 40) * u, cy + Math.sin(a) * (112 - k * 45) * u, (0.6 + k * 2.2) * u, `rgba(${rgb(i % 2 ? d.look.a : d.look.b)},${0.3 + 0.7 * k})`);
      }
    });
    for (const [out, way] of [[10, 1], [24, -1]] as const) for (let i = 0; i < 3; i++) {
      const p = at(r, i / 3 + way * s * 0.11, out * u);
      icon(c, way > 0 ? d.motif : d.other, way > 0 ? 5 : 4, d.look, p.x, p.y, (way > 0 ? 9 : 7) * u, s * 1000, 0, d.seed + i);
    }
    embers(c, cx, r.y + r.height + 18 * u, 34 * u, s, d.seed, 40, rgb(d.look.a));
  },
];

function effect(paint: Paint, d: Dress, r: Rect): FrameEffect {
  return {
    draw(under, over, t) {
      under.save();
      over.save();
      under.lineCap = over.lineCap = 'round';
      under.lineJoin = over.lineJoin = 'round';
      paint(under, over, r, r.width / 100, t / 1000, d);
      over.restore();
      under.restore();
    },
  };
}

export const borderOf = (id: string, name: string, blurb: string, d: Dress): FrameCosmetic => ({ kind: 'frame', id, name, blurb, rarity: d.slot.rarity, create: (r) => effect(BORDER[d.slot.tier]!, d, r) });
export const auraOf = (id: string, name: string, blurb: string, d: Dress): AuraCosmetic => ({ kind: 'aura', id, name, blurb, rarity: d.slot.rarity, create: (r) => effect(AURA[d.slot.tier]!, d, r) });
