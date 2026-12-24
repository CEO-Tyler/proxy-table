// Hellfire: a rim of charred obsidian split by molten cracks, horned at the top, with flames licking
// up from behind the card and embers torn off them.
import { rng } from '../fx.js';
import type { FrameCosmetic, FrameEffect, Rect } from '../types.js';
import { TAU, corners, edge, frac, halo, addBox } from './common.js';

function create(card: Rect): FrameEffect {
  const { x, y, width: w, height: h } = card;
  const u = w / 100;
  const random = rng(66);
  const flames = Array.from({ length: 46 }, (_, i) => ({ s: (i + random() * 0.6) / 46, phase: random() * TAU, rate: 0.8 + random() * 0.6, size: 0.6 + random() * 0.4 }));
  // The jagged inner edge of the rim: alternately deep and shallow.
  const teeth = Array.from({ length: 64 }, (_, i) => ({ s: i / 64, depth: i % 2 === 0 ? 3 + random() * 1.5 : 5.5 + random() * 3 }));
  const cracks = Array.from({ length: 18 }, (_, i) => {
    const s = (i + random() * 0.7) / 18;
    return { phase: random() * TAU, points: [0, 1, 2, 3].map((k) => ({ s: s + k * 0.009 + random() * 0.004, depth: 0.5 + random() * 5 })) };
  });
  const embers = Array.from({ length: 22 }, () => ({ at: random(), phase: random(), speed: 0.7 + random() * 0.8, drift: random() * 2 - 1, size: 0.7 + random() }));

  /** All the tongues of one layer as a single path. */
  const tongues = (ctx: CanvasRenderingContext2D, s: number, length: number, breadth: number, color: string): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const f of flames) {
      const p = edge(card, f.s, 3 * u);
      const flick = 0.72 + 0.2 * Math.sin(s * 7.3 * f.rate + f.phase) + 0.14 * Math.sin(s * 13.1 * f.rate + f.phase * 2.3);
      // Fire rises: tall on top, leaning upward on the sides, short and stubby underneath.
      const dx = p.nx * 0.8;
      const dy = p.ny < 0 ? -1 : p.ny > 0 ? 0.45 : -0.85;
      const n = Math.hypot(dx, dy);
      const ax = dx / n;
      const ay = dy / n;
      const reach = (p.ny < 0 ? 27 : p.ny > 0 ? 14 : 21) * length * f.size * flick * u;
      const half = breadth * (0.75 + f.size * 0.4) * u;
      const sway = Math.sin(s * 5 * f.rate + f.phase) * 4.5 * length * u;
      const tipX = p.x + ax * reach - ay * sway;
      const tipY = p.y + ay * reach + ax * sway * 0.4;
      ctx.moveTo(p.x - ay * half, p.y + ax * half);
      ctx.bezierCurveTo(p.x - ay * half + ax * reach * 0.45, p.y + ax * half + ay * reach * 0.45, tipX - ax * reach * 0.3 + ay * sway * 0.6, tipY - ay * reach * 0.3, tipX, tipY);
      ctx.bezierCurveTo(tipX - ax * reach * 0.25, tipY - ay * reach * 0.25 + half * 0.4, p.x + ay * half + ax * reach * 0.4, p.y - ax * half + ay * reach * 0.4, p.x + ay * half, p.y - ax * half);
      ctx.closePath();
    }
    ctx.fill();
  };

  return {
    draw(under, over, t) {
      const s = t / 1000;
      const pulse = 0.5 + 0.5 * Math.sin(s * 2.4);

      under.save();
      under.globalCompositeOperation = 'lighter';
      halo(under, card, '255,50,10', 14 * u, 0.06 + 0.025 * pulse);
      tongues(under, s, 1, 6.5, 'rgba(170,16,6,0.75)');
      tongues(under, s + 0.37, 0.7, 4.8, 'rgba(255,90,8,0.6)');
      tongues(under, s + 0.81, 0.42, 3.2, 'rgba(255,200,60,0.65)');
      for (const e of embers) {
        const life = frac(e.phase + s * 0.45 * e.speed);
        const px = x + e.at * w + (e.drift * 14 + Math.sin(life * 9 + e.phase * 20) * 4) * u * life;
        // Born low on the card, gone above its top.
        const py = y + h * (0.25 + 0.6 * frac(e.at * 7.7)) - life * (h * 0.25 + h * 0.6 * frac(e.at * 7.7) + 22 * u);
        const side = e.drift < 0 ? x - (2 + 16 * life * -e.drift) * u : x + w + (2 + 16 * life * e.drift) * u;
        const outside = frac(e.phase * 5) < 0.65;
        under.globalAlpha = (1 - life) * Math.min(1, life * 8);
        under.fillStyle = life < 0.45 ? '#ffd766' : '#ff5a1c';
        const size = e.size * (1.9 - life) * u;
        under.fillRect((outside ? side : Math.max(x - 24 * u, Math.min(x + w + 24 * u, px))) - size / 2, py - size / 2, size, size);
      }
      under.restore();

      over.save();
      over.lineJoin = 'round';
      over.lineCap = 'round';
      over.fillStyle = '#150705';
      over.beginPath();
      addBox(over, card, 0.8 * u, 5 * u);
      teeth.forEach((tooth, i) => {
        const p = edge(card, tooth.s, tooth.depth * u);
        if (i === 0) over.moveTo(p.x, p.y);
        else over.lineTo(p.x, p.y);
      });
      over.closePath();
      over.fill('evenodd');
      // The heat under the broken inner edge.
      over.strokeStyle = `rgba(255,96,20,${0.55 + 0.35 * pulse})`;
      over.lineWidth = Math.max(0.6, 0.7 * u);
      over.beginPath();
      teeth.forEach((tooth, i) => {
        const p = edge(card, tooth.s, tooth.depth * u);
        if (i === 0) over.moveTo(p.x, p.y);
        else over.lineTo(p.x, p.y);
      });
      over.closePath();
      over.stroke();

      over.globalCompositeOperation = 'lighter';
      for (const crack of cracks) {
        const heat = 0.5 + 0.5 * Math.sin(s * 3 + crack.phase);
        over.beginPath();
        crack.points.forEach((point, i) => {
          const p = edge(card, point.s, point.depth * u);
          if (i === 0) over.moveTo(p.x, p.y);
          else over.lineTo(p.x, p.y);
        });
        over.strokeStyle = `rgba(255,70,8,${0.25 + 0.4 * heat})`;
        over.lineWidth = 2.4 * u;
        over.stroke();
        over.strokeStyle = `rgba(255,214,110,${0.4 + 0.6 * heat})`;
        over.lineWidth = Math.max(0.5, 0.7 * u);
        over.stroke();
      }
      over.globalCompositeOperation = 'source-over';
      corners(over, card, (corner) => {
        const top = corner < 2;
        const k = (top ? 1 : 0.6) * u;
        over.fillStyle = '#1d0a07';
        over.strokeStyle = `rgba(255,110,30,${0.6 + 0.3 * pulse})`;
        over.lineWidth = Math.max(0.6, 0.8 * u);
        over.beginPath();
        // A horn that sweeps up and out from the corner.
        over.moveTo(14 * k, 1 * k);
        over.bezierCurveTo(5 * k, -1 * k, -5 * k, -6 * k, -9 * k, -17 * k);
        over.bezierCurveTo(-13 * k, -6 * k, -9 * k, 7 * k, 1 * k, 15 * k);
        over.quadraticCurveTo(2 * k, 6 * k, 14 * k, 1 * k);
        over.closePath();
        over.fill();
        over.stroke();
        over.strokeStyle = 'rgba(255,190,90,0.7)';
        over.beginPath();
        over.moveTo(5 * k, 4 * k);
        over.quadraticCurveTo(-4 * k, 0, -7 * k, -10 * k);
        over.stroke();
      });
      over.restore();
    },
  };
}

export const hellfire: FrameCosmetic = {
  kind: 'frame',
  id: 'frame-hellfire',
  name: 'Hellfire Crown',
  rarity: 'epic',
  blurb: 'Obsidian horns, molten cracks and a blaze that will not go out.',
  create,
};
