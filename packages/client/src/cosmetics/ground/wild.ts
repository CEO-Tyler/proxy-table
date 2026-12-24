import { easeOut, glow, rng } from '../fx.js';
import type { GroundCosmetic, Point, Rect } from '../types.js';
import { TAU, disc, onGround, overshoot, project, span, stage } from './common.js';

const END = 3300;
const STEPS = 22;
const BLOOMS = [
  ['#ff6fae', '#ffd1e4'],
  ['#ffffff', '#ffe27a'],
  ['#b77bff', '#e6d0ff'],
] as const;

function create(card: Rect) {
  const s = stage(card, 0x91ee);
  const { w } = s;
  const rand = rng(s.seed);

  // Vines wind outward and curl up tighter toward the tip.
  const vines = Array.from({ length: 10 }, (_, i) => {
    let a = (i / 10) * TAU + (rand() - 0.5) * 0.3;
    const curl = (rand() < 0.5 ? -1 : 1) * (0.7 + rand() * 0.5);
    let p: Point = { x: Math.cos(a) * w * 0.35, y: Math.sin(a) * w * 0.35 };
    const pts = [p];
    const len = w * (1.5 + rand() * 0.7);
    for (let j = 1; j <= STEPS; j++) {
      const f = j / STEPS;
      a += curl * f ** 3 * 0.62 + Math.sin(f * 9 + i) * 0.11;
      const step = (len / STEPS) * (1.15 - f * 0.55);
      p = { x: p.x + Math.cos(a) * step, y: p.y + Math.sin(a) * step };
      pts.push(p);
    }
    return { pts, delay: rand() * 160 };
  });

  const leaves = vines.flatMap((v) =>
    [5, 9, 13, 17].map((j, n) => {
      const a = v.pts[j - 1]!;
      const b = v.pts[j]!;
      return {
        at: b,
        angle: Math.atan2(b.y - a.y, b.x - a.x) + (n % 2 ? 1 : -1) * (0.9 + rand() * 0.4),
        len: w * (0.17 + rand() * 0.13),
        delay: v.delay + (j / STEPS) * 700,
        dark: rand() < 0.5,
      };
    }),
  );

  const flowers = vines.map((v, i) => {
    const j = i % 2 ? 11 : 15;
    return {
      at: v.pts[j]!,
      r: w * (i % 2 ? 0.14 + rand() * 0.04 : 0.19 + rand() * 0.06),
      kind: i % BLOOMS.length,
      turn: rand() * TAU,
      delay: v.delay + 480 + rand() * 350,
    };
  });
  flowers.sort((a, b) => a.at.y - b.at.y);

  const petals = Array.from({ length: 46 }, (_, i) => {
    const a = rand() * TAU;
    return {
      from: flowers[i % flowers.length]!,
      vx: Math.cos(a) * w * (0.2 + rand() * 0.7),
      up: w * (0.5 + rand() * 1.2),
      size: w * (0.035 + rand() * 0.035),
      phase: rand() * TAU,
      delay: rand() * 450,
    };
  });

  const pollen = Array.from({ length: 30 }, () => ({
    gx: (rand() - 0.5) * w * 3,
    gy: (rand() - 0.5) * w * 2.8,
    rise: w * (0.3 + rand() * 0.7),
    delay: 500 + rand() * 1400,
    phase: rand() * TAU,
  }));

  return {
    draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number): boolean {
      if (t >= END) return false;
      const fade = 1 - span(t, 2600, END);

      onGround(under, s, () => {
        const moss = under.createRadialGradient(0, 0, w * 0.2, 0, 0, w * 1.7);
        const g = easeOut(span(t, 0, 500));
        moss.addColorStop(0, `rgba(50,120,30,${0.6 * g * fade})`);
        moss.addColorStop(0.6, `rgba(30,90,30,${0.38 * g * fade})`);
        moss.addColorStop(1, 'rgba(20,70,25,0)');
        under.fillStyle = moss;
        disc(under, 0, 0, w * 1.7);

        under.globalAlpha = fade;
        under.lineCap = 'round';
        const grown = vines.map((v) => easeOut(span(t, v.delay, v.delay + 800)) * STEPS);
        for (const [extra, color, scale] of [[w * 0.022, '#10240b', 1], [0, '#3f7d24', 1], [0, '#9fd64f', 0.3]] as const) {
          under.strokeStyle = color;
          // Segments at the same distance share a width, so all vines go in one stroke.
          for (let j = 0; j < STEPS; j++) {
            under.lineWidth = w * 0.085 * (1 - (j / STEPS) * 0.82) * scale + extra;
            under.beginPath();
            vines.forEach((v, i) => {
              const k = Math.min(1, grown[i]! - j);
              if (k <= 0) return;
              const a = v.pts[j]!;
              const b = v.pts[j + 1]!;
              under.moveTo(a.x, a.y);
              under.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
            });
            under.stroke();
          }
        }
        for (const leaf of leaves) {
          const k = span(t, leaf.delay, leaf.delay + 300);
          if (k <= 0) continue;
          const len = leaf.len * overshoot(k);
          under.save();
          under.translate(leaf.at.x, leaf.at.y);
          under.rotate(leaf.angle);
          under.beginPath();
          under.moveTo(0, 0);
          under.quadraticCurveTo(len * 0.45, -len * 0.48, len, 0);
          under.quadraticCurveTo(len * 0.45, len * 0.48, 0, 0);
          under.fillStyle = leaf.dark ? '#2f7a2c' : '#5cb338';
          under.fill();
          under.strokeStyle = '#c4ee7a';
          under.lineWidth = Math.max(0.75, w * 0.008);
          under.beginPath();
          under.moveTo(0, 0);
          under.lineTo(len * 0.85, 0);
          under.stroke();
          under.restore();
        }
        under.globalCompositeOperation = 'lighter';
        glow(under, 0, 0, w * 1.6, '140,255,90', 0.45 * (1 - span(t, 100, 900)) * g);
        const ring = span(t, 0, 650);
        if (ring > 0 && ring < 1) {
          under.strokeStyle = `rgba(170,255,110,${(1 - ring) * 0.8})`;
          under.lineWidth = w * 0.1 * (1 - ring) + 1;
          under.beginPath();
          under.arc(0, 0, w * 1.9 * easeOut(ring), 0, TAU);
          under.stroke();
        }
      });

      under.save();
      under.globalAlpha = fade;
      for (const f of flowers) {
        const k = span(t, f.delay, f.delay + 450);
        if (k <= 0) continue;
        const p = project(s, f.at.x, f.at.y, w * 0.05);
        const open = overshoot(k);
        const [petal, heart] = BLOOMS[f.kind]!;
        under.save();
        under.translate(p.x, p.y);
        under.scale(1, 0.75);
        under.rotate(f.turn + (1 - easeOut(k)) * 2.5);
        for (const [count, size, color, offset] of [[6, 1, petal, 0], [5, 0.58, heart, 0.5]] as const) {
          under.fillStyle = color;
          under.strokeStyle = 'rgba(60,10,60,0.45)';
          under.lineWidth = Math.max(0.5, w * 0.006);
          for (let i = 0; i < count; i++) {
            under.save();
            under.rotate(((i + offset) / count) * TAU);
            const r = f.r * size * open;
            under.beginPath();
            under.moveTo(0, 0);
            under.bezierCurveTo(r * 0.3, -r * 0.7, r * 1.15, -r * 0.45, r, 0);
            under.bezierCurveTo(r * 1.15, r * 0.45, r * 0.3, r * 0.7, 0, 0);
            under.fill();
            under.stroke();
            under.restore();
          }
        }
        under.fillStyle = '#ffb524';
        disc(under, 0, 0, f.r * 0.22 * open);
        under.restore();
      }
      under.restore();

      over.save();
      for (const q of petals) {
        const age = (t - q.from.delay - 200 - q.delay) / 1000;
        if (age <= 0 || age >= 1.6) continue;
        const p = project(s, q.from.at.x, q.from.at.y);
        // Thrown up fast, then drifting down with a flutter.
        const x = p.x + q.vx * (1 - Math.exp(-age * 2)) + Math.sin(q.phase + age * 6) * w * 0.08;
        const y = p.y - q.up * (1 - Math.exp(-age * 3.5)) * 0.7 + w * 0.32 * age * age;
        over.save();
        over.translate(x, y);
        over.rotate(q.phase + age * 3);
        over.scale(1, Math.cos(q.phase + age * 9));
        over.globalAlpha = (1 - span(age, 1.0, 1.6)) * fade;
        over.fillStyle = BLOOMS[q.from.kind]![0];
        over.beginPath();
        over.ellipse(0, 0, q.size, q.size * 0.6, 0, 0, TAU);
        over.fill();
        over.restore();
      }
      over.globalCompositeOperation = 'lighter';
      for (const m of pollen) {
        const k = span(t, m.delay, m.delay + 1300);
        if (k <= 0 || k >= 1) continue;
        const p = project(s, m.gx + Math.sin(m.phase + k * 7) * w * 0.15, m.gy, m.rise * k);
        const a = Math.sin(k * Math.PI) * fade * (0.7 + 0.3 * Math.sin(m.phase + t / 90));
        over.fillStyle = `rgba(190,255,80,${0.25 * a})`;
        disc(over, p.x, p.y, w * 0.055);
        over.fillStyle = `rgba(250,255,190,${a})`;
        disc(over, p.x, p.y, w * 0.016);
      }
      over.restore();
      return true;
    },
  };
}

export const WILD: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-wildgrowth',
  name: 'Wildgrowth',
  rarity: 'common',
  blurb: 'Vines curl across the table and burst into bloom.',
  create,
};
