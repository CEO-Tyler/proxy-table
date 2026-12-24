import { clamp, easeOut, glow, rng } from '../fx.js';
import type { GroundCosmetic, Rect } from '../types.js';
import { TAU, disc, onGround, polygon, project, span, stage } from './common.js';

const END = 3400;
const COLLAPSE = 2000;
const BURST = 2400;

function create(card: Rect) {
  const s = stage(card, 0x501d);
  const { w } = s;
  const rand = rng(s.seed);

  const streaks = Array.from({ length: 90 }, () => ({
    a: rand() * TAU,
    offset: rand(),
    speed: 0.35 + rand() * 0.4,
    width: w * (0.008 + rand() * 0.022),
    tone: Math.floor(rand() * 3),
  }));
  const rocks = Array.from({ length: 20 }, () => ({
    a: rand() * TAU,
    r: w * (1.0 + rand() * 0.9),
    z: w * (0.2 + rand() * 0.8),
    size: w * (0.035 + rand() * 0.06),
    shape: Array.from({ length: 6 }, () => 0.55 + rand() * 0.7),
    spin: (rand() - 0.5) * 6,
    delay: rand() * 500,
  }));
  const sparks = Array.from({ length: 60 }, () => ({ a: rand() * TAU, v: w * (1.2 + rand() * 1.8), up: rand() * w * 0.9, tone: Math.floor(rand() * 3) }));
  const TONES = ['255,60,210', '140,80,255', '235,210,255'] as const;

  return {
    draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number): boolean {
      if (t >= END) return false;
      const fade = 1 - span(t, 2850, END);
      const open = easeOut(span(t, 0, 500));
      const squeeze = span(t, COLLAPSE, BURST) ** 3;
      const pull = open * (1 - squeeze);
      const spin = t / 500 + (t / 1500) ** 3;

      onGround(under, s, () => {
        if (pull > 0.01) {
          const R = w * 1.85 * pull;
          const well = under.createRadialGradient(0, 0, 0, 0, 0, R);
          well.addColorStop(0, 'rgba(0,0,0,0.96)');
          well.addColorStop(0.45, 'rgba(8,0,22,0.88)');
          well.addColorStop(0.75, 'rgba(45,6,80,0.5)');
          well.addColorStop(1, 'rgba(45,6,80,0)');
          under.fillStyle = well;
          disc(under, 0, 0, R);

          under.globalCompositeOperation = 'lighter';
          // The table's own grid, dragged inward and twisted.
          under.strokeStyle = `rgba(120,90,255,${0.42 * pull})`;
          under.lineWidth = Math.max(0.75, w * 0.008);
          for (let i = 0; i < 16; i++) {
            under.beginPath();
            for (let j = 0; j <= 14; j++) {
              const f = j / 14;
              const a = (i / 16) * TAU + (1 - f) ** 2 * 2.6 * pull + spin * 0.15;
              const r = w * 2.1 * f ** 1.5 * pull;
              if (j === 0) under.moveTo(Math.cos(a) * r, Math.sin(a) * r);
              else under.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            }
            under.stroke();
          }
          for (let i = 0; i < 6; i++) {
            const f = 1 - ((i / 6 + t / 1400) % 1);
            under.strokeStyle = `rgba(150,90,255,${0.6 * Math.sin(f * Math.PI) * pull})`;
            under.beginPath();
            under.arc(0, 0, w * 2.0 * f * pull, 0, TAU);
            under.stroke();
          }
          // Matter spiralling down, faster the closer it gets.
          under.lineCap = 'round';
          for (const q of streaks) {
            const f = 1 - ((q.offset + (t / 1000) * q.speed) % 1);
            const r = w * (0.62 + f * f * 1.15) * pull;
            const a = q.a + spin * (1.6 - f) * 1.3;
            const len = 0.2 + (1 - f) * 0.8;
            under.strokeStyle = `rgba(${TONES[q.tone]},${Math.sin(f * Math.PI) * pull})`;
            under.lineWidth = q.width;
            under.beginPath();
            under.arc(0, 0, r, a - len, a);
            under.stroke();
          }
          for (const [width, color] of [[0.2, 'rgba(160,30,220,0.28)'], [0.07, 'rgba(255,80,220,0.7)'], [0.022, 'rgba(255,230,255,0.95)']] as const) {
            under.strokeStyle = color;
            under.lineWidth = w * width * pull;
            under.beginPath();
            under.arc(0, 0, w * 0.82 * pull * (1 + Math.sin(t / 90) * 0.015), 0, TAU);
            under.stroke();
          }
        }
        under.globalCompositeOperation = 'lighter';
        const b = span(t, BURST, END - 100);
        if (b > 0 && b < 1) {
          glow(under, 0, 0, w * 2.2, '150,60,255', 0.75 * (1 - b));
          for (const [delay, width, color] of [[0, 0.3, '190,80,255'], [0.1, 0.1, '255,210,255'], [0.24, 0.06, '255,60,200']] as const) {
            const k = span(b, delay, delay + 0.7);
            if (k <= 0 || k >= 1) continue;
            under.strokeStyle = `rgba(${color},${1 - k})`;
            under.lineWidth = w * width * (1 - k) + 1;
            under.beginPath();
            under.arc(0, 0, w * 2.3 * easeOut(k), 0, TAU);
            under.stroke();
          }
        }
      });

      over.save();
      // Rubble torn off the table and swallowed.
      for (const r of rocks) {
        const k = span(t, r.delay, BURST - 100);
        if (k <= 0 || k >= 1) continue;
        const dist = r.r * (1 - k ** 2.2 * 0.85);
        const a = r.a + k * k * 4.5;
        const p = project(s, Math.cos(a) * dist, Math.sin(a) * dist, r.z * Math.sin(k * Math.PI * 0.85));
        const size = r.size * (1 - k * 0.6);
        polygon(over, r.shape.map((m, i) => {
          const c = (i / 6) * TAU + r.spin * k * 3;
          return { x: p.x + Math.cos(c) * size * m, y: p.y + Math.sin(c) * size * m };
        }));
        // Fade out before it would hide the card.
        over.globalAlpha = span(k, 0, 0.12) * clamp((dist / w - 0.3) * 2.2);
        over.fillStyle = '#140824';
        over.fill();
        over.strokeStyle = '#d65cff';
        over.lineWidth = Math.max(0.75, size * 0.2);
        over.stroke();
      }
      over.globalAlpha = 1;
      over.globalCompositeOperation = 'lighter';
      // Arcs of lightning jumping round the rim.
      if (t > 500 && t < BURST) {
        const jolt = rng(s.seed + Math.floor(t / 70));
        over.lineWidth = Math.max(0.75, w * 0.012);
        for (let i = 0; i < 3; i++) {
          const from = jolt() * TAU;
          over.beginPath();
          for (let j = 0; j <= 8; j++) {
            const a = from + j * 0.11;
            const r = w * (0.9 + (jolt() - 0.5) * 0.35) * pull;
            const p = project(s, Math.cos(a) * r, Math.sin(a) * r);
            if (j === 0) over.moveTo(p.x, p.y);
            else over.lineTo(p.x, p.y);
          }
          over.strokeStyle = `rgba(220,160,255,${0.9 * pull})`;
          over.stroke();
        }
      }
      // The collapse: a thin vertical spike of light, then everything flies out.
      const flash = span(t, BURST - 120, BURST) * (1 - span(t, BURST, BURST + 320));
      if (flash > 0) {
        over.save();
        over.translate(s.cx, s.cy);
        over.scale(0.09, 1);
        glow(over, 0, 0, w * 2.1, '235,190,255', flash);
        over.restore();
        glow(over, s.cx, s.cy, w * 0.9, '210,120,255', 0.65 * flash);
      }
      const sec = (t - BURST) / 1000;
      if (sec > 0 && sec < 0.9) {
        const reach = (x: number) => (1 - Math.exp(-x * 4)) * 0.8;
        const tail = Math.max(0, sec - 0.07);
        over.lineWidth = Math.max(1, w * 0.022);
        for (const q of sparks) {
          const a = project(s, Math.cos(q.a) * q.v * reach(sec), Math.sin(q.a) * q.v * reach(sec), q.up * reach(sec));
          const b = project(s, Math.cos(q.a) * q.v * reach(tail), Math.sin(q.a) * q.v * reach(tail), q.up * reach(tail));
          over.strokeStyle = `rgba(${TONES[q.tone]},${(1 - sec / 0.9) * fade})`;
          over.beginPath();
          over.moveTo(b.x, b.y);
          over.lineTo(a.x, a.y);
          over.stroke();
        }
      }
      over.restore();
      return true;
    },
  };
}

export const VOID: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-event-horizon',
  name: 'Event Horizon',
  rarity: 'legendary',
  blurb: 'A singularity drags the table in, then lets go.',
  create,
};
