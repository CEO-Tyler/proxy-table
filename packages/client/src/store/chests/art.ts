// The treasure chests of the cosmetic store, drawn on a plain 2D canvas.
import { clamp, easeOut, rng } from '../../cosmetics/fx.js';
import type { Box, Chest, ChestPose, ChestTheme } from './types.js';
import { aura, beam, dot, floor, glint, orbiters, sparks } from './art/light.js';
import { STYLES, bevel, circle, fill, gem, path, rivet, stroke, vgrad, type G, type Style } from './art/paint.js';
import { sprite } from './art/sprite.js';
import { THEMES, emblem, type ThemeArt } from './art/themes.js';

/** The space, in chest units, that the chest is laid out in. */
const WIDE = 190;
const TALL = 205;
/** How far below the middle of the box the chest stands. */
const FLOOR = 64;
/** How deep the mouth looks from a little above. */
const DEPTH = 15;
/** Which emblems turn up inside each theme's chest. */
const TOKENS: Record<ChestTheme, readonly number[]> = { magic: [0], scrolls: [1], hoops: [2], usa: [3], original: [4], universal: [0, 1, 2, 3, 4] };

export function drawChest(ctx: CanvasRenderingContext2D, chest: Chest, box: Box, pose: ChestPose): void {
  const unit = Math.min(box.width / WIDE, box.height / TALL);
  if (!(unit > 0) || !Number.isFinite(box.x + box.y + unit)) return;
  const t = Number.isFinite(pose.t) ? pose.t : 0;
  const charge = clamp(pose.charge || 0);
  const open = clamp(pose.open || 0);
  const art = THEMES[chest.theme];
  const s = STYLES[chest.tier];

  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.width, box.height);
  ctx.clip();
  // Sprites are painted at the resolution they will be seen at, in steps so they are reused.
  const m = typeof ctx.getTransform === 'function' ? ctx.getTransform() : undefined;
  const device = m ? Math.hypot(m.a, m.b) : 1;
  const res = Math.min(8, Math.max(1, Math.ceil(unit * (device || 1) * 2) / 2));
  ctx.translate(box.x + box.width / 2, box.y + box.height / 2 + FLOOR * unit);
  ctx.scale(unit, unit);

  const power = Math.max(charge, open);
  const float = s.cosmic ? -5 - Math.sin(t / 900) * 2.5 : 0;
  aura(ctx, res, s, t, power, -58);
  floor(ctx, s, t, power);
  orbiters(ctx, res, s, t, false, 1 - open * 0.5);
  if (open > 0) rays(ctx, s, t, open, -art.height + float);

  // The chest itself, hopping and rattling while it charges.
  ctx.save();
  const shake = charge * (1 - clamp(open * 2.5));
  ctx.translate(Math.sin(t / 17) * 3.2 * shake * shake + Math.sin(t / 29) * 1.2 * shake, float - Math.abs(Math.sin(t / 83)) * 5 * shake);
  ctx.translate(0, -30);
  ctx.rotate(Math.sin(t / 41) * 0.045 * shake);
  ctx.translate(0, 30);
  const key = chest.id;
  if (art.back) sprite(ctx, `back:${key}`, -100, -165, 100, 12, res, (g) => art.back!(g, s));

  const lidOpen = open < 0.4 ? 0 : backOut((open - 0.4) / 0.6);
  if (lidOpen > 0) {
    ctx.save();
    ctx.translate(0, -art.height - DEPTH);
    ctx.scale(0.95, lidOpen);
    sprite(ctx, `under:${key}`, -74, -62, 74, 6, res, (g) => underside(g, art, s, TOKENS[chest.theme]));
    ctx.restore();
  }
  if (open > 0) mouth(ctx, chest.theme, s, t, open, res);

  sprite(ctx, `body:${key}`, -80, -80, 80, 12, res, (g) => art.body(g, s));
  art.live?.(ctx, s, t);

  if (open < 0.4) {
    const k = open / 0.4;
    ctx.save();
    ctx.translate(0, -art.height - DEPTH * k - charge * (1 - k) * (2 + Math.abs(Math.sin(t / 53)) * 2.5));
    ctx.scale(1 - 0.04 * k, 1 - 0.86 * k);
    sprite(ctx, `lid:${key}`, -80, -76, 80, 8, res, (g) => art.lidArt(g, s));
    ctx.restore();
  }
  seams(ctx, res, art, s, t, charge, open);
  ctx.restore();

  if (open > 0) burst(ctx, res, s, t, open, -art.height - 8 + float);
  orbiters(ctx, res, s, t, true, 1 - open * 0.5);
  sparks(ctx, res, s, t, power);
  ctx.restore();
}

const backOut = (k: number): number => {
  const c = clamp(k) - 1;
  return 1 + 2.4 * c * c * c + 1.4 * c * c;
};

/** The inside of the thrown-back lid: lined, framed and lit from below. */
function underside(g: G, art: ThemeArt, s: Style, tokens: readonly number[]): void {
  const shape = (): void => art.lidShape(g);
  shape();
  fill(g, vgrad(g, -art.lid, 0, ['#12051f', '#2a0d3c', '#5b2350']));
  g.save();
  shape();
  g.clip();
  // Quilted lining.
  g.lineWidth = 0.8;
  g.strokeStyle = `rgba(${s.rgb2},0.28)`;
  g.beginPath();
  for (let x = -110; x <= 110; x += 13) {
    g.moveTo(x, -60);
    g.lineTo(x + 40, 0);
    g.moveTo(x, -60);
    g.lineTo(x - 40, 0);
  }
  g.stroke();
  for (let row = 0; row < 5; row++) for (let x = -65 + (row % 2) * 6.5; x <= 65; x += 13) rivet(g, x, -row * 9.2 - 3, 0.9, s.metal);
  const lit = g.createRadialGradient(0, 8, 0, 0, 8, 70);
  lit.addColorStop(0, `rgba(255,255,255,0.9)`);
  lit.addColorStop(0.35, `rgba(${s.rgb},0.75)`);
  lit.addColorStop(1, `rgba(${s.rgb},0)`);
  g.fillStyle = lit;
  g.fillRect(-72, -62, 144, 70);
  g.restore();
  bevel(g, shape, 5, s.metal);
  g.save();
  g.translate(0, -art.lid * 0.06);
  g.scale(0.82, 0.8);
  shape();
  stroke(g, s.metal[1], 1.6);
  g.restore();
  // The theme's mark, set in the lining.
  const y = -art.lid * 0.56;
  if (tokens.length > 1) {
    tokens.forEach((k, i) => emblem(g, k, (i - 2) * 17, y + Math.abs(i - 2) * 3, s));
    return;
  }
  circle(g, 0, y, 11);
  fill(g, 'rgba(10,2,26,0.75)');
  bevel(g, () => circle(g, 0, y, 11), 2.2, s.metal);
  g.save();
  g.translate(0, y);
  g.scale(1.25, 1.25);
  emblem(g, tokens[0]!, 0, 0, s);
  g.restore();
}

/** The open mouth, brimming with light and loot. */
function mouth(ctx: G, theme: ChestTheme, s: Style, t: number, open: number, res: number): void {
  const art = THEMES[theme];
  const w = art.half;
  const top = -art.height;
  const deep = DEPTH * easeOut(open * 2.5);
  const shape = (): void => path(ctx, [-w - 2, top + 2, -w * 0.92, top - deep, w * 0.92, top - deep, w + 2, top + 2]);
  shape();
  fill(ctx, vgrad(ctx, top - deep, top, ['#0c0316', `rgb(${s.rgb})`, '#ffffff']));
  bevel(ctx, shape, 3, s.metal);
  sprite(ctx, `hoard:${s.tier}:${theme}`, -70, -34, 70, 6, res, (g) => hoard(g, s, w, TOKENS[theme]), { x: 0, y: top, scale: 0.4 + 0.6 * easeOut(open * 2) });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(0, top - 4);
  ctx.scale(1, 0.45);
  dot(ctx, 0, 0, w * 1.15, s.rgb, open * (0.62 + Math.sin(t / 210) * 0.08));
  dot(ctx, 0, 0, w * 0.6, '255,255,255', open * 0.28);
  ctx.restore();
}

/** Coins, stones and a star heaped above the rim. */
function hoard(g: G, s: Style, w: number, tokens: readonly number[]): void {
  const r = rng(5 + s.level);
  for (let i = 0; i < 46; i++) {
    const x = (r() - 0.5) * w * 1.7;
    const hill = 1 - (x / w) ** 2;
    const y = -r() * 12 * hill - 1;
    g.beginPath();
    g.ellipse(x, y, 5.4, 2.7, (r() - 0.5) * 0.9, 0, Math.PI * 2);
    fill(g, vgrad(g, y - 3, y + 3, ['#fff6bd', '#f0b323', '#8a5200']));
    stroke(g, '#5a3200', 0.7);
    g.beginPath();
    g.ellipse(x, y - 0.3, 2.8, 1.2, 0, 0, Math.PI * 2);
    stroke(g, 'rgba(255,250,210,0.8)', 0.5);
  }
  const stones = 3 + s.level;
  for (let i = 0; i < stones; i++) {
    const x = ((i + 0.5) / stones - 0.5) * w * 1.45;
    gem(g, x, -8 - r() * 8 * (1 - (x / w) ** 2), 3.4 + r() * 2.2, i % 3 === 0 ? s.rgb : i % 3 === 1 ? s.rgb2 : '255,255,255', s.metal, 4 + (i % 3) * 2);
  }
  // Keepsakes of the theme standing in the heap.
  for (let i = 0; i < 3; i++) {
    g.save();
    g.translate((i - 1) * w * 0.52, i === 1 ? -19 : -13);
    g.rotate((i - 1) * 0.25);
    g.scale(1.35, 1.35);
    emblem(g, tokens[(i * 2) % tokens.length]!, 0, 0, s);
    g.restore();
  }
}

/** Shafts of light standing up out of the mouth, behind the chest and lid. */
function rays(ctx: G, s: Style, t: number, open: number, y: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const n = 9 + s.level * 2;
  const grow = easeOut(open);
  for (let i = 0; i < n; i++) {
    const r = rng(i * 41 + 3);
    const a = -Math.PI / 2 + ((i / (n - 1)) - 0.5) * 2.5 + Math.sin(t / (900 + r() * 700) + i) * 0.07;
    // Shafts end inside the box instead of being cut by it.
    const long = Math.min((70 + r() * 50) * grow, 62 / Math.max(0.01, Math.abs(Math.cos(a))));
    const rgb = s.cosmic && i % 3 === 0 ? s.rgb2 : i % 4 === 1 ? s.rgb2 : s.rgb;
    beam(ctx, (r() - 0.5) * 50, y - 6, a, long, 6 + r() * 11, rgb, open * (0.45 + r() * 0.4));
  }
  ctx.restore();
}

/** Flash and fountain of sparks as the lid goes. */
function burst(ctx: G, res: number, s: Style, t: number, open: number, y: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const flash = Math.max(0, 1 - Math.abs(open - 0.35) / 0.35);
  dot(ctx, 0, y, 40 + flash * 70, '255,255,255', flash * 0.85);
  dot(ctx, 0, y, 50, s.rgb, open * 0.4);
  const n = 22 + s.level * 7;
  for (let i = 0; i < n; i++) {
    const r = rng(i * 71 + 29);
    const u = (t / (900 + r() * 900) + r()) % 1;
    const vx = (r() - 0.5) * 130;
    const up = 60 + r() * 90;
    const x = vx * u;
    const py = y - up * u + 34 * u * u;
    const a = (1 - u) * open;
    if (i % 4 === 0) glint(ctx, x, py, 3 + r() * 4, '#ffffff', a);
    else dot(ctx, x, py, 2 + r() * 3.5, i % 2 ? s.rgb : s.rgb2, a);
  }
  ctx.restore();
}

/** Light escaping between lid and body: a whisper at rest on the best, a blaze while charging. */
function seams(ctx: G, res: number, art: ThemeArt, s: Style, t: number, charge: number, open: number): void {
  if (open >= 0.4) return;
  const rest = s.level >= 3 ? 0.16 + (s.level - 3) * 0.08 + Math.sin(t / 480) * 0.08 : 0;
  const k = clamp(rest + charge * 1.1) * (1 - open / 0.4);
  if (k <= 0) return;
  const y = -art.height - charge * 2;
  const w = art.half;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.save();
  ctx.translate(0, y);
  ctx.scale(1, 0.13);
  dot(ctx, 0, 0, w * 1.3, s.rgb, k);
  ctx.restore();
  ctx.lineCap = 'round';
  for (const [width, color] of [[4.5, `rgba(${s.rgb},${0.55 * k})`], [1.4, `rgba(255,255,255,${k})`]] as const) {
    path(ctx, [-w * (0.55 + 0.4 * charge), y, w * (0.55 + 0.4 * charge), y], false);
    stroke(ctx, color, width * (0.5 + charge * 0.7));
  }
  if (charge > 0.02) {
    const n = 7 + s.level;
    for (let i = 0; i < n; i++) {
      const r = rng(i * 19 + 2);
      const side = (i / (n - 1) - 0.5) * 2;
      const flicker = 0.6 + 0.4 * Math.sin(t / (60 + r() * 90) + i * 3);
      const a = (i % 3 === 2 ? 1 : -1) * (Math.PI / 2) + side * (i % 3 === 2 ? -0.9 : 1.15);
      beam(ctx, side * w * 0.8, y, a, (22 + r() * 46) * charge * flicker, 2 + r() * 4, i % 2 ? s.rgb : s.rgb2, charge * 0.85);
    }
    // The stones and keyholes flare.
    dot(ctx, 0, -art.height * 0.5, 30 * charge, s.rgb, charge * 0.6);
    circle(ctx, 0, -art.height * 0.5, 2 + charge * 2);
    fill(ctx, `rgba(255,255,255,${charge * 0.7})`);
  }
  ctx.restore();
}
