// Void gaze: a border cut out of deep space, tentacles that curl out from behind the card, and eyes
// that open along its edge, look about and blink.
import { clamp, easeInOut, glow, rng } from '../fx.js';
import type { FrameCosmetic, FrameEffect, Rect } from '../types.js';
import { TAU, addSparkle, edge, fillBand, frac, halo, strokeBox } from './common.js';

const SEGMENTS = 15;

function create(card: Rect): FrameEffect {
  const { x, y, width: w, height: h } = card;
  const u = w / 100;
  const radius = 5 * u;
  const random = rng(13);
  // Roots on the edge (as a fraction of the way round), the way each one curls, and its length.
  const tentacles = [0.035, 0.235, 0.34, 0.45, 0.56, 0.69, 0.8, 0.95].map((s, i) => ({ s, curl: i % 2 === 0 ? 1 : -1, length: 30 + random() * 7, phase: random() * TAU, rate: 0.7 + random() * 0.5 }));
  const stars = Array.from({ length: 70 }, () => ({ s: random(), inset: -1.5 + random() * 7.5, phase: random() * TAU, rate: 0.8 + random() * 2.5, size: 0.35 + random() ** 3 * 1.3 }));
  const eyes = [
    { px: x + w / 2, py: y, size: 9, phase: 0, angle: 0 },
    { px: x, py: y + h * 0.68, size: 6, phase: 0.37, angle: -Math.PI / 2 },
    { px: x + w, py: y + h * 0.3, size: 6, phase: 0.71, angle: Math.PI / 2 },
    { px: x + w * 0.78, py: y + h, size: 5, phase: 0.53, angle: 0 },
  ];
  const keepX = (v: number): number => clamp(v, x - 28 * u, x + w + 28 * u);
  const keepY = (v: number): number => clamp(v, y - 28 * u, y + h + 28 * u);

  const tentacle = (ctx: CanvasRenderingContext2D, it: (typeof tentacles)[number], s: number): void => {
    const root = edge(card, it.s, 5 * u);
    let angle = Math.atan2(root.ny, root.nx) - it.curl * 0.55;
    let px = root.x;
    let py = root.y;
    const step = (it.length / SEGMENTS) * u;
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    const spine: [number, number, number][] = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const k = i / SEGMENTS;
      const half = (4.6 * (1 - k) + 0.35) * u;
      const nx = -Math.sin(angle);
      const ny = Math.cos(angle);
      left.push([keepX(px + nx * half), keepY(py + ny * half)]);
      right.push([keepX(px - nx * half), keepY(py - ny * half)]);
      spine.push([keepX(px + nx * half * 0.45 * it.curl), keepY(py + ny * half * 0.45 * it.curl), half]);
      // The tip curls in on itself, and the whole arm writhes.
      angle += it.curl * (0.04 + k * k * 0.42) + Math.sin(s * 2.1 * it.rate + it.phase - i * 0.55) * 0.14;
      px += Math.cos(angle) * step;
      py += Math.sin(angle) * step;
    }
    ctx.beginPath();
    ctx.moveTo(left[0]![0], left[0]![1]);
    for (const [ax, ay] of left) ctx.lineTo(ax, ay);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i]![0], right[i]![1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.fillStyle = 'rgba(236,150,255,0.85)';
    ctx.beginPath();
    for (let i = 3; i < SEGMENTS; i += 2) {
      const [ax, ay, half] = spine[i]!;
      ctx.moveTo(ax + half * 0.36, ay);
      ctx.arc(ax, ay, half * 0.36, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  };

  const eye = (ctx: CanvasRenderingContext2D, it: (typeof eyes)[number], s: number): void => {
    // Each eye has its own cycle: shut, opening, one quick blink, closing.
    const cycle = frac(s / 7 + it.phase);
    let open = easeInOut(cycle / 0.08) * easeInOut((0.82 - cycle) / 0.08);
    open *= 1 - Math.max(0, 1 - Math.abs(cycle - 0.45) / 0.025);
    const a = it.size * u;
    const lid = a * 0.62 * open;
    const almond = (): void => {
      ctx.beginPath();
      ctx.moveTo(-a, 0);
      ctx.quadraticCurveTo(0, -lid * 2, a, 0);
      ctx.quadraticCurveTo(0, lid * 2, -a, 0);
      ctx.closePath();
    };
    ctx.save();
    ctx.translate(it.px, it.py);
    ctx.rotate(it.angle);
    // The swelling in the border that holds the eye.
    ctx.fillStyle = '#12061f';
    ctx.strokeStyle = 'rgba(178,96,255,0.9)';
    ctx.lineWidth = Math.max(0.6, 0.8 * u);
    ctx.beginPath();
    ctx.moveTo(-a * 1.7, 0);
    ctx.quadraticCurveTo(0, -a * 1.25, a * 1.7, 0);
    ctx.quadraticCurveTo(0, a * 1.25, -a * 1.7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (open > 0.02) {
      almond();
      ctx.fillStyle = '#d8ff6a';
      ctx.fill();
      ctx.save();
      ctx.clip();
      const look = Math.sin(s * 0.9 + it.phase * 20) * a * 0.3;
      glow(ctx, look, 0, a * 0.75, '255,150,20', 0.95);
      ctx.fillStyle = '#120210';
      ctx.beginPath();
      ctx.ellipse(look, 0, a * 0.13, a * 0.52, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(look + a * 0.12, -a * 0.3, a * 0.14, a * 0.14);
      ctx.restore();
    }
    almond();
    ctx.strokeStyle = 'rgba(226,160,255,0.95)';
    ctx.stroke();
    ctx.restore();
  };

  return {
    draw(under, over, t) {
      const s = t / 1000;
      const breath = 0.5 + 0.5 * Math.sin(s * 1.2);

      under.save();
      under.lineJoin = 'round';
      under.globalCompositeOperation = 'lighter';
      halo(under, card, '130,40,255', 12 * u, 0.055 + 0.02 * breath);
      for (let i = 0; i < 6; i++) {
        const p = edge(card, i / 6 + s * 0.025, 4 * u);
        glow(under, p.x, p.y, 27 * u, i % 2 === 0 ? '150,30,220' : '20,110,210', 0.3 + 0.12 * Math.sin(s + i * 2));
      }
      under.globalCompositeOperation = 'source-over';
      under.fillStyle = '#2a0c45';
      under.strokeStyle = 'rgba(190,90,255,0.95)';
      under.lineWidth = Math.max(0.6, 0.8 * u);
      for (const it of tentacles) tentacle(under, it, s);
      under.restore();

      over.save();
      over.lineJoin = 'round';
      const space = over.createLinearGradient(x, y, x + w, y + h);
      space.addColorStop(0, '#0a0420');
      space.addColorStop(0.3, '#3a0f63');
      space.addColorStop(0.55, '#08102c');
      space.addColorStop(0.78, '#0d3a63');
      space.addColorStop(1, '#14052a');
      over.fillStyle = space;
      fillBand(over, card, 2 * u, 6.2 * u, radius);
      over.strokeStyle = `rgba(182,104,255,${0.65 + 0.3 * breath})`;
      over.lineWidth = Math.max(0.6, 0.7 * u);
      strokeBox(over, card, 2 * u, radius + 2 * u);
      over.strokeStyle = 'rgba(90,190,255,0.55)';
      strokeBox(over, card, -6.2 * u, 1.5 * u);

      over.globalCompositeOperation = 'lighter';
      over.fillStyle = '#e9ecff';
      for (const star of stars) {
        const p = edge(card, star.s + s * 0.006, star.inset * u);
        over.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(s * star.rate + star.phase));
        const size = Math.max(0.5, star.size * u);
        over.fillRect(p.x - size / 2, p.y - size / 2, size, size);
      }
      over.globalAlpha = 1;
      over.beginPath();
      for (let i = 0; i < 4; i++) {
        const turn = s * 0.45 + i * 0.27;
        const p = edge(card, frac(i * 0.23 + 0.11 + Math.floor(turn) * 0.37), 2 * u);
        addSparkle(over, p.x, p.y, Math.sin(frac(turn) * Math.PI) ** 4 * 6 * u);
      }
      over.fill();
      over.globalCompositeOperation = 'source-over';
      for (const it of eyes) eye(over, it, s);
      over.restore();
    },
  };
}

export const voidGaze: FrameCosmetic = {
  kind: 'frame',
  id: 'frame-void-gaze',
  name: 'Gaze of the Void',
  rarity: 'legendary',
  blurb: 'A border of deep space. Something behind your card is awake.',
  create,
};
