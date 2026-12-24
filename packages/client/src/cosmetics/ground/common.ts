// Shared by the ground effects: the tilted table plane, timing and a few shapes.
import { clamp } from '../fx.js';
import type { Point, Rect } from '../types.js';

export const TAU = Math.PI * 2;
/** How much a circle lying on the table is flattened on screen. */
export const SQUASH = 0.64;

export interface Stage {
  /** Where the card lands on the table. */
  cx: number;
  cy: number;
  /** Card width: every size is a multiple of it. */
  w: number;
  seed: number;
}

export function stage(card: Rect, salt: number): Stage {
  return {
    cx: card.x + card.width / 2,
    cy: card.y + card.height * 0.55,
    w: card.width,
    seed: (Math.imul(Math.round(card.x), 73856093) ^ Math.imul(Math.round(card.y), 19349663) ^ salt) >>> 0,
  };
}

/** How far `t` is through the span `a` to `b`, 0 to 1. */
export const span = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
/** Grows past 1 and settles back. */
export const overshoot = (k: number): number => {
  const c = clamp(k) - 1;
  return 1 + 2.7 * c * c * c + 1.7 * c * c;
};

/** Draws with the origin at the card's spot and circles lying flat on the table. */
export function onGround(ctx: CanvasRenderingContext2D, s: Stage, draw: () => void): void {
  ctx.save();
  ctx.translate(s.cx, s.cy);
  ctx.scale(1, SQUASH);
  draw();
  ctx.restore();
}

/** A table position (`gx`, `gy` from the card, `z` above the table) on screen. */
export const project = (s: Stage, gx: number, gy: number, z = 0): Point => ({
  x: s.cx + gx,
  y: s.cy + gy * SQUASH - z,
});

/** The path of the first `frac` of a polyline; the caller strokes it. */
export function partialPath(ctx: CanvasRenderingContext2D, pts: readonly Point[], frac: number): void {
  const n = (pts.length - 1) * clamp(frac);
  ctx.beginPath();
  const first = pts[0]!;
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i <= Math.ceil(n); i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const k = Math.min(1, n - (i - 1));
    ctx.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
  }
}

export function polygon(ctx: CanvasRenderingContext2D, pts: readonly Point[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, TAU);
  ctx.fill();
}
