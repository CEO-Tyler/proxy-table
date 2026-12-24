// Brushes for the drawn objects: shading, outlines and light. Sprites are drawn in a box from
// -50 to 50 and placed with `sprite`.
import { glow } from '../fx.js';

export const TAU = Math.PI * 2;
export type C = CanvasRenderingContext2D;

/** Places a drawing: centre, half-width in pixels, turn, and mirroring when `flip` is -1. */
export function sprite(c: C, x: number, y: number, size: number, angle: number, draw: () => void, flip = 1): void {
  if (size <= 0.5) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(size / 50, (size / 50) * flip);
  draw();
  c.restore();
}

export type Stops = readonly (readonly [number, string])[];
export function linear(c: C, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}
export function radial(c: C, x: number, y: number, r: number, stops: Stops, fx = x, fy = y): CanvasGradient {
  const g = c.createRadialGradient(fx, fy, 0, x, y, r);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** A closed shape through `points` (x, y, x, y ...), filled and then edged. */
export function poly(c: C, points: readonly number[], fill: string | CanvasGradient, edge?: string, width = 2): void {
  c.beginPath();
  c.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
  c.closePath();
  paint(c, fill, edge, width);
}
/** A smooth closed shape: a start, then quadratic curves as (cx, cy, x, y). */
export function blob(c: C, start: readonly [number, number], curves: readonly number[], fill: string | CanvasGradient, edge?: string, width = 2): void {
  c.beginPath();
  c.moveTo(start[0], start[1]);
  for (let i = 0; i < curves.length; i += 4) c.quadraticCurveTo(curves[i]!, curves[i + 1]!, curves[i + 2]!, curves[i + 3]!);
  c.closePath();
  paint(c, fill, edge, width);
}
export function paint(c: C, fill: string | CanvasGradient, edge?: string, width = 2): void {
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}
export function disc(c: C, x: number, y: number, r: number, fill: string | CanvasGradient, edge?: string, width = 2): void {
  if (r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  paint(c, fill, edge, width);
}
export function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, edge?: string, width = 2, turn = 0): void {
  if (rx <= 0 || ry <= 0) return;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, TAU);
  paint(c, fill, edge, width);
}
/** Open strokes: each inner array is a polyline. */
export function lines(c: C, color: string, width: number, ...paths: readonly (readonly number[])[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  for (const p of paths) {
    c.beginPath();
    c.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
    c.stroke();
  }
}
export function curve(c: C, color: string, width: number, p: readonly number[]): void {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 4) c.quadraticCurveTo(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!);
  c.stroke();
}
export function starPath(c: C, x: number, y: number, r: number, points = 5, inner = 0.42, turn = 0): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2 + turn;
    const d = i % 2 ? r * inner : r;
    if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
}
export function star(c: C, x: number, y: number, r: number, fill: string | CanvasGradient, edge?: string, points = 5, inner = 0.42, turn = 0): void {
  if (r <= 0) return;
  starPath(c, x, y, r, points, inner, turn);
  paint(c, fill, edge, Math.max(1, r * 0.08));
}

// ---- light ---------------------------------------------------------------------------------
/** Draws with colours adding up, as light does. */
export function lit(c: C, draw: () => void): void {
  const before = c.globalCompositeOperation;
  c.globalCompositeOperation = 'lighter';
  draw();
  c.globalCompositeOperation = before ?? 'source-over';
}
export const shine = (c: C, x: number, y: number, r: number, rgb: string, alpha: number): void => lit(c, () => glow(c, x, y, r, rgb, alpha));

/** A four-point lens glint. */
export function glint(c: C, x: number, y: number, r: number, rgb = '255,255,255', alpha = 1): void {
  if (r <= 0 || alpha <= 0) return;
  lit(c, () => {
    c.fillStyle = `rgba(${rgb},${Math.min(1, alpha)})`;
    for (const [w, h] of [[r, r * 0.09], [r * 0.09, r]] as const) {
      c.beginPath();
      c.moveTo(x - w, y);
      c.lineTo(x, y - h);
      c.lineTo(x + w, y);
      c.lineTo(x, y + h);
      c.closePath();
      c.fill();
    }
  });
}

/** A tapering streak from (x0,y0) to its bright head at (x1,y1). */
export function streak(c: C, x0: number, y0: number, x1: number, y1: number, width: number, rgb: string, alpha = 1): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 1 || width <= 0 || alpha <= 0) return;
  const nx = (-(y1 - y0) / len) * width * 0.5;
  const ny = ((x1 - x0) / len) * width * 0.5;
  poly(c, [x0, y0, x1 + nx, y1 + ny, x1 - nx, y1 - ny], linear(c, x0, y0, x1, y1, [[0, `rgba(${rgb},0)`], [1, `rgba(${rgb},${Math.min(1, alpha)})`]]));
}

/** A jagged bolt, drawn as a wide glow with a white heart. */
export function bolt(c: C, x0: number, y0: number, x1: number, y1: number, rand: readonly number[], offset: number, spread: number, rgb: string, width = 4, alpha = 1): void {
  const pts: number[] = [x0, y0];
  const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  for (let i = 1; i < 9; i++) {
    const q = i / 9;
    const d = (rand[(offset + i * 7) % rand.length]! - 0.5) * spread;
    pts.push(x0 + (x1 - x0) * q + nx * d, y0 + (y1 - y0) * q + ny * d);
  }
  pts.push(x1, y1);
  lit(c, () => {
    lines(c, `rgba(${rgb},${alpha * 0.35})`, width * 3.2, pts);
    lines(c, `rgba(${rgb},${alpha})`, width, pts);
    lines(c, `rgba(255,255,255,${alpha})`, width * 0.35, pts);
  });
}
