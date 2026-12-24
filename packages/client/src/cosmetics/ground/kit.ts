// A short form for the store's entrance animations: one painting function of time.
import { rng } from '../fx.js';
import type { GroundCosmetic, Rarity, Rect } from '../types.js';
import { TAU } from '../frames/common.js';

export { TAU };

export interface Splash {
  /** Below the card. */
  u: CanvasRenderingContext2D;
  /** Above it. */
  o: CanvasRenderingContext2D;
  r: Rect;
  cx: number;
  cy: number;
  /** A hundredth of the card width. */
  p: number;
  /** Seconds since the card landed. */
  s: number;
  /** 0 to 1 over the whole animation. */
  k: number;
  rand: readonly number[];
}

export function splash(id: string, name: string, rarity: Rarity, blurb: string, ms: number, paint: (fx: Splash) => void): GroundCosmetic {
  return {
    kind: 'ground',
    id: `ground-${id}`,
    name,
    rarity,
    blurb,
    create(r: Rect) {
      const random = rng(id.length * 131 + id.charCodeAt(1));
      const rand = Array.from({ length: 200 }, () => random());
      return {
        draw(u, o, t) {
          if (t >= ms) return false;
          const k = Math.max(0, t / ms);
          for (const c of [u, o]) {
            c.save();
            // Everything dies away over the last quarter.
            c.globalAlpha = Math.min(1, (1 - k) * 4);
            c.lineCap = 'round';
            c.lineJoin = 'round';
          }
          paint({ u, o, r, cx: r.x + r.width / 2, cy: r.y + r.height / 2, p: r.width / 100, s: t / 1000, k, rand });
          u.restore();
          o.restore();
          return true;
        },
      };
    },
  };
}

/** 0 to 1 as `v` goes from `a` to `b`. */
export const part = (v: number, a: number, b: number): number => Math.min(1, Math.max(0, (v - a) / (b - a)));
export const out = (v: number): number => 1 - (1 - v) ** 3;
/** Overshoots and settles: a pop. */
export const pop = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : 1 + 2.7 * (v - 1) ** 3 + 1.7 * (v - 1) ** 2);
