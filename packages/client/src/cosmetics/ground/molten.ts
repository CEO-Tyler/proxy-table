import { easeOut, glow, rng } from '../fx.js';
import type { GroundCosmetic, Point, Rect } from '../types.js';
import { TAU, disc, onGround, partialPath, polygon, project, span, stage } from './common.js';

const END = 3300;

interface Crack {
  pts: Point[];
  width: number;
  delay: number;
}

function create(card: Rect) {
  const s = stage(card, 0x10a7a);
  const { w } = s;
  const rand = rng(s.seed);

  const walk = (from: Point, angle: number, length: number, steps: number): Point[] => {
    const pts = [from];
    let p = from;
    for (let i = 0; i < steps; i++) {
      const a = angle + (rand() - 0.5) * 1.3;
      p = { x: p.x + (Math.cos(a) * length) / steps, y: p.y + (Math.sin(a) * length) / steps };
      pts.push(p);
    }
    return pts;
  };

  const cracks: Crack[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + (rand() - 0.5) * 0.4;
    const main = walk({ x: Math.cos(a) * w * 0.2, y: Math.sin(a) * w * 0.2 }, a, w * (1.2 + rand() * 0.55), 8);
    cracks.push({ pts: main, width: w * (0.05 + rand() * 0.035), delay: rand() * 70 });
    for (const at of [3, 5]) {
      const side = rand() < 0.5 ? -1 : 1;
      cracks.push({ pts: walk(main[at]!, a + side * (0.7 + rand() * 0.5), w * (0.3 + rand() * 0.35), 4), width: w * 0.025, delay: 60 + at * 35 });
    }
  }

  // Slabs of broken table pushed up between the cracks.
  const slabs = Array.from({ length: 9 }, (_, i) => {
    const a = ((i + 0.5) / 9) * TAU + (rand() - 0.5) * 0.2;
    const r = w * (0.82 + rand() * 0.3);
    const size = w * (0.14 + rand() * 0.11);
    const corners = Array.from({ length: 5 }, (_, k) => {
      const b = (k / 5) * TAU + rand() * 0.7;
      return { x: Math.cos(b) * size * (0.7 + rand() * 0.6), y: Math.sin(b) * size * (0.7 + rand() * 0.6) };
    });
    return { gx: Math.cos(a) * r, gy: Math.sin(a) * r, lift: w * (0.07 + rand() * 0.12), corners };
  });

  const vents = [cracks[0]!, cracks[9]!, cracks[15]!, cracks[21]!].map((c, i) => ({ at: c.pts[5]!, delay: 200 + i * 130 }));

  const rocks = Array.from({ length: 28 }, () => {
    const a = rand() * TAU;
    return {
      a,
      start: w * (0.5 + rand() * 0.4),
      speed: w * (0.3 + rand() * 1.0),
      up: w * (1.4 + rand() * 2.2),
      size: w * (0.025 + rand() * 0.055),
      spin: (rand() - 0.5) * 14,
      shape: Array.from({ length: 5 }, () => 0.6 + rand() * 0.7),
      delay: 180 + rand() * 280,
    };
  });

  const embers = Array.from({ length: 70 }, () => ({
    vent: Math.floor(rand() * vents.length),
    vx: (rand() - 0.5) * w * 0.9,
    vy: w * (0.6 + rand() * 1.7),
    life: 500 + rand() * 900,
    delay: rand() * 1300,
    phase: rand() * TAU,
  }));

  return {
    draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number): boolean {
      if (t >= END) return false;
      const fade = 1 - span(t, 2500, END);
      const heat = 1 - span(t, 600, 2800) * 0.75;
      const flicker = 0.88 + Math.sin(t / 47) * 0.07 + Math.sin(t / 113) * 0.05;

      onGround(under, s, () => {
        const scorch = under.createRadialGradient(0, 0, w * 0.2, 0, 0, w * 1.75);
        const grown = easeOut(span(t, 0, 300));
        scorch.addColorStop(0, `rgba(20,4,0,${0.85 * grown * fade})`);
        scorch.addColorStop(0.55, `rgba(30,6,0,${0.55 * grown * fade})`);
        scorch.addColorStop(1, 'rgba(30,6,0,0)');
        under.fillStyle = scorch;
        disc(under, 0, 0, w * 1.75);

        under.globalCompositeOperation = 'lighter';
        glow(under, 0, 0, w * 1.5, '255,70,0', 0.55 * heat * flicker * fade * grown);
        under.globalCompositeOperation = 'source-over';

        under.lineCap = 'round';
        under.lineJoin = 'round';
        // Dark lips, then the lava inside them from wide and red to thin and yellow.
        const passes: [number, string, boolean][] = [
          [2.3, `rgba(12,2,0,${0.95 * fade})`, false],
          [2.0, `rgba(255,45,0,${0.35 * heat * flicker * fade})`, true],
          [1.0, `rgba(255,${Math.round(60 + 80 * heat)},0,${fade})`, false],
          [0.36, `rgba(255,${Math.round(120 + 120 * heat)},${Math.round(130 * heat)},${heat * flicker * fade})`, true],
        ];
        for (const [mult, style, light] of passes) {
          under.globalCompositeOperation = light ? 'lighter' : 'source-over';
          under.strokeStyle = style;
          for (const c of cracks) {
            const k = easeOut(span(t, c.delay, c.delay + 330));
            if (k <= 0) continue;
            under.lineWidth = c.width * mult * 0.55;
            partialPath(under, c.pts, k);
            under.stroke();
            under.lineWidth = c.width * mult;
            partialPath(under, c.pts, k * 0.5);
            under.stroke();
          }
        }
        under.globalCompositeOperation = 'lighter';
        glow(under, 0, 0, w * 0.95, '255,190,60', 0.8 * (1 - span(t, 150, 900)) * grown);

        const ring = span(t, 120, 750);
        if (ring > 0 && ring < 1) {
          under.strokeStyle = `rgba(255,150,50,${(1 - ring) * 0.8})`;
          under.lineWidth = w * 0.16 * (1 - ring) + 1;
          under.beginPath();
          under.arc(0, 0, w * (0.4 + easeOut(ring) * 1.7), 0, TAU);
          under.stroke();
        }
      });

      under.save();
      under.globalAlpha = fade;
      for (const slab of slabs) {
        const rise = easeOut(span(t, 130, 330)) * (1 - 0.6 * span(t, 500, 1500));
        if (rise <= 0) continue;
        const z = slab.lift * rise;
        const base = slab.corners.map((c) => project(s, slab.gx + c.x, slab.gy + c.y));
        const top = base.map((p) => ({ x: p.x, y: p.y - z }));
        under.fillStyle = `rgb(${Math.round(120 * heat)},${Math.round(30 * heat)},4)`;
        for (let i = 0; i < base.length; i++) {
          const j = (i + 1) % base.length;
          polygon(under, [base[i]!, base[j]!, top[j]!, top[i]!]);
          under.fill();
        }
        polygon(under, top);
        under.fillStyle = '#24140f';
        under.fill();
        under.strokeStyle = `rgba(255,120,30,${0.8 * heat})`;
        under.lineWidth = Math.max(1, w * 0.012);
        under.stroke();
      }
      under.restore();

      over.save();
      over.globalCompositeOperation = 'lighter';
      for (const v of vents) {
        const k = span(t, v.delay, v.delay + 650);
        if (k <= 0 || k >= 1) continue;
        const power = Math.sin(k * Math.PI);
        const p = project(s, v.at.x, v.at.y);
        // A fountain of fire: stacked glows that narrow as they rise.
        for (let i = 0; i < 5; i++) {
          const h = (i / 5) * w * 1.5 * power;
          glow(over, p.x + Math.sin(t / 60 + i) * w * 0.03, p.y - h, w * (0.36 - i * 0.045) * power, i < 2 ? '255,190,70' : '255,80,10', 0.9 * power);
        }
      }
      for (const e of embers) {
        const age = t - e.delay - 200;
        if (age <= 0 || age >= e.life) continue;
        const k = age / e.life;
        const sec = age / 1000;
        const v = vents[e.vent]!.at;
        const p = project(s, v.x, v.y);
        const x = p.x + e.vx * sec + Math.sin(e.phase + sec * 7) * w * 0.05;
        const y = p.y - e.vy * sec + w * 0.55 * sec * sec;
        over.strokeStyle = `rgba(255,${Math.round(220 - 160 * k)},${Math.round(90 * (1 - k))},${(1 - k) * fade})`;
        over.lineWidth = Math.max(1, w * 0.022 * (1 - k * 0.6));
        over.beginPath();
        over.moveTo(x, y);
        over.lineTo(x - e.vx * 0.04, y + (e.vy - w * 1.1 * sec) * 0.04);
        over.stroke();
      }
      over.globalCompositeOperation = 'source-over';
      for (const r of rocks) {
        const sec = (t - r.delay) / 1000;
        if (sec <= 0) continue;
        const flight = r.up / (w * 2.6);
        const air = Math.min(sec, flight);
        const dist = r.start + r.speed * air;
        const z = Math.max(0, r.up * air - w * 2.6 * air * air);
        const p = project(s, Math.cos(r.a) * dist, Math.sin(r.a) * dist, z);
        const size = r.size * (1 + z / (w * 3));
        const pts = r.shape.map((m, i) => {
          const b = (i / 5) * TAU + r.spin * air;
          return { x: p.x + Math.cos(b) * size * m, y: p.y + Math.sin(b) * size * m };
        });
        over.globalAlpha = (1 - span(sec, flight + 0.5, flight + 1.1)) * fade;
        polygon(over, pts);
        over.fillStyle = '#2b1710';
        over.fill();
        over.strokeStyle = `rgb(255,${Math.round(60 + 110 * heat)},10)`;
        over.lineWidth = Math.max(1, size * 0.22);
        over.stroke();
      }
      over.restore();
      return true;
    },
  };
}

export const MOLTEN: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-molten-rift',
  name: 'Molten Rift',
  rarity: 'epic',
  blurb: 'The table splits open and spits fire.',
  create,
};
