// Starfall volley: a constellation arcs to the target while aiming; on release a fan of astral arrows
// rains along separate arcs, sticks, and bursts as one star.
import { clamp, easeOut, glow } from '../fx.js';
import type { Point } from '../types.js';
import { TAU, aimCosmetic, neon, ring, table, type Line } from './common.js';

const GOLD = '255,200,90';
const ROSE = '255,120,190';
const WHITE = '255,246,225';
const ARROWS = 7;
const STAGGER = 55;
const FLIGHT = 300;
const NOVA = (ARROWS - 1) * STAGGER + FLIGHT + 40;

/** An arc bowed up the screen; `bow` scales its height (negative bows the other way). */
function arc(l: Line, bow: number): { at: (u: number) => Point; angle: (u: number) => number } {
  const flip = l.ny > 0 ? -1 : 1;
  const h = Math.min(150, l.len * 0.32) * bow * flip;
  const c = { x: (l.a.x + l.b.x) / 2 + l.nx * h * 2, y: (l.a.y + l.b.y) / 2 + l.ny * h * 2 };
  return {
    at: (u) => {
      const v = 1 - u;
      return { x: v * v * l.a.x + 2 * u * v * c.x + u * u * l.b.x, y: v * v * l.a.y + 2 * u * v * c.y + u * u * l.b.y };
    },
    angle: (u) => {
      const dx = (1 - u) * (c.x - l.a.x) + u * (l.b.x - c.x);
      const dy = (1 - u) * (c.y - l.a.y) + u * (l.b.y - c.y);
      return Math.hypot(dx, dy) > 0.001 ? Math.atan2(dy, dx) : l.angle;
    },
  };
}

/** A four-pointed twinkle, added to the current path. */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn = 0): void {
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * TAU) / 8;
    const d = i % 2 === 0 ? r : r * 0.24;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** An arrow with its tip at `p`. */
function arrow(ctx: CanvasRenderingContext2D, p: Point, angle: number, size: number, alpha: number): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.lineTo(-8, 0);
  for (const side of [-1, 1]) {
    for (const x of [-42, -35]) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 8, side * 8);
    }
  }
  neon(ctx, 1.8, GOLD, alpha);
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(-13, -7);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-13, 7);
  ctx.closePath();
  ctx.fillStyle = `rgba(${WHITE},${alpha})`;
  ctx.fill();
  ctx.restore();
}

/** An astrolabe: a dotted outer ring, four arc quarters and a star at the centre. */
function reticle(ctx: CanvasRenderingContext2D, p: Point, time: number): void {
  glow(ctx, p.x, p.y, 46, ROSE, 0.4);
  ctx.fillStyle = `rgba(${GOLD},0.95)`;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = time / 1400 + (i * TAU) / 16;
    ring(ctx, p.x + Math.cos(a) * 36, p.y + Math.sin(a) * 36, i % 4 === 0 ? 3 : 1.4);
  }
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = -time / 700 + (i * TAU) / 4;
    ring(ctx, p.x, p.y, 24, a, a + 0.95);
  }
  neon(ctx, 1.8, GOLD, 0.95);
  ctx.beginPath();
  star(ctx, p.x, p.y, 17 + Math.sin(time / 150) * 3);
  ctx.fillStyle = `rgba(${WHITE},0.95)`;
  ctx.fill();
}

const DUST = table(41, 40);
const BURST = table(42, 44);
// Where each arrow lands, and how high it flies.
const FAN = [[0, 1], [-17, 1.55], [16, 0.55], [-9, 0.15], [12, 1.3], [-14, -0.45], [4, 0.85]] as const;

export const volley = aimCosmetic(
  { id: 'aim-starfall-volley', name: 'Starfall Volley', rarity: 'common', blurb: 'Loose a sheaf of astral arrows along the stars.' },
  1300,
  () => ({
    aim(ctx, l, time) {
      const path = arc(l, 1);
      glow(ctx, l.a.x, l.a.y, 32, GOLD, 0.55);
      // The constellation: stars marching to the target, joined by hair lines.
      const flow = (time / 520) % 1;
      const count = Math.max(2, Math.min(22, Math.floor(l.len / 30)));
      const points = Array.from({ length: count }, (_, i) => path.at((i + flow) / count));
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      neon(ctx, 1, ROSE, 0.55);
      ctx.beginPath();
      points.forEach((p, i) => star(ctx, p.x, p.y, 4 + (i / count) * 7, time / 500));
      ctx.fillStyle = `rgba(${GOLD},0.95)`;
      ctx.fill();
      for (let i = 0; i < 24; i++) {
        const [u, side, speed] = DUST[i]!;
        const p = path.at((u + time / (2600 + speed * 1800)) % 1);
        ctx.fillStyle = `rgba(${side < 0.5 ? ROSE : WHITE},${0.25 + 0.7 * Math.abs(Math.sin(time / 190 + side * 20))})`;
        ctx.fillRect(p.x + (side - 0.5) * 24, p.y + (speed - 0.5) * 24, 2.2, 2.2);
      }
      // Three arrows nocked at the card.
      for (const bow of [1.55, 0.45, 1]) {
        const a = arc(l, bow);
        const u = l.len > 1 ? Math.min(0.4, 46 / l.len) : 0;
        arrow(ctx, a.at(u), a.angle(u), bow === 1 ? 1 : 0.7, bow === 1 ? 1 : 0.55);
      }
      reticle(ctx, l.b, time);
    },
    strike(ctx, l, time, s) {
      const fadeOut = 1 - clamp((s - 950) / 340);
      FAN.forEach(([spread, bow], i) => {
        const since = s - i * STAGGER;
        if (since < 0) return;
        const path = arc(l, bow);
        const k = clamp(since / FLIGHT);
        const u = k * k * 0.55 + k * 0.45;
        const shift = (p: Point, at: number): Point => ({ x: p.x + l.nx * spread * at, y: p.y + l.ny * spread * at });
        const tip = shift(path.at(u), u);
        const trail = 1 - clamp((since - FLIGHT) / 220);
        if (trail > 0) {
          ctx.beginPath();
          for (let j = 0; j <= 10; j++) {
            const v = Math.max(0, u - 0.34 * trail + (0.34 * trail * j) / 10);
            const p = shift(path.at(v), v);
            if (j === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          neon(ctx, 2.4, i % 2 === 0 ? GOLD : ROSE, 0.85 * trail);
        }
        arrow(ctx, tip, path.angle(u), 1, fadeOut);
        const hit = since - FLIGHT;
        if (hit >= 0 && hit < 220) {
          const h = hit / 220;
          glow(ctx, tip.x, tip.y, 40, i % 2 === 0 ? GOLD : ROSE, 1 - h);
          ctx.beginPath();
          star(ctx, tip.x, tip.y, 12 + easeOut(h) * 26, i);
          ctx.fillStyle = `rgba(${WHITE},${1 - h})`;
          ctx.fill();
        }
      });
      if (s < FLIGHT) reticle(ctx, l.b, time);
      if (s < NOVA) return;
      // The arrows detonate as one star.
      const hit = s - NOVA;
      const { x, y } = l.b;
      const k = clamp(hit / 620);
      if (k >= 1) return;
      glow(ctx, x, y, 150, WHITE, 1 - clamp(hit / 220));
      glow(ctx, x, y, 95, ROSE, 0.8 * (1 - k));
      ctx.beginPath();
      star(ctx, x, y, 40 + easeOut(k) * 150, k * 0.5);
      ctx.fillStyle = `rgba(${GOLD},${0.9 * (1 - k)})`;
      ctx.fill();
      ctx.beginPath();
      star(ctx, x, y, 25 + easeOut(k) * 80, Math.PI / 4 - k);
      ctx.fillStyle = `rgba(${WHITE},${1 - k})`;
      ctx.fill();
      // A new constellation thrown outward.
      const sky = BURST.slice(0, 9).map(([a, v], i) => {
        const angle = ((i + a * 0.6) * TAU) / 9;
        const d = easeOut(k) * (60 + v * 55);
        return { x: x + Math.cos(angle) * d, y: y + Math.sin(angle) * d };
      });
      ctx.beginPath();
      sky.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      neon(ctx, 1.1, ROSE, 1 - k);
      ctx.beginPath();
      for (const p of sky) star(ctx, p.x, p.y, 11 * (1 - k) + 2, k * 3);
      for (const [a, v, life] of BURST.slice(9)) {
        const d = easeOut(k) * (40 + v * 120);
        star(ctx, x + Math.cos(a * TAU) * d, y + Math.sin(a * TAU) * d + k * k * 40, (2 + life * 6) * (1 - k), a);
      }
      ctx.fillStyle = `rgba(${WHITE},${1 - k})`;
      ctx.fill();
    },
  }),
);
