// Forked lightning: a jagged live arc while aiming; on release a surge, then a bolt out of the sky.
import { clamp, easeOut, glow, rng } from '../fx.js';
import type { Point } from '../types.js';
import { TAU, aimCosmetic, lineBetween, neon, ring, table, trace, type Line } from './common.js';

const BLUE = '90,150,255';
const VIOLET = '170,110,255';

/** A jagged path by midpoint displacement. */
function bolt(r: () => number, a: Point, b: Point, rough: number, depth: number): Point[] {
  let pts = [a, b];
  let spread = lineBetween(a, b).len * rough;
  for (let d = 0; d < depth; d++) {
    const next: Point[] = [a];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1]!;
      const q = pts[i]!;
      const s = lineBetween(p, q);
      const off = (r() - 0.5) * spread;
      next.push({ x: (p.x + q.x) / 2 + s.nx * off, y: (p.y + q.y) / 2 + s.ny * off }, q);
    }
    pts = next;
    spread *= 0.55;
  }
  return pts;
}

/** A main bolt with short forks leaving it, all in one path. */
function forked(ctx: CanvasRenderingContext2D, r: () => number, a: Point, b: Point, forks: number): void {
  const main = bolt(r, a, b, 0.22, 5);
  const l = lineBetween(a, b);
  ctx.beginPath();
  trace(ctx, main);
  for (let i = 0; i < forks; i++) {
    const at = main[2 + Math.floor(r() * (main.length - 4))]!;
    const angle = l.angle + (r() < 0.5 ? -1 : 1) * (0.4 + r() * 0.8);
    const reach = Math.min(70, 14 + l.len * 0.18) * (0.4 + r());
    trace(ctx, bolt(r, at, { x: at.x + Math.cos(angle) * reach, y: at.y + Math.sin(angle) * reach }, 0.35, 3));
  }
}

function reticle(ctx: CanvasRenderingContext2D, p: Point, time: number): void {
  glow(ctx, p.x, p.y, 46, BLUE, 0.45);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = time / 280 + (i * TAU) / 3;
    ring(ctx, p.x, p.y, 27, a, a + 1.35);
  }
  neon(ctx, 2.6, BLUE, 0.95);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = -time / 600 + (i * TAU) / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(p.x + c * 36, p.y + s * 36);
    ctx.lineTo(p.x + c * 22 - s * 5, p.y + s * 22 + c * 5);
    ctx.lineTo(p.x + c * 11, p.y + s * 11);
  }
  neon(ctx, 1.6, VIOLET, 0.9);
  glow(ctx, p.x, p.y, 8, '255,255,255', 0.9);
}

const SPARKS = table(11, 46);

export const storm = aimCosmetic(
  { id: 'aim-tempest-fork', name: 'Tempest Fork', rarity: 'epic', blurb: 'Forked lightning seeks your foe, then the sky answers.' },
  1250,
  () => ({
    aim(ctx, l, time) {
      const r = rng(100 + Math.floor(time / 65));
      glow(ctx, l.a.x, l.a.y, 34, VIOLET, 0.6);
      forked(ctx, r, l.a, l.b, 5);
      neon(ctx, 2.4, BLUE, 0.95);
      ctx.beginPath();
      trace(ctx, bolt(r, l.a, l.b, 0.34, 5));
      neon(ctx, 1, VIOLET, 0.6);
      reticle(ctx, l.b, time);
    },
    strike(ctx, l, time, s) {
      const { x, y } = l.b;
      const r = rng(900 + Math.floor(s / 55));
      const fade = 1 - clamp((s - 420) / 650);
      if (s < 200) {
        forked(ctx, r, l.a, l.b, 7);
        neon(ctx, 5.5 * (1 - s / 240), BLUE, 1);
      }
      if (s < 80) return;
      const hit = s - 80;
      // Two restrikes: the sky bolt flickers out and back.
      if (hit < 130 || (hit > 190 && hit < 300) || (hit > 370 && hit < 420)) {
        const top = { x: x + (r() - 0.5) * 120, y: y - 420 };
        forked(ctx, r, top, l.b, 8);
        neon(ctx, 7 - hit / 90, VIOLET, 1);
        glow(ctx, x, y, 150, '190,210,255', 0.75 * (1 - hit / 500));
      }
      glow(ctx, x, y, 80, BLUE, 0.8 * fade);
      // Lichtenberg scars crawling over the ground.
      const grow = easeOut(hit / 260);
      const scar = rng(77);
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i * TAU) / 9 + scar() * 0.6;
        const reach = (50 + scar() * 55) * grow;
        trace(ctx, bolt(scar, l.b, { x: x + Math.cos(a) * reach, y: y + Math.sin(a) * reach * 0.65 }, 0.4, 4));
      }
      neon(ctx, 1.7, BLUE, fade * (0.65 + r() * 0.35));
      for (const [delay, color] of [[0, BLUE], [130, VIOLET]] as const) {
        const k = (hit - delay) / 480;
        if (k <= 0 || k >= 1) continue;
        ctx.beginPath();
        ring(ctx, x, y, 15 + easeOut(k) * 110);
        neon(ctx, 4 * (1 - k), color, 1 - k);
      }
      const sec = hit / 1000;
      ctx.beginPath();
      for (const [a, v, life, up] of SPARKS) {
        const age = hit / (350 + life * 650);
        if (age >= 1) continue;
        const speed = 90 + v * 330;
        const vx = Math.cos(a * TAU) * speed;
        const vy = Math.sin(a * TAU) * speed * 0.6 - up * 210;
        const px = x + vx * sec;
        const py = y + vy * sec + 420 * sec * sec;
        ctx.moveTo(px, py);
        ctx.lineTo(px - vx * 0.035 * (1 - age), py - (vy + 840 * sec) * 0.035 * (1 - age));
      }
      neon(ctx, 1.3, BLUE, fade);
      if (s < 420) reticle(ctx, l.b, time);
    },
  }),
);
