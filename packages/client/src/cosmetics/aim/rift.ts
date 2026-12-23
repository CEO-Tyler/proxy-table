// Void cleaver: a gravity beam of rings falling towards the target. On release a singularity rides
// the beam, drags everything in, and three blades cut it open.
import { clamp, easeInOut, easeOut, glow } from '../fx.js';
import type { Point } from '../types.js';
import { TAU, aimCosmetic, along, neon, ring, table, trace, type Line } from './common.js';

const PURPLE = '140,60,255';
const MAGENTA = '255,50,170';
const CYAN = '110,230,255';
const TRAVEL = 230;
const CUT = 590;

/** The beam: a tapered shaft, rings like a tunnel falling inward, and two braided filaments. */
function beam(ctx: CanvasRenderingContext2D, l: Line, time: number, strength: number): void {
  const wide = 17 * strength;
  ctx.beginPath();
  trace(ctx, [along(l, 0, wide), along(l, 1, 2), along(l, 1, -2), along(l, 0, -wide)]);
  ctx.closePath();
  const g = ctx.createLinearGradient(l.a.x, l.a.y, l.b.x, l.b.y);
  g.addColorStop(0, `rgba(${PURPLE},0.08)`);
  g.addColorStop(1, `rgba(${PURPLE},0.55)`);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  trace(ctx, [l.a, l.b]);
  neon(ctx, 2.6 * strength, PURPLE, 0.95);
  for (const [phase, color] of [[0, CYAN], [Math.PI, MAGENTA]] as const) {
    ctx.beginPath();
    trace(ctx, Array.from({ length: 41 }, (_, i) => {
      const u = i / 40;
      return along(l, u, Math.sin((u * l.len) / 22 - time / 90 + phase) * wide * (1 - u * 0.8));
    }));
    neon(ctx, 0.9, color, 0.7);
  }
  const count = Math.max(1, Math.min(9, Math.floor(l.len / 55)));
  const flow = (time / 480) % 1;
  for (let i = 0; i < count; i++) {
    const u = (i + flow) / count;
    const p = along(l, u);
    const r = (27 - 16 * u) * strength;
    ctx.beginPath();
    ctx.moveTo(p.x + l.nx * r, p.y + l.ny * r);
    ctx.ellipse(p.x, p.y, r, r * 0.34, l.angle + Math.PI / 2, 0, TAU);
    neon(ctx, 1.3, i % 2 === 0 ? CYAN : MAGENTA, Math.sin(Math.PI * clamp(u * 0.9 + 0.05)));
  }
}

/** A black hole: a dark core, a tilted accretion disc and a bright rim. */
function hole(ctx: CanvasRenderingContext2D, p: Point, r: number, time: number, alpha: number): void {
  if (r <= 0.5 || alpha <= 0) return;
  glow(ctx, p.x, p.y, r * 3.2, PURPLE, 0.75 * alpha);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(4,0,12,${alpha})`;
  ctx.beginPath();
  ring(ctx, p.x, p.y, r);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ring(ctx, p.x, p.y, r * 1.08);
  neon(ctx, 1.8, MAGENTA, alpha);
  for (let i = 0; i < 3; i++) {
    const a = time / (110 + i * 40) + i * 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * (1.6 + i * 0.35), r * (0.45 + i * 0.1), -0.35, a, a + 3.6);
    neon(ctx, 1.2, i === 1 ? CYAN : MAGENTA, alpha * (0.85 - i * 0.2));
  }
}

/** Four chevrons closing on a warped, collapsing pair of rings. */
function reticle(ctx: CanvasRenderingContext2D, p: Point, time: number): void {
  for (let i = 0; i < 2; i++) {
    const k = (time / 800 + i / 2) % 1;
    ctx.beginPath();
    ring(ctx, p.x, p.y, 52 * (1 - k) + 8);
    neon(ctx, 1.2, PURPLE, Math.sin(k * Math.PI) * 0.9);
  }
  const d = 24 + Math.sin(time / 140) * 4;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * TAU) / 4 + Math.sin(time / 900) * 0.5;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const out = d + 13;
    trace(ctx, [
      { x: p.x + c * out - s * 10, y: p.y + s * out + c * 10 },
      { x: p.x + c * d, y: p.y + s * d },
      { x: p.x + c * out + s * 10, y: p.y + s * out - c * 10 },
    ]);
  }
  neon(ctx, 2.4, CYAN, 1);
  hole(ctx, p, 9, time, 1);
}

/** A crescent cut through `p`: it sweeps across, then thins away. `age` is ms since it began. */
function slash(ctx: CanvasRenderingContext2D, p: Point, angle: number, age: number, color: string, size: number): void {
  if (age < 0 || age > 420) return;
  const head = easeOut(age / 90);
  const thin = 1 - clamp((age - 90) / 330);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const from = { x: p.x - c * size, y: p.y - s * size };
  const tip = { x: from.x + c * size * 2 * head, y: from.y + s * size * 2 * head };
  const mid = { x: (from.x + tip.x) / 2, y: (from.y + tip.y) / 2 };
  const belly = 34 * thin * head;
  const spine = 8 * head;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(mid.x - s * (belly + spine), mid.y + c * (belly + spine), tip.x, tip.y);
  ctx.quadraticCurveTo(mid.x - s * (spine - belly * 0.25), mid.y + c * (spine - belly * 0.25), from.x, from.y);
  ctx.fillStyle = `rgba(${color},${0.85 * thin})`;
  ctx.fill();
  neon(ctx, 2 * thin, color, thin);
}

const DEBRIS = table(51, 40);

export const rift = aimCosmetic(
  { id: 'aim-void-cleaver', name: 'Void Cleaver', rarity: 'epic', blurb: 'Bend gravity around them, then cut the world open.' },
  1350,
  () => ({
    aim(ctx, l, time) {
      hole(ctx, l.a, 11, time, 1);
      beam(ctx, l, time, 1);
      reticle(ctx, l.b, time);
    },
    strike(ctx, l, time, s) {
      const { x, y } = l.b;
      if (s < 420) beam(ctx, l, time, (1 + Math.sin(clamp(s / TRAVEL) * Math.PI) * 0.8) * (1 - clamp((s - TRAVEL) / 190)));
      if (s < TRAVEL) {
        hole(ctx, along(l, (s / TRAVEL) ** 2), 11 + 9 * (s / TRAVEL), time, 1);
        reticle(ctx, l.b, time);
        return;
      }
      if (s < CUT) {
        const k = (s - TRAVEL) / (CUT - TRAVEL);
        hole(ctx, l.b, 20 + 24 * Math.sin(k * Math.PI * 0.72), time, 1);
        // Matter spiralling in.
        ctx.beginPath();
        for (const [a, d, lag] of DEBRIS) {
          const fall = clamp(k * 1.5 - lag * 0.5);
          if (fall <= 0 || fall >= 1) continue;
          const spot = (f: number): Point => {
            const radius = (60 + d * 100) * (1 - easeInOut(f)) + 14;
            const angle = a * TAU + f * 4.5;
            return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
          };
          trace(ctx, [spot(Math.max(0, fall - 0.12)), spot(Math.max(0, fall - 0.06)), spot(fall)]);
        }
        neon(ctx, 1.3, CYAN, 0.9);
        return;
      }
      const hit = s - CUT;
      const fade = 1 - clamp(hit / 700);
      glow(ctx, x, y, 165, '235,215,255', 1 - clamp(hit / 200));
      glow(ctx, x, y, 85, MAGENTA, 0.6 * fade);
      hole(ctx, l.b, 36 * (1 - clamp(hit / 260)), time, 1);
      slash(ctx, l.b, -0.7, hit, CYAN, 105);
      slash(ctx, l.b, 2.45, hit - 95, MAGENTA, 115);
      slash(ctx, l.b, 0.08, hit - 200, '200,160,255', 140);
      // The last cut stays open as a tear, then zips shut.
      const tear = clamp((hit - 260) / 480);
      if (hit > 260 && tear < 1) {
        const half = 90 * (1 - easeInOut(tear));
        ctx.beginPath();
        trace(ctx, Array.from({ length: 13 }, (_, i) => {
          const u = i / 6 - 1;
          const jag = (i % 2 === 0 ? 1 : -1) * 5 * (1 - u * u);
          return { x: x + u * half, y: y + u * half * 0.08 + jag };
        }));
        neon(ctx, 3.2 * (1 - tear), MAGENTA, 1);
      }
      const wave = (hit - 200) / 480;
      if (wave > 0 && wave < 1) {
        ctx.beginPath();
        ring(ctx, x, y, 20 + easeOut(wave) * 125);
        neon(ctx, 5 * (1 - wave), PURPLE, 1 - wave);
      }
      // Shards of broken space.
      ctx.beginPath();
      for (const [a, v, turn, size] of DEBRIS) {
        const d = 15 + easeOut(hit / 620) * (40 + v * 120);
        const px = x + Math.cos(a * TAU) * d;
        const py = y + Math.sin(a * TAU) * d;
        const r = (4 + size * 8) * fade;
        const spin = turn * TAU + (hit / 160) * (turn - 0.5) * 3;
        ctx.moveTo(px + Math.cos(spin) * r, py + Math.sin(spin) * r);
        ctx.lineTo(px + Math.cos(spin + 2.3) * r * 0.5, py + Math.sin(spin + 2.3) * r * 0.5);
        ctx.lineTo(px + Math.cos(spin + 4.4) * r * 0.8, py + Math.sin(spin + 4.4) * r * 0.8);
        ctx.closePath();
      }
      ctx.fillStyle = `rgba(${CYAN},${0.8 * fade})`;
      ctx.fill();
    },
  }),
);
