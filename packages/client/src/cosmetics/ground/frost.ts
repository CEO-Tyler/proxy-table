import { easeOut, glow, rng } from '../fx.js';
import type { GroundCosmetic, Point, Rect } from '../types.js';
import { TAU, disc, onGround, overshoot, partialPath, polygon, project, span, stage } from './common.js';

const END = 3400;
const SHATTER = 2500;

function create(card: Rect) {
  const s = stage(card, 0xf2057);
  const { w } = s;
  const rand = rng(s.seed);

  const line = (x: number, y: number, a: number, len: number): Point[] => [
    { x, y },
    { x: x + Math.cos(a) * len, y: y + Math.sin(a) * len },
  ];
  // Snowflake dendrites: straight arms with side needles at sixty degrees.
  const needles: { pts: Point[]; from: number; width: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + (rand() - 0.5) * 0.15;
    const len = w * (i % 2 ? 1.2 : 1.7) * (0.85 + rand() * 0.2);
    needles.push({ pts: line(0, 0, a, len), from: 0, width: w * 0.022 });
    for (let j = 2; j <= 7; j++) {
      const f = j / 8;
      const side = len * 0.26 * (1 - f * 0.6) * (0.7 + rand() * 0.6);
      for (const dir of [-1, 1]) {
        const x = Math.cos(a) * len * f;
        const y = Math.sin(a) * len * f;
        needles.push({ pts: line(x, y, a + (dir * Math.PI) / 3, side), from: f * 480, width: w * 0.011 });
      }
    }
  }

  const sheet = Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * TAU;
    const r = w * (i % 2 ? 1.0 + rand() * 0.2 : 1.3 + rand() * 0.3);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });

  // Clusters of standing crystals around the card; the ones in front stay short.
  const crystals: { gx: number; gy: number; height: number; width: number; lean: number; delay: number }[] = [];
  for (let c = 0; c < 9; c++) {
    const a = (c / 9) * TAU + 0.35 + (rand() - 0.5) * 0.3;
    const gx = Math.cos(a) * w * 1.03;
    const gy = Math.sin(a) * w * 1.15;
    const tall = gy > w * 0.3 ? 0.55 : 1;
    for (let i = 0; i < 3; i++) {
      crystals.push({
        gx: gx + (i - 1) * w * 0.13 + (rand() - 0.5) * w * 0.05,
        gy: gy + (rand() - 0.5) * w * 0.14,
        height: w * (i === 1 ? 0.55 + rand() * 0.3 : 0.22 + rand() * 0.2) * tall,
        width: w * (0.07 + rand() * 0.05),
        lean: (i - 1) * 0.4 + Math.cos(a) * 0.35,
        delay: 260 + c * 28 + i * 45,
      });
    }
  }
  crystals.sort((a, b) => a.gy - b.gy);

  const shards = Array.from({ length: 54 }, (_, i) => {
    const from = crystals[i % crystals.length]!;
    return {
      from,
      vx: (from.gx / w) * (0.3 + rand() * 0.7) * w + (rand() - 0.5) * w * 0.5,
      vy: w * (0.2 + rand() * 1.3),
      size: w * (0.03 + rand() * 0.06),
      angle: rand() * TAU,
      spin: (rand() - 0.5) * 16,
      z: rand(),
    };
  });

  const flakes = Array.from({ length: 36 }, () => ({
    gx: (rand() - 0.5) * w * 3,
    gy: (rand() - 0.5) * w * 2.6,
    z: w * (0.3 + rand() * 1.1),
    size: w * (0.01 + rand() * 0.018),
    phase: rand() * TAU,
    delay: rand() * 900,
  }));

  const glints = Array.from({ length: 12 }, () => ({
    crystal: crystals[Math.floor(rand() * crystals.length)]!,
    at: 600 + rand() * 1700,
  }));

  return {
    draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number): boolean {
      if (t >= END) return false;
      const fade = 1 - span(t, 2700, END);

      onGround(under, s, () => {
        const grow = easeOut(span(t, 0, 620));
        const ice = under.createRadialGradient(0, 0, 0, 0, 0, w * 1.6);
        ice.addColorStop(0, `rgba(210,245,255,${0.5 * fade})`);
        ice.addColorStop(0.6, `rgba(80,160,220,${0.34 * fade})`);
        ice.addColorStop(1, `rgba(150,215,255,${0.14 * fade})`);
        under.fillStyle = ice;
        polygon(under, sheet.map((p) => ({ x: p.x * grow, y: p.y * grow })));
        under.fill();
        under.strokeStyle = `rgba(200,240,255,${0.65 * fade})`;
        under.lineWidth = Math.max(1, w * 0.012);
        under.stroke();

        under.globalCompositeOperation = 'lighter';
        under.lineCap = 'round';
        for (const n of needles) {
          const k = easeOut(span(t, n.from, n.from + 420));
          if (k <= 0) continue;
          partialPath(under, n.pts, k);
          under.strokeStyle = `rgba(90,180,255,${0.25 * fade})`;
          under.lineWidth = n.width * 3;
          under.stroke();
          under.strokeStyle = `rgba(225,250,255,${0.85 * fade})`;
          under.lineWidth = n.width;
          under.stroke();
        }
        glow(under, 0, 0, w * 1.4, '120,200,255', 0.5 * (1 - span(t, 100, 1100)));
        const ring = span(t, 0, 700);
        if (ring > 0 && ring < 1) {
          under.strokeStyle = `rgba(220,250,255,${1 - ring})`;
          under.lineWidth = w * 0.08 * (1 - ring) + 1;
          under.beginPath();
          under.arc(0, 0, w * 2 * easeOut(ring), 0, TAU);
          under.stroke();
        }
      });

      if (t < SHATTER) {
        for (const c of crystals) {
          const k = span(t, c.delay, c.delay + 320);
          if (k <= 0) continue;
          // Crystals whose base is below the card are painted over it.
          const ctx = c.gy > w * 0.95 ? over : under;
          const h = c.height * overshoot(k);
          const p = project(s, c.gx, c.gy);
          const tip = { x: p.x + c.lean * h * 0.6, y: p.y - h };
          const l = { x: p.x - c.width, y: p.y };
          const r = { x: p.x + c.width, y: p.y };
          const front = { x: p.x, y: p.y + c.width * 0.55 };
          const ls = { x: l.x + (tip.x - p.x) * 0.7, y: p.y - h * 0.68 };
          const rs = { x: r.x + (tip.x - p.x) * 0.7, y: p.y - h * 0.74 };
          const mid = { x: front.x + (tip.x - p.x) * 0.68, y: p.y - h * 0.62 };
          ctx.save();
          polygon(ctx, [l, ls, tip, mid, front]);
          ctx.fillStyle = 'rgba(160,220,250,0.9)';
          ctx.fill();
          polygon(ctx, [front, mid, tip, rs, r]);
          ctx.fillStyle = 'rgba(50,115,180,0.9)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(235,253,255,0.9)';
          ctx.lineWidth = Math.max(0.75, w * 0.007);
          ctx.beginPath();
          ctx.moveTo(front.x, front.y);
          ctx.lineTo(mid.x, mid.y);
          ctx.lineTo(tip.x, tip.y);
          ctx.lineTo(ls.x, ls.y);
          ctx.lineTo(l.x, l.y);
          ctx.moveTo(tip.x, tip.y);
          ctx.lineTo(rs.x, rs.y);
          ctx.lineTo(r.x, r.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      over.save();
      if (t >= SHATTER) {
        const sec = (t - SHATTER) / 1000;
        for (const sh of shards) {
          const p = project(s, sh.from.gx, sh.from.gy, sh.from.height * sh.z);
          const x = p.x + sh.vx * sec;
          const y = p.y - sh.vy * sec + w * 2 * sec * sec;
          const a = sh.angle + sh.spin * sec;
          polygon(over, [
            { x: x + Math.cos(a) * sh.size * 1.6, y: y + Math.sin(a) * sh.size * 1.6 },
            { x: x + Math.cos(a + 2.4) * sh.size, y: y + Math.sin(a + 2.4) * sh.size },
            { x: x + Math.cos(a - 2.4) * sh.size * 0.7, y: y + Math.sin(a - 2.4) * sh.size * 0.7 },
          ]);
          over.fillStyle = `rgba(185,232,255,${0.95 * (1 - span(t, SHATTER + 200, END))})`;
          over.fill();
        }
      }
      over.globalCompositeOperation = 'lighter';
      for (const f of flakes) {
        const age = t - f.delay;
        if (age <= 0) continue;
        const p = project(s, f.gx + Math.sin(f.phase + age / 380) * w * 0.12, f.gy, Math.max(0, f.z - (age / 1000) * w * 0.3));
        over.fillStyle = `rgba(220,245,255,${0.85 * span(age, 0, 300) * fade})`;
        disc(over, p.x, p.y, f.size);
      }
      for (const g of glints) {
        const k = span(t, g.at, g.at + 380);
        if (k <= 0 || k >= 1) continue;
        const c = g.crystal;
        const p = project(s, c.gx, c.gy);
        const x = p.x + c.lean * c.height * 0.6;
        const y = p.y - c.height;
        const r = w * 0.17 * Math.sin(k * Math.PI);
        glow(over, x, y, r * 0.7, '180,230,255', 0.9);
        over.fillStyle = 'rgba(255,255,255,0.95)';
        const n = r * 0.1;
        polygon(over, [
          { x, y: y - r }, { x: x + n, y: y - n }, { x: x + r, y }, { x: x + n, y: y + n },
          { x, y: y + r }, { x: x - n, y: y + n }, { x: x - r, y }, { x: x - n, y: y - n },
        ]);
        over.fill();
      }
      const burst = span(t, SHATTER, SHATTER + 300);
      if (burst > 0 && burst < 1) glow(over, s.cx, s.cy, w * 1.8, '130,200,255', 0.3 * (1 - burst));
      over.restore();
      return true;
    },
  };
}

export const FROST: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-permafrost',
  name: 'Permafrost Bloom',
  rarity: 'rare',
  blurb: 'Ice races out, rises in crystals, then shatters.',
  create,
};
