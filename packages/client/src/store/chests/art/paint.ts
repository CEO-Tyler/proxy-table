// The brushes the chest painters share. Everything is drawn in "chest units": x = 0 is the middle,
// y = 0 is the floor for a body and the rim for a lid, up is negative.
import { rng } from '../../../cosmetics/fx.js';
import type { ChestTier } from '../types.js';

export type G = CanvasRenderingContext2D;
/** Dark, mid, light. */
export type Ramp = readonly [string, string, string];

export interface Style {
  tier: ChestTier;
  /** 0 (rare) .. 5 (super epic legendary). */
  level: number;
  /** The tier colour as `r,g,b`. */
  rgb: string;
  /** A second colour for sparks and gems. */
  rgb2: string;
  /** Trim metal. */
  metal: Ramp;
  /** Deep violet with a painted sky instead of the theme's own materials. */
  cosmic: boolean;
}

const STEEL: Ramp = ['#2c3648', '#8796b0', '#eef4ff'];
const AMETHYST: Ramp = ['#36274f', '#9a86c4', '#f4eaff'];
const ROSE: Ramp = ['#5a2440', '#d98aa6', '#fff0f4'];
const GOLD: Ramp = ['#6a3f05', '#e3a622', '#fff4bd'];
const REDGOLD: Ramp = ['#5a1a06', '#e8792a', '#ffe9b0'];
const BRIGHTGOLD: Ramp = ['#7a4a08', '#f4be3c', '#fffbe0'];

export const STYLES: Record<ChestTier, Style> = {
  rare: { tier: 'rare', level: 0, rgb: '74,157,255', rgb2: '170,215,255', metal: STEEL, cosmic: false },
  epic: { tier: 'epic', level: 1, rgb: '180,92,255', rgb2: '225,185,255', metal: AMETHYST, cosmic: false },
  'super-epic': { tier: 'super-epic', level: 2, rgb: '255,79,195', rgb2: '255,190,232', metal: ROSE, cosmic: false },
  legendary: { tier: 'legendary', level: 3, rgb: '255,174,34', rgb2: '255,232,150', metal: GOLD, cosmic: false },
  'super-legendary': { tier: 'super-legendary', level: 4, rgb: '255,81,54', rgb2: '255,190,80', metal: REDGOLD, cosmic: false },
  'super-epic-legendary': { tier: 'super-epic-legendary', level: 5, rgb: '156,82,255', rgb2: '77,255,240', metal: BRIGHTGOLD, cosmic: true },
};

export function path(g: G, pts: readonly number[], close = true): void {
  g.beginPath();
  g.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
  if (close) g.closePath();
}

export function circle(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

export function vgrad(g: G, y0: number, y1: number, stops: readonly string[]): CanvasGradient {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}

export function hgrad(g: G, x0: number, x1: number, stops: readonly string[]): CanvasGradient {
  const gr = g.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}

/** Banded shine that reads as polished metal. */
export function sheen(g: G, y0: number, y1: number, m: Ramp): CanvasGradient {
  return vgrad(g, y0, y1, [m[2], m[1], m[0], m[1], m[2], m[1], m[0]]);
}

export function stroke(g: G, color: string | CanvasGradient, width: number): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

export function fill(g: G, color: string | CanvasGradient): void {
  g.fillStyle = color;
  g.fill();
}

/** A raised metal edge along whatever `shape` traces. */
export function bevel(g: G, shape: () => void, width: number, m: Ramp): void {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  shape();
  stroke(g, '#0b0712', width + 1.6);
  shape();
  stroke(g, m[0], width);
  shape();
  stroke(g, m[1], width * 0.66);
  g.save();
  g.translate(-width * 0.1, -width * 0.16);
  shape();
  stroke(g, m[2], Math.max(0.35, width * 0.2));
  g.restore();
}

/** A flat strap of metal with a bright top edge. */
export function band(g: G, x: number, y: number, w: number, h: number, m: Ramp): void {
  const across = w >= h;
  g.fillStyle = '#0b0712';
  g.fillRect(x - 0.9, y - 0.9, w + 1.8, h + 1.8);
  g.fillStyle = across ? vgrad(g, y, y + h, [m[2], m[1], m[0], m[1]]) : hgrad(g, x, x + w, [m[1], m[2], m[1], m[0]]);
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  if (across) g.fillRect(x, y, w, 0.8);
  else g.fillRect(x + w * 0.22, y, 0.8, h);
}

export function rivet(g: G, x: number, y: number, r: number, m: Ramp): void {
  circle(g, x + r * 0.25, y + r * 0.4, r * 1.15);
  fill(g, 'rgba(0,0,0,0.55)');
  circle(g, x, y, r);
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.45, 0, x, y, r);
  gr.addColorStop(0, m[2]);
  gr.addColorStop(0.55, m[1]);
  gr.addColorStop(1, m[0]);
  fill(g, gr);
}

/** A cut stone in a bezel. `rgb` is `r,g,b`. */
export function gem(g: G, x: number, y: number, r: number, rgb: string, m: Ramp, sides = 8): void {
  const ring = (k: number): number[] => {
    const pts: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2 + (sides === 4 ? 0 : Math.PI / sides);
      pts.push(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
    }
    return pts;
  };
  circle(g, x, y, r * 1.45);
  fill(g, '#0b0712');
  circle(g, x, y, r * 1.34);
  fill(g, sheen(g, y - r * 1.4, y + r * 1.4, m));
  const outer = ring(1.06);
  const table = ring(0.52);
  path(g, outer);
  fill(g, `rgb(${rgb})`);
  for (let i = 0; i < sides; i++) {
    const j = ((i + 1) % sides) * 2;
    const k = i * 2;
    path(g, [outer[k]!, outer[k + 1]!, outer[j]!, outer[j + 1]!, table[j]!, table[j + 1]!, table[k]!, table[k + 1]!]);
    const lit = Math.cos(((i + 0.5) / sides) * Math.PI * 2 + Math.PI * 0.25);
    fill(g, lit > 0 ? `rgba(255,255,255,${0.55 * lit})` : `rgba(20,0,40,${-0.6 * lit})`);
  }
  path(g, table);
  const gr = g.createLinearGradient(x - r, y - r, x + r, y + r);
  gr.addColorStop(0, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.5, `rgba(${rgb},0.2)`);
  gr.addColorStop(1, 'rgba(255,255,255,0.35)');
  fill(g, gr);
  circle(g, x - r * 0.3, y - r * 0.34, r * 0.17);
  fill(g, '#ffffff');
}

/** A curling vine of metal from (x,y) heading towards `dir` (1 right, -1 left). */
export function filigree(g: G, x: number, y: number, size: number, dir: 1 | -1, up: 1 | -1, m: Ramp): void {
  g.save();
  g.translate(x, y);
  g.scale(dir * size, up * size);
  const trace = (): void => {
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(5, -1, 11, -2, 13, -7);
    g.bezierCurveTo(14.5, -11, 9, -13.5, 7.5, -10);
    g.bezierCurveTo(6.5, -7.5, 9.5, -6, 10.5, -8);
    g.moveTo(8, -1.6);
    g.bezierCurveTo(13, 3, 19, 0, 18, -4);
    g.bezierCurveTo(17, -7, 13.8, -5, 15.2, -3);
    g.moveTo(3, -0.6);
    g.bezierCurveTo(2, -6, -1, -7, -1.5, -11);
  };
  g.lineCap = 'round';
  trace();
  stroke(g, 'rgba(8,4,14,0.85)', 2.6);
  trace();
  stroke(g, m[1], 1.45);
  g.translate(-0.25, -0.3);
  trace();
  stroke(g, m[2], 0.45);
  for (const [px, py] of [[-1.5, -11], [13, -7.2], [18, -4]] as const) {
    circle(g, px, py, 1.25);
    fill(g, m[2]);
  }
  g.restore();
}

/** Upright boards with grain, inside whatever is already clipped. */
export function planks(g: G, x: number, y: number, w: number, h: number, n: number, base: Ramp, seed: number): void {
  const r = rng(seed);
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const px = x + i * pw;
    g.fillStyle = hgrad(g, px, px + pw, [base[0], base[1], base[1], base[0]]);
    g.fillRect(px, y, pw, h);
    for (let k = 0; k < 9; k++) {
      const gx = px + 1.5 + r() * (pw - 3);
      const gy = y + r() * h * 0.7;
      const len = h * (0.2 + r() * 0.6);
      g.beginPath();
      g.moveTo(gx, gy);
      g.bezierCurveTo(gx + r() * 3 - 1.5, gy + len * 0.3, gx + r() * 3 - 1.5, gy + len * 0.6, gx + r() * 2 - 1, gy + len);
      stroke(g, k % 3 === 0 ? 'rgba(255,225,180,0.16)' : 'rgba(10,4,0,0.42)', 0.35 + r() * 0.55);
    }
    if (r() > 0.45) {
      const kx = px + pw * (0.3 + r() * 0.4);
      const ky = y + h * (0.2 + r() * 0.6);
      for (let q = 3; q > 0; q--) {
        g.beginPath();
        g.ellipse(kx, ky, q * 0.9, q * 1.8, 0.1, 0, Math.PI * 2);
        stroke(g, 'rgba(15,6,0,0.5)', 0.5);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillRect(px + pw - 0.7, y, 1.4, h);
    g.fillStyle = 'rgba(255,230,190,0.18)';
    g.fillRect(px + 0.7, y, 0.7, h);
  }
}

export function star(g: G, x: number, y: number, r: number, color: string | CanvasGradient, points = 5, inner = 0.45, turn = 0): void {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2 + turn;
    const rr = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  fill(g, color);
}

export interface Vortex {
  x: number;
  y: number;
  r: number;
  spin: 1 | -1;
}

/**
 * Impasto brush strokes that follow whirlpools, after the night skies of the post-impressionists.
 * `fade` gives each point an alpha, so a round sky can dissolve at its edge.
 */
export function brushSky(
  g: G, x0: number, y0: number, w: number, h: number, vortices: readonly Vortex[],
  count: number, len: number, width: number, seed: number, fade?: (x: number, y: number) => number,
): void {
  const r = rng(seed);
  const sky = ['#2a0f66', '#3b1a8f', '#5b2bd0', '#7a3df0', '#1d2a9c', '#2f55d8', '#9d63ff', '#190a45', '#c58bff', '#4a1aa8'];
  const flow = (x: number, y: number): [number, number, number] => {
    let dx = 1;
    let dy = Math.sin(x * 0.07 + y * 0.03) * 0.7;
    let near = 9;
    for (const v of vortices) {
      const ox = x - v.x;
      const oy = y - v.y;
      const d = Math.hypot(ox, oy) || 1;
      const q = d / v.r;
      near = Math.min(near, q);
      const pull = Math.exp(-q * q * 0.6) * 7;
      dx += ((-oy / d) * v.spin - (ox / d) * 0.14) * pull;
      dy += ((ox / d) * v.spin - (oy / d) * 0.14) * pull;
    }
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m, near];
  };
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = x0 + r() * w;
    let y = y0 + r() * h;
    const near = flow(x, y)[2];
    const pick = r();
    let color = sky[Math.floor(r() * sky.length)]!;
    if (near < 0.28) color = pick < 0.55 ? '#ffd96a' : '#fff6c8';
    else if (near < 0.55) color = pick < 0.35 ? '#4dfff0' : pick < 0.5 ? '#e7d4ff' : color;
    else if (near < 1.3 && pick < 0.14) color = '#4dfff0';
    else if (pick > 0.97) color = '#ffd96a';
    g.globalAlpha = Math.max(0, Math.min(1, (fade ? fade(x, y) : 1) * (0.6 + r() * 0.4)));
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      const [dx, dy] = flow(x, y);
      x += (dx * len) / 3;
      y += (dy * len) / 3;
      g.lineTo(x, y);
    }
    stroke(g, color, width * (0.55 + r() * 0.8));
  }
  g.restore();
}

/** A painted star: white heart inside broken rings of gold. */
export function paintedStar(g: G, x: number, y: number, r: number, seed: number): void {
  const rand = rng(seed);
  g.save();
  g.lineCap = 'round';
  const glow = g.createRadialGradient(x, y, 0, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(255,240,170,0.95)');
  glow.addColorStop(0.4, 'rgba(255,205,80,0.35)');
  glow.addColorStop(1, 'rgba(255,190,60,0)');
  g.fillStyle = glow;
  g.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
  for (let ring = 0; ring < 3; ring++) {
    const rr = r * (0.65 + ring * 0.45);
    for (let a = rand(); a < Math.PI * 2; a += 0.75) {
      g.beginPath();
      g.arc(x, y, rr, a, a + 0.5);
      stroke(g, ['#fff3b0', '#ffd257', '#7ffcf0'][ring]!, r * 0.2);
    }
  }
  circle(g, x, y, r * 0.42);
  fill(g, '#fffdf0');
  g.restore();
}
