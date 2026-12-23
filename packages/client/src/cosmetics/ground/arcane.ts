import { clamp, easeInOut, easeOut, glow, rng } from '../fx.js';
import type { GroundCosmetic, Point, Rect } from '../types.js';
import { TAU, disc, onGround, polygon, project, span, stage } from './common.js';

const END = 3200;
const CAST = 1350;

function create(card: Rect) {
  const s = stage(card, 0xa2ca);
  const { w } = s;
  const rand = rng(s.seed);

  // Each rune is a few strokes between points of a 3 by 4 lattice, one unit tall.
  const glyph = (): [Point, Point][] => {
    const node = () => ({ x: (Math.floor(rand() * 3) - 1) * 0.3, y: (Math.floor(rand() * 4) - 1.5) / 3 });
    const strokes: [Point, Point][] = [[{ x: 0, y: -0.5 }, { x: 0, y: 0.5 }]];
    let last = node();
    for (let i = 0; i < 3; i++) {
      const next = node();
      strokes.push([last, next]);
      last = next;
    }
    return strokes;
  };
  const runes = Array.from({ length: 18 }, glyph);

  const motes = Array.from({ length: 46 }, () => ({
    a: rand() * TAU,
    r: w * (0.75 + rand() * 0.75),
    rise: w * (0.5 + rand() * 1.3),
    delay: CAST - 250 + rand() * 700,
    life: 600 + rand() * 600,
    size: w * (0.012 + rand() * 0.018),
  }));

  const strokeRune = (ctx: CanvasRenderingContext2D, i: number, size: number): void => {
    ctx.beginPath();
    for (const [a, b] of runes[i]!) {
      ctx.moveTo(a.x * size, a.y * size);
      ctx.lineTo(b.x * size, b.y * size);
    }
    ctx.stroke();
  };

  return {
    draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number): boolean {
      if (t >= END) return false;
      const fade = 1 - span(t, 2400, END);
      const cast = span(t, CAST, CAST + 120) * (1 - span(t, CAST + 150, CAST + 800));
      // The circle turns slowly while drawn and spins up as it casts.
      const turn = t / 2400 + easeInOut(span(t, CAST - 200, CAST + 700)) * 0.9;

      onGround(under, s, () => {
        const shade = under.createRadialGradient(0, 0, 0, 0, 0, w * 1.7);
        shade.addColorStop(0, `rgba(30,18,2,${0.7 * fade * span(t, 0, 300)})`);
        shade.addColorStop(1, 'rgba(30,18,2,0)');
        under.fillStyle = shade;
        disc(under, 0, 0, w * 1.7);
        under.globalCompositeOperation = 'lighter';
        glow(under, 0, 0, w * 1.75, '255,170,40', (0.14 + 0.5 * cast) * fade);
        under.lineCap = 'round';

        const inked = (width: number, path: () => void): void => {
          path();
          under.strokeStyle = `rgba(255,140,20,${(0.25 + 0.2 * cast) * fade})`;
          under.lineWidth = width * 3.6;
          under.stroke();
          under.strokeStyle = `rgba(255,${Math.round(212 + 40 * cast)},${Math.round(110 + 120 * cast)},${0.95 * fade})`;
          under.lineWidth = width;
          under.stroke();
        };
        const ring = (r: number, from: number, start: number, dir: number): void => {
          const k = easeInOut(span(t, from, from + 650));
          if (k <= 0) return;
          inked(w * 0.018, () => {
            under.beginPath();
            under.arc(0, 0, r, start, start + dir * k * TAU, dir < 0);
          });
          if (k < 1) {
            const a = start + dir * k * TAU;
            glow(under, Math.cos(a) * r, Math.sin(a) * r, w * 0.2, '255,240,180', 1);
          }
        };
        ring(w * 1.55, 0, -Math.PI / 2, 1);
        ring(w * 1.25, 120, Math.PI / 2, -1);
        ring(w * 0.84, 300, 0, 1);

        // Two squares, one after the other, make an eight pointed star.
        for (let q = 0; q < 2; q++) {
          const k = span(t, 420 + q * 220, 960 + q * 220) * 4;
          if (k <= 0) continue;
          const at = (i: number): Point => {
            const a = -turn + (q * Math.PI) / 4 + (i * Math.PI) / 2;
            return { x: Math.cos(a) * w * 1.25, y: Math.sin(a) * w * 1.25 };
          };
          inked(w * 0.012, () => {
            under.beginPath();
            under.moveTo(at(0).x, at(0).y);
            for (let i = 1; i <= Math.ceil(k); i++) {
              const a = at(i - 1);
              const b = at(i);
              const f = Math.min(1, k - (i - 1));
              under.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f);
            }
          });
        }
        for (let i = 0; i < 8; i++) {
          const k = span(t, 850 + i * 45, 1050 + i * 45);
          if (k <= 0) continue;
          const a = -turn + (i * Math.PI) / 4;
          inked(w * 0.012, () => {
            under.beginPath();
            under.arc(Math.cos(a) * w * 1.25, Math.sin(a) * w * 1.25, w * 0.12 * easeOut(k), 0, TAU);
          });
        }
        for (let i = 0; i < runes.length; i++) {
          const k = span(t, 380 + i * 42, 600 + i * 42);
          if (k <= 0) continue;
          under.save();
          under.rotate(turn * 0.8 + (i / runes.length) * TAU);
          under.translate(0, -w * 1.4);
          under.strokeStyle = `rgba(255,${Math.round(225 + 30 * (1 - k))},${Math.round(140 + 110 * (1 - k))},${k * fade})`;
          under.lineWidth = Math.max(0.75, w * 0.016);
          strokeRune(under, i, w * 0.21 * (1.6 - 0.6 * k));
          under.restore();
        }
        const wave = span(t, CAST, CAST + 650);
        if (wave > 0 && wave < 1) {
          under.strokeStyle = `rgba(255,230,150,${1 - wave})`;
          under.lineWidth = w * 0.14 * (1 - wave) + 1;
          under.beginPath();
          under.arc(0, 0, w * (1.55 + easeOut(wave) * 0.8), 0, TAU);
          under.stroke();
        }
      });

      over.save();
      over.globalCompositeOperation = 'lighter';
      // Pillars of light at the points of the star.
      const up = easeOut(span(t, CAST, CAST + 280));
      const down = 1 - span(t, CAST + 500, CAST + 1100);
      if (up > 0 && down > 0) {
        for (let i = 0; i < 8; i++) {
          const a = -turn + (i * Math.PI) / 4;
          const p = project(s, Math.cos(a) * w * 1.25, Math.sin(a) * w * 1.25);
          const h = w * (i % 2 ? 0.9 : 1.35) * up;
          const half = w * 0.085 * down + 0.5;
          const beam = over.createLinearGradient(p.x, p.y, p.x, p.y - h);
          beam.addColorStop(0, `rgba(255,205,90,${0.85 * down})`);
          beam.addColorStop(1, 'rgba(255,170,40,0)');
          over.fillStyle = beam;
          polygon(over, [
            { x: p.x - half, y: p.y }, { x: p.x + half, y: p.y },
            { x: p.x + half * 0.35, y: p.y - h }, { x: p.x - half * 0.35, y: p.y - h },
          ]);
          over.fill();
          glow(over, p.x, p.y, w * 0.2 * down, '255,240,190', down);
        }
      }
      // A copy of the runes lifts off the table and scatters.
      const lift = span(t, CAST + 100, CAST + 1300);
      if (lift > 0 && lift < 1) {
        over.strokeStyle = `rgba(255,220,120,${clamp(1.4 * (1 - lift))})`;
        over.lineWidth = Math.max(0.75, w * 0.018);
        for (let i = 0; i < runes.length; i++) {
          const a = turn * 0.8 + (i / runes.length) * TAU - Math.PI / 2;
          const r = w * (1.4 + 0.3 * lift);
          const p = project(s, Math.cos(a) * r, Math.sin(a) * r, easeOut(lift) * w * (0.5 + (i % 3) * 0.3));
          over.save();
          over.translate(p.x, p.y);
          over.scale(Math.cos(lift * 5 + i), 1);
          strokeRune(over, i, w * 0.22);
          over.restore();
        }
      }
      for (const m of motes) {
        const k = (t - m.delay) / m.life;
        if (k <= 0 || k >= 1) continue;
        const a = m.a + k * 1.6;
        const p = project(s, Math.cos(a) * m.r, Math.sin(a) * m.r, m.rise * easeOut(k));
        const size = m.size * (1 - k);
        over.fillStyle = `rgba(255,190,60,${0.3 * (1 - k)})`;
        disc(over, p.x, p.y, size * 3);
        over.fillStyle = `rgba(255,245,200,${1 - k})`;
        disc(over, p.x, p.y, size);
      }
      over.restore();
      return true;
    },
  };
}

export const ARCANE: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-arcane-circle',
  name: "Archmage's Seal",
  rarity: 'epic',
  blurb: 'A golden rune circle writes itself and ignites.',
  create,
};
