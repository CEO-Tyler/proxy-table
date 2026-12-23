// Geometry shared by the frames. Every frame is a function of time alone: shapes are rolled once in
// `create`, and nothing accumulates between frames.
import type { Rect } from '../types.js';

export const TAU = Math.PI * 2;

/** The fractional part, also for negative numbers. */
export const frac = (v: number): number => v - Math.floor(v);

export interface EdgePoint {
  x: number;
  y: number;
  /** Outward normal. */
  nx: number;
  ny: number;
}

/** The point a fraction `s` of the way round the box, clockwise from the top left, `inset` inside it. */
export function edge(r: Rect, s: number, inset = 0): EdgePoint {
  const w = r.width - inset * 2;
  const h = r.height - inset * 2;
  const x = r.x + inset;
  const y = r.y + inset;
  let d = frac(s) * (w + h) * 2;
  if (d < w) return { x: x + d, y, nx: 0, ny: -1 };
  d -= w;
  if (d < h) return { x: x + w, y: y + d, nx: 1, ny: 0 };
  d -= h;
  if (d < w) return { x: x + w - d, y: y + h, nx: 0, ny: 1 };
  d -= w;
  return { x, y: y + h - d, nx: -1, ny: 0 };
}

/** Adds a rounded box, `out` outside the card (negative: inside), to the current path. */
export function addBox(ctx: CanvasRenderingContext2D, r: Rect, out: number, radius: number): void {
  const x = r.x - out;
  const y = r.y - out;
  const w = r.width + out * 2;
  const h = r.height + out * 2;
  const c = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.moveTo(x + c, y);
  ctx.arcTo(x + w, y, x + w, y + h, c);
  ctx.arcTo(x + w, y + h, x, y + h, c);
  ctx.arcTo(x, y + h, x, y, c);
  ctx.arcTo(x, y, x + w, y, c);
  ctx.closePath();
}

/** Fills the band between two boxes with the current fill style. */
export function fillBand(ctx: CanvasRenderingContext2D, r: Rect, outer: number, inner: number, radius: number): void {
  ctx.beginPath();
  addBox(ctx, r, outer, radius + Math.max(0, outer));
  addBox(ctx, r, -inner, Math.max(0, radius - inner));
  ctx.fill('evenodd');
}

export function strokeBox(ctx: CanvasRenderingContext2D, r: Rect, out: number, radius: number): void {
  ctx.beginPath();
  addBox(ctx, r, out, radius);
  ctx.stroke();
}

/** A soft halo just outside the card, built from a few wide faint strokes. */
export function halo(ctx: CanvasRenderingContext2D, r: Rect, color: string, spread: number, alpha: number): void {
  ctx.strokeStyle = `rgba(${color},${Math.max(0, Math.min(1, alpha))})`;
  for (let i = 1; i <= 5; i++) {
    ctx.lineWidth = (spread * 2 * i) / 5;
    strokeBox(ctx, r, 0, r.width * 0.06);
  }
}

/** Runs `paint` once per corner, with the origin on the corner and +x, +y pointing into the card. */
export function corners(ctx: CanvasRenderingContext2D, r: Rect, paint: (corner: number) => void): void {
  for (let i = 0; i < 4; i++) {
    const right = i === 1 || i === 2;
    const bottom = i >= 2;
    ctx.save();
    ctx.translate(right ? r.x + r.width : r.x, bottom ? r.y + r.height : r.y);
    ctx.scale(right ? -1 : 1, bottom ? -1 : 1);
    paint(i);
    ctx.restore();
  }
}

/** Adds a four-pointed sparkle to the current path. */
export function addSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  if (size <= 0) return;
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
}
