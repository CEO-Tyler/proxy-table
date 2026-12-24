// Brushes shared by the store's borders and auras. All shapes are functions of time alone.
import { rng } from '../fx.js';
import type { FrameCosmetic, FrameEffect, Rarity, Rect } from '../types.js';
import { TAU, addSparkle, edge, fillBand, frac, strokeBox } from './common.js';

export { TAU, addSparkle, edge, fillBand, frac, strokeBox };

export interface Pen {
  c: CanvasRenderingContext2D;
  r: Rect;
  /** A hundredth of the card width. */
  u: number;
  /** Seconds. */
  s: number;
  rand: readonly number[];
}

export type Paint = (pen: Pen, under: CanvasRenderingContext2D) => void;

/** A border from one painting function: `c` is the layer over the card, `under` the one below. */
export function border(id: string, name: string, rarity: Rarity, blurb: string, paint: Paint): FrameCosmetic {
  return {
    kind: 'frame',
    id: `frame-${id}`,
    name,
    rarity,
    blurb,
    create(r: Rect): FrameEffect {
      const random = rng(id.length * 97 + id.charCodeAt(0));
      const rand = Array.from({ length: 160 }, () => random());
      const u = r.width / 100;
      return {
        draw(under, over, t) {
          under.save();
          over.save();
          over.lineJoin = under.lineJoin = 'round';
          over.lineCap = under.lineCap = 'round';
          paint({ c: over, r, u, s: t / 1000, rand }, under);
          over.restore();
          under.restore();
        },
      };
    },
  };
}

/** Strokes the box `out` hundredths outside the card. */
export function rail({ c, r, u }: Pen, out: number, width: number, style: string | CanvasGradient, dash?: number[]): void {
  c.strokeStyle = style;
  c.lineWidth = Math.max(0.6, width * u);
  c.setLineDash(dash ? dash.map((d) => d * u) : []);
  strokeBox(c, r, out * u, 6 * u);
  c.setLineDash([]);
}

/** A diagonal gradient across the card. */
export function sweep({ c, r }: Pen, colors: readonly string[], shift = 0): CanvasGradient {
  const g = c.createLinearGradient(r.x + shift, r.y, r.x + r.width + shift, r.y + r.height);
  colors.forEach((color, i) => g.addColorStop(i / Math.max(1, colors.length - 1), color));
  return g;
}

/** Visits `n` evenly spaced places round the edge, origin there and +y pointing outward. */
export function around({ c, r, u }: Pen, n: number, out: number, draw: (i: number, s: number) => void, drift = 0): void {
  for (let i = 0; i < n; i++) {
    const s = frac((i + 0.5) / n + drift);
    const p = edge(r, s, -out * u);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(Math.atan2(p.ny, p.nx) - Math.PI / 2);
    draw(i, s);
    c.restore();
  }
}

export function poly(c: CanvasRenderingContext2D, u: number, points: readonly number[], fill?: string | CanvasGradient, stroke?: string, width = 0.8): void {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    if (i === 0) c.moveTo(points[0]! * u, points[1]! * u);
    else c.lineTo(points[i]! * u, points[i + 1]! * u);
  }
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = Math.max(0.5, width * u);
    c.stroke();
  }
}

export function dot(c: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0, radius), 0, TAU);
  c.fill();
}

export function sparkle(c: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  addSparkle(c, x, y, size);
  c.fill();
}

export function text(c: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, fill: string): void {
  c.fillStyle = fill;
  c.font = `bold ${Math.max(4, size).toFixed(1)}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(value, x, y);
}
