// Entrances and attacks: the same six qualities, in motion.
import { disc, linear, lit, poly, shine, sprite, star, streak, TAU, type C } from '../cosmetics/art/kit.js';
import { clamp, easeOut } from '../cosmetics/fx.js';
import type { AimCosmetic, AimEffect, GroundCosmetic, Point, Rect } from '../cosmetics/types.js';
import { beam, path, skyline, words, type Dress } from './frames.js';
import { icon, R, rgb } from './icon.js';

const seg = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));
const FONT = ['"Comic Sans MS", cursive', '"Comic Sans MS", cursive', 'Impact, sans-serif', '"Courier New", monospace', 'Impact, sans-serif', 'Impact, sans-serif'];
/** When the thing lands, in seconds, and when it is all over. */
const LAND = [0.9, 0.9, 0.8, 0.8, 1, 1.4];
const DONE = [2.2, 2.4, 2.5, 2.6, 3, 3.45];

/** The burst where something lands, at the quality of its tier. `k` runs 0 to 1. */
function burst(c: C, x: number, y: number, u: number, k: number, d: Dress): void {
  const tier = d.slot.tier;
  if (k <= 0 || k >= 1) return;
  const out = easeOut(k);
  if (tier === 0) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + R(i + d.seed) * 0.4;
      path(c, [0.3, 0.65, 1].map((q, j) => ({ x: x + Math.cos(a) * q * 70 * u * out + (j === 1 ? (R(i + 4) - 0.5) * 14 * u : 0), y: y + Math.sin(a) * q * 50 * u * out })), i % 2 ? d.look.a : d.look.b, 5 * u * (1 - k));
    }
  } else if (tier === 1) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      star(c, x + Math.cos(a) * 68 * u * out, y + Math.sin(a) * 52 * u * out, 9 * u * (1 - k), d.look.a, '#1d2a6b');
    }
    c.strokeStyle = '#1d2a6b';
    c.lineWidth = 2 * u * (1 - k);
    c.beginPath();
    c.arc(x, y, 75 * u * out, 0, TAU);
    c.stroke();
  } else if (tier === 3) {
    const px = Math.max(2, Math.round(5 * u));
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU * 3;
      const far = (25 + R(i + d.seed) * 70) * u * out;
      c.fillStyle = [d.look.a, d.look.b, '#ffffff'][i % 3]!;
      c.globalAlpha = 1 - k;
      c.fillRect(Math.round((x + Math.cos(a) * far) / px) * px, Math.round((y + Math.sin(a) * far + k * k * 40 * u) / px) * px, px, px);
    }
    c.globalAlpha = 1;
  } else {
    const big = tier >= 4 ? 1.35 : 1;
    shine(c, x, y, 120 * u * out * big, rgb(d.look.a), 1 - k);
    for (let i = 0; i < (tier >= 4 ? 3 : 2); i++) {
      const q = clamp(k * 1.4 - i * 0.18);
      c.strokeStyle = `rgba(${rgb(i % 2 ? d.look.b : d.look.a)},${1 - q})`;
      c.lineWidth = 7 * u * (1 - q) + 0.5;
      c.beginPath();
      c.ellipse(x, y, (20 + 130 * easeOut(q) * big) * u, (8 + 50 * easeOut(q) * big) * u, 0, 0, TAU);
      c.stroke();
    }
    for (let i = 0; i < (tier >= 4 ? 30 : 16); i++) {
      const a = (i / (tier >= 4 ? 30 : 16)) * TAU;
      const far = (30 + 85 * out) * u * big;
      streak(c, x + Math.cos(a) * far * 0.6, y + Math.sin(a) * far * 0.5, x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8, 4 * u, rgb(i % 2 ? d.look.b : d.look.a), 1 - k);
    }
  }
}

export function entranceOf(id: string, name: string, blurb: string, d: Dress): GroundCosmetic {
  const tier = d.slot.tier;
  return {
    kind: 'ground',
    id,
    name,
    blurb,
    rarity: d.slot.rarity,
    create: (card: Rect) => ({
      draw(under, over, t) {
        const s = t / 1000;
        if (s > DONE[tier]!) return false;
        const u = card.width / 100;
        const cx = card.x + card.width / 2;
        const cy = card.y + card.height / 2;
        const land = LAND[tier]!;
        const k = seg(s, 0, land);
        const fade = 1 - seg(s, DONE[tier]! - 0.4, DONE[tier]!);
        under.save();
        over.save();
        under.globalAlpha = over.globalAlpha = fade;
        over.lineCap = over.lineJoin = 'round';
        under.lineCap = under.lineJoin = 'round';
        if (tier >= 4) {
          beam(under, cx, card.y - 100 * u, Math.PI / 2, 250 * u, 75 * u * seg(s, 0, 0.4), rgb(d.look.a), 0.5);
          shine(under, cx, cy, 150 * u, rgb(d.look.b), 0.55 * seg(s, 0, 0.5));
        }
        if (tier === 5) {
          under.save();
          under.globalAlpha = fade * seg(s, 0, 0.6);
          skyline(under, card, u, s, d);
          under.restore();
          for (let i = 0; i < 4; i++) beam(under, cx + (i - 1.5) * 50 * u, card.y + card.height + 30 * u, -Math.PI / 2 + Math.sin(s * 3 + i * 2) * 0.5, 240 * u, 11 * u, rgb(i % 2 ? d.look.a : d.look.b), 0.45);
        }
        if (tier === 2) shine(under, cx, cy, 90 * u * k, rgb(d.look.a), 0.45);
        // How it arrives: dropped, risen or spun in.
        const q = easeOut(k);
        const from = d.lay === 0 ? { x: cx, y: cy - 150 * u * (1 - q * q) } : d.lay === 1 ? { x: cx, y: cy + 110 * u * (1 - q) } : { x: cx - 130 * u * (1 - q), y: cy - Math.sin(k * Math.PI) * 60 * u };
        const step = tier === 3 ? Math.floor(k * 10) / 10 : k;
        const turn = d.lay === 2 ? (1 - step) * -7 : (1 - step) * (d.lay ? 0.5 : -0.5);
        const hit = s >= land;
        const squash = hit ? Math.sin(seg(s, land, land + 0.35) * Math.PI) * 0.18 : 0;
        const size = (tier >= 4 ? 42 : 36) * u * (0.6 + 0.4 * q) * (1 + squash);
        if (tier >= 4 && !hit) for (let i = 8; i > 0; i--) shine(over, from.x - (from.x - cx) * 0.03 * i, from.y - i * 9 * u * (d.lay === 1 ? -1 : 1) * (1 - q), (20 - i * 1.6) * u, rgb(d.look.a), 0.5);
        if (tier === 5 && hit) for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + s * 1.5;
          const far = 78 * u * easeOut(seg(s, land, land + 0.5));
          icon(over, d.other, 4, d.look, cx + Math.cos(a) * far, cy + Math.sin(a) * far * 0.75, 14 * u, t, a, d.seed + i);
        }
        icon(over, d.motif, tier, d.look, from.x, from.y, size, t, turn, d.seed);
        burst(over, cx, cy + 20 * u, u, seg(s, land, land + (tier >= 4 ? 1.1 : 0.7)), d);
        if (tier === 5) burst(over, cx, cy - 30 * u, u, seg(s, land + 0.45, land + 1.3), { ...d, look: { a: d.look.b, b: d.look.a, d: d.look.d } });
        const pop = easeOut(seg(s, land + 0.05, land + 0.25));
        if (pop > 0) {
          const shout = d.slot.theme.shouts[(d.slot.n + d.lay) % 7]!;
          const jitter = tier === 0 ? (R(Math.floor(s * 6) + d.seed) - 0.5) * 6 * u : 0;
          words(over, shout, cx + jitter, card.y - 24 * u, (tier >= 4 ? 26 : 20) * u * (1.7 - 0.7 * pop), tier >= 4 ? linear(over, cx - 80 * u, 0, cx + 80 * u, 0, [[0, d.look.a], [0.5, '#ffffff'], [1, d.look.b]]) : tier === 1 ? '#1d2a6b' : d.look.a, tier === 1 ? '#f7f4ea' : d.look.d, FONT[tier]!, card.width * 1.9);
          if (tier === 5) words(over, d.slot.theme.banners[d.slot.n % 5]!, cx, card.y + card.height + 30 * u, 17 * u * pop, '#ffe9a0', d.look.d, 'Impact, sans-serif', card.width * 1.9);
        }
        if (tier === 5) for (let i = 0; i < 60; i++) {
          const fall = (s - land) * (0.4 + R(i) * 0.6) - R(i + 60) * 0.3;
          if (fall <= 0 || fall > 1) continue;
          sprite(over, cx + (R(i + 120) - 0.5) * 240 * u, card.y - 60 * u + fall * 240 * u, 3.4 * u, s * 6 + i, () => poly(over, [-50, -25, 50, -25, 50, 25, -50, 25], [d.look.a, d.look.b, '#ffffff', '#ffd23f'][i % 4]!), Math.sin(s * 9 + i) || 0.1);
        }
        under.restore();
        over.restore();
        return true;
      },
    }),
  };
}

export function attackOf(id: string, name: string, blurb: string, d: Dress): AimCosmetic {
  const tier = d.slot.tier;
  const bow = [60, -90, 0][d.lay]!;
  const flight = tier >= 4 ? 0.62 : 0.5;
  return {
    kind: 'aim',
    id,
    name,
    blurb,
    rarity: d.slot.rarity,
    create(from: () => Point, to: () => Point): AimEffect {
      let fired: number | null = null;
      let now = 0;
      const on = (a: Point, b: Point, k: number): Point => {
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const off = Math.sin(k * Math.PI) * bow;
        return { x: a.x + (b.x - a.x) * k - ((b.y - a.y) / len) * off, y: a.y + (b.y - a.y) * k + ((b.x - a.x) / len) * off };
      };
      return {
        release() {
          fired ??= now;
        },
        draw(c, t) {
          now = t;
          const s = t / 1000;
          const a = from();
          const b = to();
          const line = Array.from({ length: 33 }, (_, i) => on(a, b, i / 32));
          c.save();
          c.lineCap = c.lineJoin = 'round';
          if (fired === null) {
            // The line while aiming.
            if (tier === 0) {
              const boil = Math.floor(s * 6);
              path(c, line.map((p, i) => ({ x: p.x + (R(i + boil * 17) - 0.5) * 9, y: p.y + (R(i + 40 + boil * 17) - 0.5) * 9 })), d.look.a, 6);
            } else if (tier === 1) {
              c.setLineDash([12, 9]);
              c.lineDashOffset = -s * 40;
              path(c, line, '#f7f4ea', 9);
              path(c, line, '#1d2a6b', 3);
              c.setLineDash([]);
            } else if (tier === 2) {
              path(c, line, d.look.d, 9);
              path(c, line, d.look.a, 5);
              for (let i = 0; i < 6; i++) {
                const p = on(a, b, (i / 6 + s * 0.5) % 1);
                disc(c, p.x, p.y, 4.5, d.look.b);
              }
            } else if (tier === 3) {
              for (let i = 0; i < 30; i++) {
                const p = on(a, b, (i / 30 + Math.floor(s * 12) / 90) % 1);
                c.fillStyle = [d.look.a, d.look.b, '#ffffff'][i % 3]!;
                c.fillRect(Math.round(p.x / 6) * 6 - 4, Math.round(p.y / 6) * 6 - 4, 9, 9);
              }
            } else {
              lit(c, () => {
                path(c, line, `rgba(${rgb(d.look.a)},0.35)`, tier === 5 ? 26 : 18);
                path(c, line, `rgba(${rgb(d.look.a)},0.8)`, 8);
                path(c, line, '#ffffff', 2.5);
              });
              if (tier === 5) for (const way of [1, -1]) lit(c, () => path(c, line.map((p, i) => ({ x: p.x + Math.sin(i * 0.8 - s * 9) * 14 * way, y: p.y + Math.cos(i * 0.8 - s * 9) * 14 * way })), `rgba(${rgb(d.look.b)},0.8)`, 3));
              for (let i = 0; i < 8; i++) {
                const p = on(a, b, (i / 8 + s * 0.7) % 1);
                shine(c, p.x, p.y, 12, rgb(d.look.b), 0.9);
              }
            }
            icon(c, d.motif, tier, d.look, a.x, a.y, 26 + tier * 2, t, Math.sin(s * 4) * 0.2, d.seed);
            c.strokeStyle = tier === 1 ? '#1d2a6b' : d.look.b;
            c.lineWidth = 4;
            c.beginPath();
            c.arc(b.x, b.y, 20 + Math.sin(s * 8) * 4, 0, TAU);
            c.stroke();
          } else {
            const since = (t - fired) / 1000;
            if (since > (tier >= 4 ? 1.45 : 1.1)) {
              c.restore();
              return false;
            }
            const k = seg(since, 0, flight);
            if (k < 1) {
              const eased = k * k * (1.6 - 0.6 * k);
              const count = tier === 5 ? 3 : 1;
              for (let n = 0; n < count; n++) {
                const q = clamp(eased - n * 0.12);
                const p = on(a, b, q);
                if (tier >= 4) for (let i = 8; i > 0; i--) {
                  const back = on(a, b, clamp(q - i * 0.028));
                  shine(c, back.x, back.y, 26 - i * 2.2, rgb(n ? d.look.b : d.look.a), 0.55);
                }
                else if (tier >= 2) streak(c, on(a, b, clamp(q - 0.2)).x, on(a, b, clamp(q - 0.2)).y, p.x, p.y, 16, rgb(d.look.a), 0.8);
                icon(c, n === 1 ? d.other : d.motif, tier, d.look, p.x, p.y, 28 + tier * 3 - n * 6, t, d.lay === 2 ? 0 : since * 14, d.seed + n);
              }
            } else {
              const h = seg(since, flight, tier >= 4 ? 1.45 : 1.1);
              burst(c, b.x, b.y, 0.9 + tier * 0.08, h, d);
              c.globalAlpha = 1 - h;
              icon(c, d.motif, tier, d.look, b.x, b.y, (30 + tier * 4) * (1 + 0.4 * easeOut(h * 3)), t, 0, d.seed);
              c.globalAlpha = 1;
              const pop = easeOut(seg(h, 0, 0.25));
              if (pop > 0) words(c, d.slot.theme.shouts[(d.slot.n + 2) % 7]!, b.x, b.y - 58 - tier * 3, (20 + tier * 3) * (1.6 - 0.6 * pop) * (1 - seg(h, 0.75, 1)), tier === 1 ? '#1d2a6b' : d.look.a, tier === 1 ? '#f7f4ea' : d.look.d, FONT[tier]!);
            }
          }
          c.restore();
          return true;
        },
      };
    },
  };
}
