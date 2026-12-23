// Soul shackles: a sagging spectral chain with a hook. On release it snaps taut, binds the target in
// crossed loops, crushes and shatters.
import { clamp, easeInOut, easeOut, glow, lerp } from '../fx.js';
import type { Point } from '../types.js';
import { TAU, aimCosmetic, lineBetween, neon, ring, table, trace, type Line } from './common.js';

const GHOST = '60,230,170';
const DEEP = '30,150,140';
const PALE = '210,255,235';
const SNAP = 170;
const WRAP = 520;
const BREAK = 860;

interface Link {
  x: number;
  y: number;
  angle: number;
}

/** Evenly spaced links along a curve given by `at`. */
function links(at: (u: number) => Point, length: number, most = 56): Link[] {
  const n = Math.max(2, Math.min(most, Math.round(length / 12)));
  return Array.from({ length: n }, (_, i) => {
    const p = at((i + 0.5) / n);
    const s = lineBetween(at(i / n), at((i + 1) / n));
    return { x: p.x, y: p.y, angle: s.angle };
  });
}

/** Alternate links are seen face on (an oval) and edge on (a bar). */
function drawLinks(ctx: CanvasRenderingContext2D, list: readonly Link[], alpha: number, scale = 1): void {
  ctx.beginPath();
  list.forEach((k, i) => {
    const c = Math.cos(k.angle) * 8 * scale;
    const s = Math.sin(k.angle) * 8 * scale;
    if (i % 2 === 0) {
      ctx.moveTo(k.x + c, k.y + s);
      ctx.ellipse(k.x, k.y, 8 * scale, 5 * scale, k.angle, 0, TAU);
    } else {
      ctx.moveTo(k.x - c, k.y - s);
      ctx.lineTo(k.x + c, k.y + s);
    }
  });
  neon(ctx, 2.2 * scale, GHOST, alpha, PALE);
}

/** The hanging chain; `slack` 1 is loose, 0 is taut. */
function hang(l: Line, slack: number, time: number): (u: number) => Point {
  const sag = Math.min(95, 14 + l.len * 0.2) * slack;
  return (u) => {
    const bow = 4 * u * (1 - u);
    const sway = Math.sin(time / 260 + u * 5) * 7 * bow * slack;
    return { x: lerp(l.a.x, l.b.x, u) + sway, y: lerp(l.a.y, l.b.y, u) + sag * bow };
  };
}

function hook(ctx: CanvasRenderingContext2D, p: Point, angle: number, alpha: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(-4, 0);
  for (const side of [-1, 1]) {
    ctx.moveTo(-4, 0);
    ctx.quadraticCurveTo(-4, side * 16, -22, side * 15);
    ctx.lineTo(-13, side * 9);
  }
  neon(ctx, 2.6, GHOST, alpha, PALE);
  ctx.restore();
}

/** A shackle waiting to close: two toothed jaws breathing around a keyhole. */
function reticle(ctx: CanvasRenderingContext2D, p: Point, time: number, shut = 0): void {
  glow(ctx, p.x, p.y, 48, DEEP, 0.55);
  const open = (7 + Math.sin(time / 230) * 4) * (1 - shut);
  const turn = Math.sin(time / 800) * 0.35;
  ctx.beginPath();
  for (const side of [0, Math.PI]) {
    const mid = turn + side - Math.PI / 2;
    const cx = p.x + Math.cos(mid) * open;
    const cy = p.y + Math.sin(mid) * open;
    ring(ctx, cx, cy, 29, mid - 1.42, mid + 1.42);
    for (let i = -2; i <= 2; i++) {
      const a = mid + i * 0.55;
      ctx.moveTo(cx + Math.cos(a - 0.14) * 29, cy + Math.sin(a - 0.14) * 29);
      ctx.lineTo(cx + Math.cos(a) * 17, cy + Math.sin(a) * 17);
      ctx.lineTo(cx + Math.cos(a + 0.14) * 29, cy + Math.sin(a + 0.14) * 29);
    }
  }
  neon(ctx, 2.2, GHOST, 0.95, PALE);
  ctx.beginPath();
  ring(ctx, p.x, p.y - 3, 5);
  ctx.moveTo(p.x, p.y + 2);
  ctx.lineTo(p.x, p.y + 10);
  neon(ctx, 1.8, PALE, 1);
}

const WISPS = table(31, 24);
const SHARDS = table(32, 40);

export const chains = aimCosmetic(
  { id: 'aim-soul-shackles', name: 'Soul Shackles', rarity: 'rare', blurb: 'Ghost chains that snap taut and will not let go.' },
  1420,
  () => ({
    aim(ctx, l, time) {
      const at = hang(l, 1, time);
      glow(ctx, l.a.x, l.a.y, 30, GHOST, 0.55);
      for (let i = 0; i < 14; i++) {
        const [u, side, speed] = WISPS[i]!;
        const age = (time / (900 + speed * 700) + side) % 1;
        const p = at(u);
        glow(ctx, p.x + Math.sin(age * 6 + side * 9) * 9, p.y - age * 42, 8 * (1 - age) + 2, DEEP, 0.8 * (1 - age));
      }
      drawLinks(ctx, links(at, l.len * 1.08), 0.9);
      // A pulse of soul light travelling to the target.
      const pulse = at((time / 700) % 1);
      glow(ctx, pulse.x, pulse.y, 20, PALE, 0.8);
      const end = l.len > 1 ? lineBetween(at(0.94), l.b).angle : l.angle;
      hook(ctx, { x: l.b.x - Math.cos(end) * 27, y: l.b.y - Math.sin(end) * 27 }, end, 1);
      reticle(ctx, l.b, time);
    },
    strike(ctx, l, time, s) {
      const { x, y } = l.b;
      if (s < BREAK) {
        const taut = easeOut(s / SNAP);
        // The line shivers after the snap.
        const shake = s > SNAP ? Math.sin(s / 14) * 9 * Math.exp(-(s - SNAP) / 120) : 0;
        const straight = hang(l, 1 - taut, time);
        const at = (u: number): Point => {
          const p = straight(u);
          const bow = shake * Math.sin(u * Math.PI * 3);
          return { x: p.x + l.nx * bow, y: p.y + l.ny * bow };
        };
        drawLinks(ctx, links(at, l.len), 1);
        if (s < SNAP * 2) {
          ctx.beginPath();
          trace(ctx, [l.a, l.b]);
          neon(ctx, 3 * (1 - s / (SNAP * 2)), PALE, 1 - s / (SNAP * 2));
        }
        if (s < SNAP) reticle(ctx, l.b, time, taut);
      }
      if (s >= SNAP && s < BREAK) {
        const k = easeInOut((s - SNAP) / (WRAP - SNAP));
        const crush = easeInOut((s - WRAP) / (BREAK - WRAP));
        const rx = lerp(62, 34, crush);
        glow(ctx, x, y, 75 + crush * 30, GHOST, 0.3 + crush * 0.6);
        for (const [i, tilt] of [0.6, -0.6, Math.PI / 2].entries()) {
          const grow = clamp(k * 1.6 - i * 0.3);
          if (grow <= 0) continue;
          const spin = tilt + crush * (i === 1 ? -0.5 : 0.5);
          const c = Math.cos(spin);
          const sn = Math.sin(spin);
          const loop = (u: number): Point => {
            const a = u * TAU * grow + i * 2;
            const ex = Math.cos(a) * rx;
            const ey = Math.sin(a) * rx * 0.36;
            return { x: x + ex * c - ey * sn, y: y + ex * sn + ey * c };
          };
          drawLinks(ctx, links(loop, rx * 4.4 * grow, 26), 1);
        }
      }
      if (s >= BREAK) {
        const hit = s - BREAK;
        const sec = hit / 1000;
        const fade = 1 - clamp(hit / 540);
        glow(ctx, x, y, 160, PALE, 1 - clamp(hit / 200));
        glow(ctx, x, y, 90, GHOST, 0.7 * fade);
        const wave = hit / 460;
        if (wave < 1) {
          ctx.beginPath();
          ring(ctx, x, y, 25 + easeOut(wave) * 105);
          ring(ctx, x, y, 10 + easeOut(wave) * 70);
          neon(ctx, 4.5 * (1 - wave), GHOST, 1 - wave, PALE);
        }
        // Broken links tumbling away.
        const broken = SHARDS.slice(0, 22).map(([a, v, spin]) => {
          const out = 30 + easeOut(hit / 560) * (30 + v * 100);
          return { x: x + Math.cos(a * TAU) * out, y: y + Math.sin(a * TAU) * out * 0.8 + 180 * sec * sec, angle: a * TAU + sec * (spin - 0.5) * 24 };
        });
        drawLinks(ctx, broken, fade, 0.9);
        // Freed souls rising.
        for (let i = 0; i < 7; i++) {
          const [a, v] = SHARDS[30 + i]!;
          const rise = easeOut(hit / 560);
          const px = x + (a - 0.5) * 90 + Math.sin(sec * 11 + i) * 10;
          const py = y - rise * (55 + v * 85);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px - Math.sin(sec * 11 + i) * 14, py + 18, px, py + 34 * rise);
          neon(ctx, 2, DEEP, fade, PALE);
          glow(ctx, px, py, 13, PALE, fade);
        }
      }
    },
  }),
);
