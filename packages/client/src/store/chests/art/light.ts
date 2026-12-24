// Glows, skies, sparks and beams: everything that is light rather than chest.
import { clamp, rng } from '../../../cosmetics/fx.js';
import { brushSky, circle, fill, paintedStar, star, stroke, type G, type Style, type Vortex } from './paint.js';
import { sprite } from './sprite.js';

const TAU = Math.PI * 2;

const alphaOf = (ctx: G): number => (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1);

/** A soft dot of `rgb`, drawn from a cached sprite when there is one. */
export function dot(ctx: G, x: number, y: number, r: number, rgb: string, alpha: number): void {
  if (r <= 0 || alpha <= 0.004) return;
  const before = alphaOf(ctx);
  ctx.globalAlpha = before * clamp(alpha);
  // Big glows are smooth anyway, so a small sprite serves every size.
  sprite(ctx, `dot:${rgb}`, -32, -32, 32, 32, 1, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`);
    gr.addColorStop(0.3, `rgba(${rgb},0.55)`);
    gr.addColorStop(0.65, `rgba(${rgb},0.16)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(-32, -32, 64, 64);
  }, { x, y, scale: r / 32 });
  ctx.globalAlpha = before;
}

/** A four-pointed glint. */
export function glint(ctx: G, x: number, y: number, r: number, color: string, alpha: number): void {
  if (r <= 0 || alpha <= 0.02) return;
  const before = alphaOf(ctx);
  ctx.globalAlpha = before * clamp(alpha);
  star(ctx, x, y, r, color, 4, 0.13);
  ctx.globalAlpha = before;
}

function wheel(g: G, rgb: string, n: number, spread: number, reach: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r() * 0.2;
    const w = spread * (0.4 + r() * 0.9);
    const len = reach * (0.7 + r() * 0.3);
    const gr = g.createRadialGradient(0, 0, 8, 0, 0, len);
    gr.addColorStop(0, `rgba(${rgb},0.85)`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, len, a - w, a + w);
    g.closePath();
    g.fill();
  }
}

/** The painted night behind the best chests: whirlpools of strokes that thin out to nothing. */
function sky(g: G): void {
  const vortices: Vortex[] = [
    { x: -40, y: -46, r: 30, spin: 1 },
    { x: 44, y: -22, r: 24, spin: -1 },
    { x: 8, y: -66, r: 16, spin: 1 },
    { x: -50, y: 40, r: 20, spin: -1 },
    { x: 46, y: 50, r: 18, spin: 1 },
  ];
  const fade = (x: number, y: number): number => clamp((96 - Math.hypot(x, y)) / 34);
  const base = g.createRadialGradient(0, 0, 0, 0, 0, 94);
  base.addColorStop(0, 'rgba(70,22,160,0.95)');
  base.addColorStop(0.6, 'rgba(34,10,100,0.8)');
  base.addColorStop(1, 'rgba(20,4,70,0)');
  g.fillStyle = base;
  g.fillRect(-96, -96, 192, 192);
  brushSky(g, -94, -94, 188, 188, vortices, 1500, 12, 2.3, 131, fade);
  brushSky(g, -94, -94, 188, 188, vortices, 300, 7, 0.9, 137, (x, y) => fade(x, y) * 0.9);
  paintedStar(g, -62, -26, 5.5, 3);
  paintedStar(g, 64, -52, 4.6, 4);
  paintedStar(g, 70, 20, 3.4, 5);
  paintedStar(g, -70, 24, 3, 6);
  paintedStar(g, -24, -76, 2.6, 7);
  // A crescent moon.
  g.save();
  const glow = g.createRadialGradient(38, -72, 0, 38, -72, 20);
  glow.addColorStop(0, 'rgba(255,226,120,0.9)');
  glow.addColorStop(1, 'rgba(255,200,60,0)');
  g.fillStyle = glow;
  g.fillRect(18, -92, 40, 40);
  g.beginPath();
  g.arc(38, -72, 9, -1.9, 1.9);
  g.bezierCurveTo(40, -66, 40, -78, 35, -80.5);
  g.closePath();
  fill(g, '#ffe27a');
  stroke(g, '#fff6c8', 1);
  g.restore();
}

/** Everything behind the chest. Centred on the chest's middle. */
export function aura(ctx: G, res: number, s: Style, t: number, power: number, cy: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(t / 700);
  ctx.save();
  ctx.translate(0, cy);
  if (s.cosmic) {
    ctx.save();
    ctx.rotate(Math.sin(t / 5200) * 0.16);
    sprite(ctx, 'sky', -96, -96, 96, 96, Math.min(res, 4), sky);
    ctx.restore();
    // A second, thinner veil turning against it.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34 + pulse * 0.12;
    ctx.rotate(t / 9000);
    sprite(ctx, 'veil', -90, -90, 90, 90, Math.min(res, 3), (g) => {
      const vortices: Vortex[] = [{ x: 0, y: 0, r: 52, spin: 1 }];
      brushSky(g, -88, -88, 176, 176, vortices, 260, 17, 1.2, 139, (x, y) => {
        const d = Math.hypot(x, y);
        return clamp((86 - d) / 26) * clamp((d - 30) / 24);
      });
    });
    ctx.restore();
    // A hush of deep night right behind the chest, so its gold stands off the sky.
    dot(ctx, 0, 2, 82, '8,0,30', 0.9);
  }
  ctx.globalCompositeOperation = 'lighter';
  dot(ctx, 0, 0, 92 + s.level * 2 + pulse * 5, s.rgb, (s.cosmic ? 0.42 : 0.5 + s.level * 0.055) + power * 0.25);
  dot(ctx, 0, 6, 62, s.rgb, 0.3 + s.level * 0.05 + pulse * 0.1);
  if (s.level >= 1) {
    const n = 8 + s.level * 2;
    ctx.save();
    ctx.rotate(t / 4200);
    ctx.globalAlpha = 0.16 + s.level * 0.045 + power * 0.2;
    sprite(ctx, `rays:${s.tier}`, -94, -94, 94, 94, Math.min(res, 2), (g) => wheel(g, s.rgb, n, 0.085, 94, 17 + s.level));
    ctx.restore();
  }
  if (s.level >= 3) {
    ctx.save();
    ctx.rotate(-t / 6100);
    ctx.globalAlpha = 0.2 + pulse * 0.14 + power * 0.2;
    sprite(ctx, `rays2:${s.tier}`, -94, -94, 94, 94, Math.min(res, 2), (g) => wheel(g, s.rgb2, 6 + s.level, 0.04, 94, 29 + s.level));
    ctx.restore();
  }
  ctx.restore();
  if (s.level === 4) flames(ctx, res, s, t);
}

/** Tongues of fire rising behind a super legendary chest. */
function flames(ctx: G, res: number, s: Style, t: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 11; i++) {
    const x = -66 + i * 13.2;
    const beat = Math.sin(t / 190 + i * 2.1) * 0.5 + Math.sin(t / 117 + i * 4.7) * 0.5;
    const tall = 82 + 30 * Math.sin((i / 10) * Math.PI) + beat * 14;
    const lean = Math.sin(t / 260 + i) * 7;
    for (const [k, color] of [[1, 'rgba(255,50,20,0.42)'], [0.66, 'rgba(255,130,30,0.5)'], [0.36, 'rgba(255,230,140,0.55)']] as const) {
      ctx.beginPath();
      ctx.moveTo(x - 11 * k, -18);
      ctx.bezierCurveTo(x - 13 * k, -18 - tall * k * 0.45, x + lean, -18 - tall * k * 0.55, x + lean * 1.4, -18 - tall * (0.35 + k * 0.65));
      ctx.bezierCurveTo(x + lean + 4 * k, -18 - tall * k * 0.55, x + 13 * k, -18 - tall * k * 0.4, x + 11 * k, -18);
      ctx.closePath();
      fill(ctx, color);
    }
  }
  dot(ctx, 0, -40, 70, s.rgb, 0.3);
  ctx.restore();
}

/** The pool of light and the shadow the chest stands in, with its circle on the floor. */
export function floor(ctx: G, s: Style, t: number, power: number): void {
  ctx.save();
  ctx.translate(0, 3);
  ctx.save();
  ctx.scale(1, 0.2);
  ctx.globalCompositeOperation = 'lighter';
  dot(ctx, 0, 0, 96, s.rgb, 0.75 + power * 0.25);
  ctx.globalCompositeOperation = 'source-over';
  dot(ctx, 0, 0, 80, '0,0,0', 0.95);
  dot(ctx, 0, -6, 58, '0,0,0', 0.9);
  if (s.level >= 2) {
    ctx.globalCompositeOperation = 'lighter';
    const turn = t / 2600;
    for (const [r, w] of [[88, 2.2], [78, 1]] as const) {
      circle(ctx, 0, 0, r);
      stroke(ctx, `rgba(${s.rgb},${0.55 + 0.25 * Math.sin(t / 500)})`, w);
    }
    const n = 8 + s.level * 3;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 78, Math.sin(a) * 78);
      ctx.lineTo(Math.cos(a + 0.07) * 88, Math.sin(a + 0.07) * 88);
      ctx.lineTo(Math.cos(a + 0.14) * 78, Math.sin(a + 0.14) * 78);
      stroke(ctx, `rgba(${s.rgb2},0.85)`, 1.8);
    }
  }
  ctx.restore();
  ctx.restore();
}

/** Where an orbiting light is, and whether it is on the near side. */
function orbit(i: number, n: number, t: number, lag: number): { x: number; y: number; near: boolean } {
  const ring = i % 2;
  const a = (i / n) * TAU + (t - lag) / (ring ? -1500 : 1150);
  const tilt = ring ? 0.3 : -0.24;
  const x = Math.cos(a) * 85;
  const y = Math.sin(a) * 25;
  return { x: x * Math.cos(tilt) - y * Math.sin(tilt), y: -52 + x * Math.sin(tilt) + y * Math.cos(tilt), near: Math.sin(a) > 0 };
}

/** Lights circling the chest with comet tails; `near` picks the half in front. */
export function orbiters(ctx: G, res: number, s: Style, t: number, near: boolean, fade: number): void {
  const n = s.level >= 5 ? 6 : s.level === 4 ? 4 : s.level === 3 ? 3 : 0;
  if (!n || fade <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const tail = s.level >= 5 ? 14 : 8;
    const rgb = s.cosmic && i % 2 ? s.rgb2 : s.cosmic ? '255,214,110' : s.rgb2;
    for (let k = tail - 1; k >= 0; k--) {
      const p = orbit(i, n, t, k * 34);
      if (p.near !== near) continue;
      const q = 1 - k / tail;
      dot(ctx, p.x, p.y, 1.6 + q * 4.4, rgb, q * q * fade);
    }
    const head = orbit(i, n, t, 0);
    if (head.near === near) glint(ctx, head.x, head.y, 4.6, '#ffffff', fade * 0.95);
  }
  ctx.restore();
}

/** Motes drifting up and glints winking, more of both with every tier. */
export function sparks(ctx: G, res: number, s: Style, t: number, power: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const motes = 7 + s.level * 4 + Math.round(power * 14);
  for (let i = 0; i < motes; i++) {
    const r = rng(i * 97 + 13);
    const x = (r() - 0.5) * 164;
    const speed = 2300 + r() * 2600;
    const u = (t / speed + r()) % 1;
    const y = 2 - u * (90 + r() * 70);
    const a = Math.sin(u * Math.PI) * (0.55 + r() * 0.45);
    dot(ctx, x + Math.sin(u * 7 + i) * 6, y, 2 + r() * (2 + s.level * 0.4), i % 3 ? s.rgb : s.rgb2, a);
  }
  const glints = s.level >= 1 ? 2 + s.level * 2 : 1;
  for (let i = 0; i < glints; i++) {
    const r = rng(i * 53 + 7);
    const u = t / (900 + r() * 900) + r();
    const turn = rng(i * 31 + Math.floor(u))();
    const x = (turn - 0.5) * 160;
    const y = -8 - ((turn * 7.3) % 1) * 128;
    const a = Math.max(0, Math.sin((u % 1) * Math.PI)) ** 3;
    glint(ctx, x, y, (2.5 + r() * (2 + s.level)) * (0.5 + a * 0.5), i % 2 ? '#ffffff' : `rgb(${s.rgb2})`, a);
  }
  ctx.restore();
}

/** A blade of light from (x,y) at angle `a`. */
export function beam(ctx: G, x: number, y: number, a: number, len: number, wide: number, rgb: string, alpha: number): void {
  if (alpha <= 0.004 || len <= 0) return;
  const ex = x + Math.cos(a) * len;
  const ey = y + Math.sin(a) * len;
  const nx = -Math.sin(a) * wide;
  const ny = Math.cos(a) * wide;
  const gr = ctx.createLinearGradient(x, y, ex, ey);
  gr.addColorStop(0, `rgba(255,255,255,${clamp(alpha)})`);
  gr.addColorStop(0.2, `rgba(${rgb},${clamp(alpha * 0.8)})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.moveTo(x + nx * 0.1, y + ny * 0.1);
  ctx.lineTo(ex + nx, ey + ny);
  ctx.lineTo(ex - nx, ey - ny);
  ctx.lineTo(x - nx * 0.1, y - ny * 0.1);
  ctx.closePath();
  ctx.fill();
}
