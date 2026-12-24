// One thing drawn at any of the six qualities: a child's crayon, a school notebook, clean vector,
// arcade pixels, polished, and more polish than is sensible.
import { glint, linear, lit, poly, shine, sprite, TAU, type C } from '../cosmetics/art/kit.js';
import { rng } from '../cosmetics/fx.js';
import type { Motif } from './motifs.js';

export interface Look {
  a: string;
  b: string;
  d: string;
}

const noise = ((): number[] => {
  const next = rng(77);
  return Array.from({ length: 512 }, () => next());
})();
export const R = (i: number): number => noise[((i % 512) + 512) % 512]!;

export const rgb = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  return `${n >> 16},${(n >> 8) & 255},${n & 255}`;
};

/** Draws a doodle string in a -50..50 box. `jitter` shakes every point; `seed` picks the shake. */
function doodle(c: C, code: string, look: Look, jitter: number, seed: number, ink: string, width: number, fill: string): void {
  let i = seed;
  const j = (): number => (R(i++) - 0.5) * jitter;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const stroke of code.split(';')) {
    const [kind = '', ...rest] = stroke.trim().split(' ');
    const v = rest.map(Number);
    c.beginPath();
    if (kind.toLowerCase() === 'o') {
      for (let k = 0; k <= 12; k++) {
        const x = v[0]! + Math.cos((k / 12) * TAU) * v[2]! + j();
        const y = v[1]! + Math.sin((k / 12) * TAU) * v[2]! + j();
        if (k) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
    } else {
      for (let k = 0; k < v.length; k += 2) {
        const x = v[k]! + j();
        const y = v[k + 1]! + j();
        if (k) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      if (kind.toLowerCase() === 'p') c.closePath();
    }
    if (kind !== kind.toLowerCase()) {
      c.fillStyle = fill;
      c.fill();
    }
    c.strokeStyle = ink;
    c.lineWidth = width;
    c.stroke();
  }
  void look;
}

const PIXELS = 26;
const pixelCache = new Map<Motif, HTMLCanvasElement | null>();
/** The proper drawing shrunk to a few dozen pixels, once. Null where there is no real canvas. */
function pixelated(motif: Motif): HTMLCanvasElement | null {
  let found = pixelCache.get(motif);
  if (found !== undefined) return found;
  found = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PIXELS;
    const c = canvas.getContext?.('2d');
    if (c) {
      c.translate(PIXELS / 2, PIXELS / 2);
      c.scale(PIXELS / 104, PIXELS / 104);
      motif.draw(c);
      found = canvas;
    }
  }
  pixelCache.set(motif, found);
  return found;
}

/** `size` is half the width in pixels. `t` is milliseconds. */
export function icon(c: C, motif: Motif, tier: number, look: Look, x: number, y: number, size: number, t: number, turn = 0, seed = 0): void {
  if (size <= 1) return;
  const s = t / 1000;
  if (tier === 0) {
    const boil = Math.floor(s * 5) * 37 + seed;
    sprite(c, x, y, size, turn, () => {
      doodle(c, motif.doodle, look, 9, boil, look.d === '#000000' ? '#222' : look.b, 6.5, look.a);
      // A second go over the lines, not quite on top.
      doodle(c, motif.doodle, look, 11, boil + 200, `rgba(${rgb(look.a)},0.55)`, 3, 'rgba(0,0,0,0)');
    });
  } else if (tier === 1) {
    sprite(c, x, y, size, turn, () => {
      c.beginPath();
      c.arc(0, 0, 54, 0, TAU);
      c.fillStyle = '#f7f4ea';
      c.fill();
      c.strokeStyle = '#9fc0e8';
      c.lineWidth = 1.5;
      for (let ly = -36; ly <= 36; ly += 12) {
        c.beginPath();
        c.moveTo(-46, ly);
        c.lineTo(46, ly);
        c.stroke();
      }
      doodle(c, motif.doodle, look, 1.6, seed, '#1d2a6b', 3.4, `rgba(${rgb(look.a)},0.75)`);
    });
  } else if (tier === 2) {
    sprite(c, x, y, size, turn, () => motif.draw(c));
  } else if (tier === 3) {
    const art = pixelated(motif);
    const step = Math.max(1, size / 13);
    const sx = Math.round(x / step) * step;
    const sy = Math.round(y / step) * step;
    if (art) {
      const was = c.imageSmoothingEnabled;
      c.imageSmoothingEnabled = false;
      sprite(c, sx, sy, size, Math.round(turn * 4) / 4, () => c.drawImage(art, -52, -52, 104, 104));
      c.imageSmoothingEnabled = was;
    } else sprite(c, sx, sy, size, turn, () => motif.draw(c));
  } else {
    if (tier === 5) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + s * 0.8;
        lit(c, () => poly(c, [x, y, x + Math.cos(a - 0.1) * size * 2.1, y + Math.sin(a - 0.1) * size * 2.1, x + Math.cos(a + 0.1) * size * 2.1, y + Math.sin(a + 0.1) * size * 2.1], linear(c, x, y, x + Math.cos(a) * size * 2.1, y + Math.sin(a) * size * 2.1, [[0, `rgba(${rgb(look.a)},0.6)`], [1, `rgba(${rgb(look.a)},0)`]])));
      }
      shine(c, x, y, size * 2, rgb(look.b), 0.5);
    }
    shine(c, x, y, size * 1.6, rgb(look.a), 0.7 + 0.15 * Math.sin(s * 4 + seed));
    sprite(c, x, y, size, turn, () => motif.draw(c));
    const tw = Math.max(0, Math.sin(s * 3.3 + seed));
    glint(c, x - size * 0.45, y - size * 0.5, size * 0.9 * tw, '255,255,255', tw);
    if (tier === 5) glint(c, x + size * 0.55, y + size * 0.3, size * 0.8 * (1 - tw), rgb(look.b), 1 - tw);
  }
}
