// A short form for the store's attack lines: how the line looks while aiming, what flies, what hits.
import { rng } from '../fx.js';
import type { AimCosmetic, Point, Rarity } from '../types.js';
import { TAU } from '../frames/common.js';

export { TAU };

export interface Shot {
  c: CanvasRenderingContext2D;
  a: Point;
  b: Point;
  len: number;
  angle: number;
  /** Seconds since aiming began. */
  s: number;
  rand: readonly number[];
  /** The point a fraction `q` of the way, bowed sideways by `bow` pixels at the middle. */
  at(q: number, bow?: number): Point;
}

export interface Line {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  /** While the player aims. */
  aim(shot: Shot): void;
  /** `k` 0 to 1: the attack on its way. */
  fly(shot: Shot, k: number): void;
  /** `k` 0 to 1: it has landed on `b`. */
  hit(shot: Shot, k: number): void;
  /** How long the flight and the landing last, in milliseconds. */
  flyMs?: number;
  hitMs?: number;
}

const FLY = 420;
const HIT = 700;

export function line({ id, name, rarity, blurb, aim, fly, hit, flyMs = FLY, hitMs = HIT }: Line): AimCosmetic {
  return {
    kind: 'aim',
    id: `aim-${id}`,
    name,
    rarity,
    blurb,
    create(from, to) {
      const random = rng(id.length * 71 + id.charCodeAt(0));
      const rand = Array.from({ length: 120 }, () => random());
      let released = false;
      let since: number | null = null;
      return {
        release() {
          released = true;
        },
        draw(c, t) {
          if (released && since === null) since = t;
          const gone = since === null ? 0 : t - since;
          if (gone >= flyMs + hitMs) return false;
          const a = from();
          const b = to();
          const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
          const nx = -(b.y - a.y) / len;
          const ny = (b.x - a.x) / len;
          const shot: Shot = {
            c,
            a,
            b,
            len,
            angle: Math.atan2(b.y - a.y, b.x - a.x),
            s: t / 1000,
            rand,
            at(q, bow = 0) {
              const d = Math.sin(q * Math.PI) * bow;
              return { x: a.x + (b.x - a.x) * q + nx * d, y: a.y + (b.y - a.y) * q + ny * d };
            },
          };
          c.save();
          c.lineCap = 'round';
          c.lineJoin = 'round';
          if (since === null) aim(shot);
          else if (gone < flyMs) fly(shot, gone / flyMs);
          else {
            const k = (gone - flyMs) / hitMs;
            c.globalAlpha = Math.min(1, (1 - k) * 2);
            hit(shot, k);
          }
          c.restore();
          return true;
        },
      };
    },
  };
}

/** A curve along the shot from `q0` to `q1`, with `wob` pushing each point sideways. */
export function path(shot: Shot, q0: number, q1: number, bow: number, wob?: (q: number) => number): void {
  const { c } = shot;
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const q = q0 + ((q1 - q0) * i) / 40;
    const p = shot.at(q, bow);
    const d = wob ? wob(q) : 0;
    const x = p.x - Math.sin(shot.angle) * d;
    const y = p.y + Math.cos(shot.angle) * d;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
}

export function stroke(c: CanvasRenderingContext2D, color: string, width: number, dash: number[] = [], offset = 0): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.lineDashOffset = offset;
  c.stroke();
  c.setLineDash([]);
}
