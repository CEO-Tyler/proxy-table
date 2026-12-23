// Dragonfire: a serpent coils out of the card towards the target, a fireball in its jaws. On release
// it spits, and the target goes up in fire and smoke.
import { clamp, easeInOut, easeOut, glow, lerp } from '../fx.js';
import type { Point } from '../types.js';
import { TAU, aimCosmetic, along, lineBetween, neon, ring, table, trace, type Line } from './common.js';

const RED = '220,40,15';
const ORANGE = '255,125,20';
const GOLD = '255,205,70';
const FLIGHT = 340;
const SEGMENTS = 44;

/** A point on the writhing body; `u` 0 is the tail, 1 would be the target. */
function coil(l: Line, u: number, time: number): Point {
  const amp = Math.min(44, l.len * 0.15);
  return along(l, u, Math.sin(u * 9.5 - time / 150) * amp * Math.sin(Math.PI * clamp(u)));
}

/** The head stops short of the target so the reticle stays clear. */
const reachOf = (l: Line): number => (l.len > 1 ? clamp(1 - 80 / l.len) : 0);

function serpent(ctx: CanvasRenderingContext2D, l: Line, time: number, alpha: number, reach: number): { p: Point; angle: number } {
  const left: Point[] = [];
  const right: Point[] = [];
  const spine: Point[] = [];
  for (let i = 0; i <= SEGMENTS; i++) spine.push(coil(l, (i / SEGMENTS) * reach, time));
  const width = Math.min(12, 3 + l.len * 0.035);
  ctx.beginPath();
  for (let i = 0; i <= SEGMENTS; i++) {
    const p = spine[i]!;
    const s = lineBetween(spine[Math.max(0, i - 1)]!, spine[Math.min(SEGMENTS, i + 1)]!);
    const w = width * (0.08 + 0.92 * Math.sin((i / SEGMENTS) * Math.PI * 0.62));
    left.push({ x: p.x + s.nx * w, y: p.y + s.ny * w });
    right.push({ x: p.x - s.nx * w, y: p.y - s.ny * w });
    // Back spines, as part of the same path as they are filled with it.
    if (i % 4 === 2 && i < SEGMENTS - 3) {
      ctx.moveTo(p.x + s.nx * w - s.ux * 6, p.y + s.ny * w - s.uy * 6);
      ctx.lineTo(p.x + s.nx * w * 2.6 - s.ux * 13, p.y + s.ny * w * 2.6 - s.uy * 13);
      ctx.lineTo(p.x + s.nx * w + s.ux * 6, p.y + s.ny * w + s.uy * 6);
    }
  }
  ctx.fillStyle = `rgba(${ORANGE},${0.75 * alpha})`;
  ctx.fill();
  ctx.beginPath();
  trace(ctx, left);
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i]!.x, right[i]!.y);
  ctx.closePath();
  const body = ctx.createLinearGradient(l.a.x, l.a.y, l.b.x, l.b.y);
  body.addColorStop(0, `rgba(${RED},0)`);
  body.addColorStop(0.35, `rgba(${RED},${0.8 * alpha})`);
  body.addColorStop(1, `rgba(${ORANGE},${0.9 * alpha})`);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = `rgba(${GOLD},${0.55 * alpha})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Scales: little chevrons marching down the back.
  ctx.beginPath();
  for (let i = 4; i < SEGMENTS; i += 2) {
    const p = spine[i]!;
    const a = left[i]!;
    const b = right[i]!;
    const q = spine[i - 1]!;
    ctx.moveTo(lerp(p.x, a.x, 0.75), lerp(p.y, a.y, 0.75));
    ctx.lineTo(q.x, q.y);
    ctx.lineTo(lerp(p.x, b.x, 0.75), lerp(p.y, b.y, 0.75));
  }
  ctx.strokeStyle = `rgba(${GOLD},${0.6 * alpha})`;
  ctx.stroke();

  const neck = spine[SEGMENTS]!;
  const s = l.len > 1 ? lineBetween(spine[SEGMENTS - 2]!, neck) : l;
  return { p: neck, angle: s.angle };
}

/** Horns, a heavy skull and two toothed jaws, one mirrored from the other. */
function head(ctx: CanvasRenderingContext2D, at: Point, angle: number, gape: number, alpha: number): void {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(angle);
  ctx.scale(1.15, 1.15);
  const part = (points: readonly Point[], fill: string): void => {
    ctx.beginPath();
    trace(ctx, points);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = `rgba(${GOLD},${alpha})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  };
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    // Two swept-back horns and a frill.
    part([{ x: -6, y: 12 }, { x: -26, y: 21 }, { x: -50, y: 20 }, { x: -31, y: 30 }, { x: -2, y: 19 }], `rgba(${GOLD},${0.75 * alpha})`);
    part([{ x: -10, y: 8 }, { x: -34, y: 10 }, { x: -18, y: 16 }], `rgba(${ORANGE},${0.8 * alpha})`);
    ctx.rotate(gape);
    part(
      [{ x: -14, y: 1 }, { x: -16, y: 14 }, { x: -2, y: 21 }, { x: 9, y: 15 }, { x: 24, y: 11 }, { x: 36, y: 5 }, { x: 33, y: 1 }],
      `rgba(${RED},${0.95 * alpha})`,
    );
    ctx.beginPath();
    for (let x = 6; x < 32; x += 7) trace(ctx, [{ x, y: 2 }, { x: x + 2.5, y: -4 }, { x: x + 5, y: 2 }]);
    ctx.fillStyle = `rgba(255,245,215,${alpha})`;
    ctx.fill();
    glow(ctx, 5, 11, 9, GOLD, alpha);
    glow(ctx, 6, 11, 3.5, '255,255,235', alpha);
    ctx.restore();
  }
  ctx.restore();
}

function fireball(ctx: CanvasRenderingContext2D, p: Point, angle: number, size: number, time: number, tail: number): void {
  const back = angle + Math.PI;
  for (let i = 0; i < 3; i++) {
    const wag = Math.sin(time / 55 + i * 2.1) * 0.22;
    const len = tail * (1 - i * 0.22);
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(angle + Math.PI / 2) * size, p.y + Math.sin(angle + Math.PI / 2) * size);
    ctx.quadraticCurveTo(
      p.x + Math.cos(back + wag) * len * 0.6, p.y + Math.sin(back + wag) * len * 0.6,
      p.x + Math.cos(back - wag) * len, p.y + Math.sin(back - wag) * len,
    );
    ctx.quadraticCurveTo(
      p.x + Math.cos(back + wag) * len * 0.4, p.y + Math.sin(back + wag) * len * 0.4,
      p.x + Math.cos(angle - Math.PI / 2) * size, p.y + Math.sin(angle - Math.PI / 2) * size,
    );
    ctx.fillStyle = `rgba(${i === 0 ? RED : i === 1 ? ORANGE : GOLD},0.55)`;
    ctx.fill();
  }
  glow(ctx, p.x, p.y, size * 3.2, ORANGE, 0.85);
  glow(ctx, p.x, p.y, size * 1.6, GOLD, 1);
  glow(ctx, p.x, p.y, size * 0.8, '255,255,235', 1);
}

/** A burning sigil: flame tongues round a slit eye. */
function reticle(ctx: CanvasRenderingContext2D, p: Point, time: number): void {
  glow(ctx, p.x, p.y, 48, RED, 0.5);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = time / 900 + (i * TAU) / 10;
    const tip = 37 + Math.sin(time / 90 + i * 2.4) * 6;
    ctx.moveTo(p.x + Math.cos(a - 0.2) * 24, p.y + Math.sin(a - 0.2) * 24);
    ctx.quadraticCurveTo(p.x + Math.cos(a + 0.05) * 31, p.y + Math.sin(a + 0.05) * 31, p.x + Math.cos(a + 0.3) * tip, p.y + Math.sin(a + 0.3) * tip);
    ctx.quadraticCurveTo(p.x + Math.cos(a + 0.22) * 28, p.y + Math.sin(a + 0.22) * 28, p.x + Math.cos(a + 0.22) * 24, p.y + Math.sin(a + 0.22) * 24);
  }
  ctx.fillStyle = `rgba(${ORANGE},0.85)`;
  ctx.fill();
  ctx.beginPath();
  ring(ctx, p.x, p.y, 23);
  neon(ctx, 2, ORANGE, 0.95, GOLD);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 15);
  ctx.quadraticCurveTo(p.x + 9, p.y, p.x, p.y + 15);
  ctx.quadraticCurveTo(p.x - 9, p.y, p.x, p.y - 15);
  neon(ctx, 1.8, GOLD, 1);
}

const EMBERS = table(21, 56);
const PUFFS = table(22, 14);

export const dragon = aimCosmetic(
  { id: 'aim-dragonfire', name: 'Wyrm of the Ashen Crown', rarity: 'legendary', blurb: 'A dragon uncoils from your card and spits ruin.' },
  1450,
  () => ({
    aim(ctx, l, time) {
      glow(ctx, l.a.x, l.a.y, 40, RED, 0.6);
      const reach = reachOf(l);
      const h = serpent(ctx, l, time, 1, reach);
      // Embers shed along the body.
      for (let i = 0; i < 22; i++) {
        const [u, side, speed] = EMBERS[i]!;
        const age = (time / (500 + speed * 500) + side) % 1;
        const p = coil(l, u * reach, time);
        ctx.fillStyle = `rgba(${age < 0.4 ? GOLD : ORANGE},${1 - age})`;
        ctx.fillRect(p.x + (side - 0.5) * 34 * age, p.y - age * 34, 3 * (1 - age) + 1, 3 * (1 - age) + 1);
      }
      head(ctx, h.p, h.angle, 0.22 + Math.sin(time / 170) * 0.08, 1);
      const mouth = { x: h.p.x + Math.cos(h.angle) * 33, y: h.p.y + Math.sin(h.angle) * 33 };
      fireball(ctx, mouth, h.angle, 7 + Math.sin(time / 80), time, 20);
      reticle(ctx, l.b, time);
    },
    strike(ctx, l, time, s) {
      const { x, y } = l.b;
      // The serpent rears back, lunges, then burns away.
      const bodyAlpha = 1 - clamp((s - 300) / 500);
      const rear = reachOf(l) * (1 - Math.sin(clamp(s / 220) * Math.PI) * 0.1);
      if (bodyAlpha > 0) {
        const h = serpent(ctx, l, time, bodyAlpha, rear);
        head(ctx, h.p, h.angle, 0.22 + Math.sin(clamp(s / 400) * Math.PI) * 0.5, bodyAlpha);
      }
      if (s < FLIGHT) {
        const k = easeInOut(s / FLIGHT) * 0.4 + (s / FLIGHT) ** 2 * 0.6;
        const u = lerp(reachOf(l), 1, k);
        const p = along(l, u);
        fireball(ctx, p, l.angle, 11 + k * 11, time, 30 + 90 * k);
        reticle(ctx, l.b, time);
        return;
      }
      const hit = s - FLIGHT;
      const sec = hit / 1000;
      // Smoke goes over the fire as ordinary paint.
      ctx.globalCompositeOperation = 'source-over';
      for (const [a, d, size, rise] of PUFFS) {
        const k = clamp((hit - 130 - d * 160) / 800);
        if (k <= 0 || k >= 1) continue;
        const spread = 18 + easeOut(k) * (30 + d * 45);
        glow(ctx, x + Math.cos(a * TAU) * spread, y + Math.sin(a * TAU) * spread * 0.6 - k * (30 + rise * 55), 16 + size * 22 + k * 20, '35,22,20', 0.6 * Math.sin(k * Math.PI));
      }
      ctx.globalCompositeOperation = 'lighter';
      const flash = 1 - clamp(hit / 180);
      glow(ctx, x, y, 170, '255,235,190', flash);
      for (let i = 0; i < 12; i++) {
        const [a, d, size] = EMBERS[i]!;
        const k = clamp((hit - d * 90) / (420 + size * 330));
        if (k <= 0 || k >= 1) continue;
        const out = easeOut(k) * (20 + d * 60);
        glow(ctx, x + Math.cos(a * TAU) * out, y + Math.sin(a * TAU) * out - k * 22, 20 + size * 30, k < 0.3 ? GOLD : k < 0.6 ? ORANGE : RED, 0.85 * (1 - k));
      }
      const wave = hit / 500;
      if (wave < 1) {
        ctx.beginPath();
        ring(ctx, x, y, 20 + easeOut(wave) * 115);
        neon(ctx, 6 * (1 - wave), ORANGE, 1 - wave, GOLD);
      }
      for (const [a, v, life, up] of EMBERS) {
        const age = hit / (400 + life * 700);
        if (age >= 1) continue;
        const speed = 60 + v * 270;
        const px = x + Math.cos(a * TAU) * speed * sec;
        const py = y + (Math.sin(a * TAU) * speed * 0.7 - up * 190) * sec + 260 * sec * sec;
        ctx.fillStyle = `rgba(${age < 0.35 ? GOLD : ORANGE},${1 - age})`;
        ctx.beginPath();
        ring(ctx, px, py, 3.2 * (1 - age) + 0.6);
        ctx.fill();
      }
    },
  }),
);
