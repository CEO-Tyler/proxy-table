// Gilded filigree: a carved double rail in gold, scrollwork at the corners, a crest set with a ruby,
// and a glint that runs round the metal. Gold dust drifts up around it.
import { rng } from '../fx.js';
import type { FrameCosmetic, FrameEffect, Rect } from '../types.js';
import { TAU, addSparkle, corners, edge, fillBand, frac, halo, strokeBox } from './common.js';

/** The curls of one corner, in hundredths of the card width: start, then bezier triples. */
const SCROLLS: readonly (readonly number[])[] = [
  [3, 24, 3, 12, 6, 6, 12, 3.5, 17, 1.5, 24, 2, 24, 7, 24, 11, 18, 11, 18, 7.5],
  [3.5, 24, 8, 21, 11, 17, 9, 14, 7, 12, 4.5, 15, 7, 16.5],
  [2, 13, -2, 6, -1, -1, 6, -2, 9, -2.5, 13, 0, 14, 2],
  [6, 6, 10, 7, 13, 10, 12, 13.5, 10, 16, 8, 12.5, 10.5, 11.5],
];

function create(card: Rect): FrameEffect {
  const { x, y, width: w, height: h } = card;
  const u = w / 100;
  const radius = 5 * u;
  const random = rng(11);
  const motes = Array.from({ length: 20 }, () => ({ s: random(), phase: random(), speed: 0.6 + random() * 0.7, out: 3 + random() * 17, size: 0.6 + random() }));

  const gold = (ctx: CanvasRenderingContext2D): CanvasGradient => {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    const stops = ['#fff0b0', '#c8922e', '#6e4712', '#e9bd55', '#fff6cc', '#b07c22', '#5c3a0e', '#d9a640', '#ffe9a0'];
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  };

  const scrolls = (ctx: CanvasRenderingContext2D): void => {
    ctx.beginPath();
    for (const p of SCROLLS) {
      ctx.moveTo(p[0]! * u, p[1]! * u);
      for (let i = 2; i < p.length; i += 6) {
        ctx.bezierCurveTo(p[i]! * u, p[i + 1]! * u, p[i + 2]! * u, p[i + 3]! * u, p[i + 4]! * u, p[i + 5]! * u);
      }
    }
    ctx.stroke();
  };

  /** A boss: a fan of petals round a stone, centred on the middle of an edge. */
  const crest = (ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, metal: CanvasGradient, stone: string): void => {
    ctx.fillStyle = metal;
    ctx.strokeStyle = '#2b1b05';
    ctx.lineWidth = Math.max(0.6, 0.6 * u);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.7);
      ctx.bezierCurveTo(cx + side * size * 1.1, cy - size * 1.5, cx + side * size * 1.3, cy - size * 0.1, cx + side * size * 2.6, cy);
      ctx.bezierCurveTo(cx + side * size * 1.4, cy + size * 0.2, cx + side * size, cy + size * 1.1, cx, cy + size * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.85, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.65);
    ctx.lineTo(cx + size * 0.5, cy);
    ctx.lineTo(cx, cy + size * 0.65);
    ctx.lineTo(cx - size * 0.5, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(cx - size * 0.15, cy - size * 0.2, size * 0.13, 0, TAU);
    ctx.fill();
  };

  return {
    draw(under, over, t) {
      const s = t / 1000;

      under.save();
      under.globalCompositeOperation = 'lighter';
      halo(under, card, '255,184,60', 13 * u, 0.045 + 0.015 * Math.sin(s * 1.6));
      under.fillStyle = '#ffdf8a';
      for (const m of motes) {
        const life = frac(m.phase + s * 0.16 * m.speed);
        const p = edge(card, m.s);
        const px = p.x + p.nx * m.out * u + Math.sin(life * TAU + m.phase * 9) * 2.5 * u;
        const py = p.y + p.ny * m.out * u + (0.5 - life) * 12 * u;
        under.globalAlpha = Math.sin(life * Math.PI) * 0.85;
        under.beginPath();
        addSparkle(under, px, py, m.size * 1.9 * u);
        under.fill();
      }
      under.restore();

      over.save();
      over.lineCap = 'round';
      over.lineJoin = 'round';
      const metal = gold(over);
      // The carved rails on a dark bed.
      over.fillStyle = 'rgba(28,16,4,0.92)';
      fillBand(over, card, 2 * u, 6.2 * u, radius);
      over.fillStyle = metal;
      fillBand(over, card, 1.6 * u, 1.9 * u, radius);
      fillBand(over, card, -4.4 * u, 5.6 * u, radius);
      // Beading between them.
      const beads = 76;
      over.beginPath();
      for (let i = 0; i < beads; i++) {
        const p = edge(card, i / beads, 3.15 * u);
        over.moveTo(p.x + 0.9 * u, p.y);
        over.arc(p.x, p.y, 0.9 * u, 0, TAU);
      }
      over.fill();

      corners(over, card, (corner) => {
        // Smaller at the top, clear of the name and the cost.
        if (corner < 2) over.scale(0.78, 0.78);
        over.strokeStyle = '#2b1b05';
        over.lineWidth = Math.max(1.4, 3 * u);
        scrolls(over);
        over.strokeStyle = metal;
        over.lineWidth = Math.max(0.8, 1.6 * u);
        scrolls(over);
        over.fillStyle = metal;
        over.beginPath();
        over.arc(4 * u, 4 * u, 3.4 * u, 0, TAU);
        over.fill();
        over.fillStyle = '#7c1230';
        over.beginPath();
        over.arc(4 * u, 4 * u, 1.7 * u, 0, TAU);
        over.fill();
      });
      crest(over, x + w / 2, y + 1.2 * u, 5.4 * u, metal, '#c41436');
      crest(over, x + w / 2, y + h - 1.2 * u, 3.8 * u, metal, '#1f6fd0');
      crest(over, x + 1.8 * u, y + h / 2, 2.6 * u, metal, '#c41436');
      crest(over, x + w - 1.8 * u, y + h / 2, 2.6 * u, metal, '#c41436');

      // Two glints chasing each other round the rail, each a tapering tail and a star.
      over.globalCompositeOperation = 'lighter';
      for (const offset of [0, 0.5]) {
        const head = frac(s * 0.17 + offset);
        over.strokeStyle = 'rgba(255,244,200,0.16)';
        for (let k = 1; k <= 5; k++) {
          over.lineWidth = (4.4 - k * 0.6) * u;
          over.beginPath();
          for (let i = 0; i <= 8; i++) {
            const p = edge(card, head - (k * 0.028 * i) / 8, 0.4 * u);
            if (i === 0) over.moveTo(p.x, p.y);
            else over.lineTo(p.x, p.y);
          }
          over.stroke();
        }
        const p = edge(card, head, 0.4 * u);
        over.fillStyle = '#fff8dc';
        over.beginPath();
        addSparkle(over, p.x, p.y, (6 + 1.5 * Math.sin(s * 9)) * u);
        over.fill();
      }
      // The top stone catches the light now and then.
      const flash = Math.max(0, Math.sin(s * 1.9)) ** 12;
      over.fillStyle = `rgba(255,235,240,${flash})`;
      over.beginPath();
      addSparkle(over, x + w / 2 - u, y, 9 * u * flash);
      over.fill();
      over.strokeStyle = 'rgba(255,230,150,0.35)';
      over.lineWidth = Math.max(0.5, 0.35 * u);
      strokeBox(over, card, -6.4 * u, 2 * u);
      over.restore();
    },
  };
}

export const gilded: FrameCosmetic = {
  kind: 'frame',
  id: 'frame-gilded-filigree',
  name: 'Gilded Filigree',
  rarity: 'rare',
  blurb: 'Carved gold scrollwork, a ruby crest and a glint that never stops running.',
  create,
};
