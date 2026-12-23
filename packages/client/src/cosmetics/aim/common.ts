// The shared life of an aiming line: hold while aiming, strike once released, end. Each effect only
// draws; this keeps the clock, the line's geometry and the canvas state.
import { rng } from '../fx.js';
import type { AimCosmetic, CosmeticInfo, Point } from '../types.js';

export const TAU = Math.PI * 2;

export interface Line {
  a: Point;
  b: Point;
  len: number;
  /** Unit vector from `a` to `b` (straight up while the two ends coincide). */
  ux: number;
  uy: number;
  /** Unit normal of the line. */
  nx: number;
  ny: number;
  angle: number;
}

export function lineBetween(a: Point, b: Point): Line {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = len > 0.001 ? dx / len : 0;
  const uy = len > 0.001 ? dy / len : -1;
  return { a, b, len, ux, uy, nx: -uy, ny: ux, angle: Math.atan2(uy, ux) };
}

/** The point `u` of the way along the line, pushed `off` pixels sideways. */
export const along = (l: Line, u: number, off = 0): Point => ({
  x: l.a.x + l.ux * l.len * u + l.nx * off,
  y: l.a.y + l.uy * l.len * u + l.ny * off,
});

export function trace(ctx: CanvasRenderingContext2D, points: readonly Point[]): void {
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
}

/** Strokes the current path: a wide faint halo, a body, a hot core. Cheaper than shadowBlur. */
export function neon(ctx: CanvasRenderingContext2D, width: number, color: string, alpha: number, core = '255,255,255'): void {
  if (alpha <= 0 || width <= 0) return;
  ctx.strokeStyle = `rgba(${color},${Math.min(1, alpha * 0.2)})`;
  ctx.lineWidth = width * 4.5;
  ctx.stroke();
  ctx.strokeStyle = `rgba(${color},${Math.min(1, alpha * 0.75)})`;
  ctx.lineWidth = width * 1.8;
  ctx.stroke();
  ctx.strokeStyle = `rgba(${core},${Math.min(1, alpha)})`;
  ctx.lineWidth = width * 0.6;
  ctx.stroke();
}

export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, from = 0, to = TAU): void {
  ctx.moveTo(x + Math.cos(from) * Math.max(0, r), y + Math.sin(from) * Math.max(0, r));
  ctx.arc(x, y, Math.max(0, r), from, to);
}

/** `n` rows of four random numbers, fixed for the life of an effect. */
export function table(seed: number, n: number): ReadonlyArray<readonly [number, number, number, number]> {
  const r = rng(seed);
  return Array.from({ length: n }, () => [r(), r(), r(), r()] as const);
}

export interface Painter {
  /** `time` is milliseconds since the effect began. */
  aim(ctx: CanvasRenderingContext2D, line: Line, time: number): void;
  /** `s` is milliseconds since the release. */
  strike(ctx: CanvasRenderingContext2D, line: Line, time: number, s: number): void;
}

export function aimCosmetic(info: CosmeticInfo, strikeMs: number, painter: () => Painter): AimCosmetic {
  return {
    ...info,
    kind: 'aim',
    create(from, to) {
      const paint = painter();
      let start: number | null = null;
      let released = false;
      let struckAt: number | null = null;
      return {
        release() {
          released = true;
        },
        draw(ctx, t) {
          start ??= t;
          if (released) struckAt ??= t;
          if (struckAt !== null && t - struckAt >= strikeMs) return false;
          const line = lineBetween(from(), to());
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (struckAt === null) paint.aim(ctx, line, t - start);
          else paint.strike(ctx, line, t - start, t - struckAt);
          ctx.restore();
          return true;
        },
      };
    },
  };
}
