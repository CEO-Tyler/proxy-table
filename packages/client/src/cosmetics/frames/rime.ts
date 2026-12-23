// Frozen rime: snow banked on the top edge, ice crystals bursting from the corners, frost creeping
// inward, icicles hanging below, and snow drifting past in a cold mist.
import { glow, rng } from '../fx.js';
import type { FrameCosmetic, FrameEffect, Rect } from '../types.js';
import { TAU, addSparkle, corners, edge, fillBand, frac, halo, strokeBox } from './common.js';

interface Crystal {
  x: number;
  y: number;
  angle: number;
  length: number;
  half: number;
}

function create(card: Rect): FrameEffect {
  const { x, y, width: w, height: h } = card;
  const u = w / 100;
  const radius = 5 * u;
  const random = rng(31);
  // Lengths and offsets below are in hundredths of the card width, in corner space.
  const cluster = (): Crystal[] =>
    [-2.85, -2.35, -1.85, 3.0, 2.55, 0.12, 1.45, 0.8].map((angle, i) => ({
      x: 2.5 + random() * 2,
      y: 2.5 + random() * 2,
      angle: angle + (random() - 0.5) * 0.25,
      length: i < 5 ? (i === 1 ? 19 : 9 + random() * 7) : 11 + random() * 7,
      half: 1.6 + random() * 1.5,
    }));
  const clusters = [cluster(), cluster(), cluster(), cluster()];
  const frost: [number, number, number, number][] = [];
  const branch = (bx: number, by: number, angle: number, length: number, depth: number): void => {
    const ex = bx + Math.cos(angle) * length;
    const ey = by + Math.sin(angle) * length;
    frost.push([bx, by, ex, ey]);
    if (depth === 0) return;
    for (const side of [-1, 1]) branch(bx + (ex - bx) * 0.55, by + (ey - by) * 0.55, angle + side * (0.7 + random() * 0.3), length * 0.5, depth - 1);
    branch(ex, ey, angle + (random() - 0.5) * 0.6, length * 0.55, depth - 1);
  };
  for (const angle of [0.1, 0.75, 1.45]) branch(3, 3, angle, 12, 2);
  const icicles = Array.from({ length: 13 }, (_, i) => ({ at: 0.07 + (i / 12) * 0.86 + (random() - 0.5) * 0.04, length: 4 + random() * random() * 16, half: 1.2 + random() * 1.3 }));
  const drifts = Array.from({ length: 15 }, (_, i) => ({ at: i / 14, height: 2 + random() * 3.5 }));
  const flakes = Array.from({ length: 34 }, () => ({ at: random(), phase: random(), speed: 0.6 + random() * 0.8, size: 0.6 + random() * 1.1 }));
  const rimeDots = Array.from({ length: 90 }, () => ({ s: random(), inset: random() * 8, size: 0.4 + random() * 0.9 }));

  const shard = (ctx: CanvasRenderingContext2D, c: Crystal): void => {
    const dx = Math.cos(c.angle);
    const dy = Math.sin(c.angle);
    const bx = c.x * u;
    const by = c.y * u;
    const half = c.half * u;
    const length = c.length * u;
    const tx = bx + dx * length;
    const ty = by + dy * length;
    const mx = bx + dx * length * 0.68;
    const my = by + dy * length * 0.68;
    // A lit face and a shaded one.
    for (const [side, color] of [[1, 'rgba(226,248,255,0.95)'], [-1, 'rgba(96,170,226,0.9)']] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - dy * half * side, by + dx * half * side);
      ctx.lineTo(mx - dy * half * side * 0.8, my + dx * half * side * 0.8);
      ctx.lineTo(tx, ty);
      ctx.closePath();
      ctx.fill();
    }
  };

  const snow = (ctx: CanvasRenderingContext2D, s: number, from: number, to: number): void => {
    ctx.fillStyle = '#eef8ff';
    for (let i = from; i < to; i++) {
      const f = flakes[i]!;
      const life = frac(f.phase + s * 0.11 * f.speed);
      const px = x - 20 * u + f.at * (w + 40 * u) + Math.sin(life * TAU * 2 + f.phase * 12) * 6 * u;
      const py = y - 26 * u + life * (h + 52 * u);
      ctx.globalAlpha = Math.min(1, Math.sin(life * Math.PI) * 2) * 0.85;
      ctx.beginPath();
      ctx.arc(px, py, f.size * u, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  return {
    draw(under, over, t) {
      const s = t / 1000;

      under.save();
      under.globalCompositeOperation = 'lighter';
      halo(under, card, '110,200,255', 11 * u, 0.05 + 0.012 * Math.sin(s));
      for (let i = 0; i < 7; i++) {
        // Cold mist rolling along the foot of the card.
        const along = frac(i / 7 + s * 0.035);
        const px = x + along * w;
        const py = y + h - 4 * u + Math.sin(s * 0.8 + i * 2) * 3 * u;
        glow(under, px, py, 24 * u, '170,220,255', 0.3 * Math.sin(along * Math.PI));
      }
      snow(under, s, 0, 26);
      under.restore();

      over.save();
      over.lineJoin = 'round';
      over.lineCap = 'round';
      over.fillStyle = 'rgba(150,212,255,0.32)';
      fillBand(over, card, u, 5 * u, radius);
      over.strokeStyle = 'rgba(232,250,255,0.9)';
      over.lineWidth = Math.max(0.6, 0.8 * u);
      strokeBox(over, card, u, radius + u);
      over.strokeStyle = 'rgba(160,220,255,0.55)';
      over.lineWidth = Math.max(0.4, 0.4 * u);
      strokeBox(over, card, -5 * u, 1.5 * u);
      over.fillStyle = 'rgba(240,252,255,0.75)';
      for (const d of rimeDots) {
        const p = edge(card, d.s, d.inset * d.inset * 0.1 * u);
        over.fillRect(p.x, p.y, d.size * u, d.size * u);
      }

      // Icicles, each with a bright side.
      for (const ice of icicles) {
        const px = x + ice.at * w;
        const top = y + h - 0.5 * u;
        over.fillStyle = 'rgba(150,205,245,0.85)';
        over.beginPath();
        over.moveTo(px - ice.half * u, top);
        over.lineTo(px + ice.half * u, top);
        over.lineTo(px, top + ice.length * u);
        over.closePath();
        over.fill();
        over.fillStyle = 'rgba(240,252,255,0.9)';
        over.beginPath();
        over.moveTo(px - ice.half * u, top);
        over.lineTo(px - ice.half * u * 0.3, top);
        over.lineTo(px, top + ice.length * u);
        over.closePath();
        over.fill();
      }

      corners(over, card, (corner) => {
        over.strokeStyle = 'rgba(214,242,255,0.7)';
        over.lineWidth = Math.max(0.4, 0.45 * u);
        over.beginPath();
        const reach = corner < 2 ? u * 0.65 : u;
        for (const [ax, ay, bx, by] of frost) {
          over.moveTo(ax * reach, ay * reach);
          over.lineTo(bx * reach, by * reach);
        }
        over.stroke();
        // The crystals that point inward are cut short at the top, clear of the name and the cost.
        clusters[corner]!.forEach((c, i) => shard(over, corner < 2 && i >= 5 ? { ...c, length: c.length * 0.45 } : c));
      });

      // Snow banked along the top.
      over.fillStyle = '#f2faff';
      over.beginPath();
      over.moveTo(x, y + 2 * u);
      over.lineTo(x, y - u);
      for (let i = 1; i < drifts.length; i++) {
        const a = drifts[i - 1]!;
        const b = drifts[i]!;
        over.quadraticCurveTo(x + ((a.at + b.at) / 2) * w, y - (a.height + b.height) * 0.9 * u, x + b.at * w, y - u);
      }
      over.lineTo(x + w, y + 2 * u);
      for (let i = drifts.length - 2; i >= 0; i--) {
        const a = drifts[i]!;
        over.quadraticCurveTo(x + (a.at + 0.035) * w, y + (1 + a.height * 0.9) * u, x + a.at * w, y + 2 * u);
      }
      over.closePath();
      over.fill();

      snow(over, s, 26, 34);
      over.globalCompositeOperation = 'lighter';
      over.fillStyle = '#ffffff';
      over.beginPath();
      for (let i = 0; i < 9; i++) {
        const turn = s * 0.5 + i * 0.618;
        const blink = Math.max(0, Math.sin(frac(turn) * Math.PI)) ** 8;
        const p = edge(card, frac(i * 0.37 + Math.floor(turn) * 0.29), 1.5 * u);
        addSparkle(over, p.x, p.y, blink * 7 * u);
      }
      over.fill();
      over.restore();
    },
  };
}

export const rime: FrameCosmetic = {
  kind: 'frame',
  id: 'frame-frozen-rime',
  name: 'Frozen Rime',
  rarity: 'rare',
  blurb: 'Ice bursts from the corners while snow drifts past and icicles gather.',
  create,
};
