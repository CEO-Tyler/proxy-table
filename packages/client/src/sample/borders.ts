// Sample of the quality ladder: one basketball border at each of the six rarities, from a child's
// crayons up to a broadcast-grade arena.
import { disc, glint, linear, lit, oval, poly, radial, shine, sprite, star, streak, TAU } from '../cosmetics/art/kit.js';
import { basketball, hoop, trophy } from '../cosmetics/art/things.js';
import { rng } from '../cosmetics/fx.js';
import type { FrameCosmetic, Rarity, Rect } from '../cosmetics/types.js';

type C = CanvasRenderingContext2D;
type Paint = (under: C, over: C, r: Rect, u: number, s: number) => void;
const rand = ((): number[] => {
  const next = rng(23);
  return Array.from({ length: 400 }, () => next());
})();
const R = (i: number): number => rand[((i % 400) + 400) % 400]!;

function make(id: string, name: string, rarity: string, blurb: string, paint: Paint): FrameCosmetic {
  return {
    kind: 'frame', id: `frame-sample-${id}`, name, rarity: rarity as Rarity, blurb,
    create: (r) => ({
      draw(under, over, t) {
        under.save();
        over.save();
        under.lineCap = over.lineCap = 'round';
        under.lineJoin = over.lineJoin = 'round';
        paint(under, over, r, r.width / 100, t / 1000);
        over.restore();
        under.restore();
      },
    }),
  };
}

/** A point `k` (0..1) of the way round the card, `out` pixels outside it. */
function at(r: Rect, k: number, out: number): { x: number; y: number } {
  const w = r.width + out * 2;
  const h = r.height + out * 2;
  let d = (((k % 1) + 1) % 1) * (w + h) * 2;
  const x = r.x - out;
  const y = r.y - out;
  if (d < w) return { x: x + d, y };
  d -= w;
  if (d < h) return { x: x + w, y: y + d };
  d -= h;
  if (d < w) return { x: x + w - d, y: y + h };
  return { x, y: y + h - (d - w) };
}

const path = (c: C, pts: readonly { x: number; y: number }[], color: string, width: number): void => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke();
};

const word = (c: C, value: string, x: number, y: number, font: string, fill: string, edge?: string, width = 3): void => {
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.strokeText(value, x, y);
  }
  c.fillStyle = fill;
  c.fillText(value, x, y);
};

// ---- common: a child with crayons ----------------------------------------------------------
const crayon: Paint = (_under, c, r, u, s) => {
  const boil = Math.floor(s * 5); // redrawn a few times a second, like a flip book
  const shaky = (i: number, amount: number): number => (R(i + boil * 31) - 0.5) * amount * u;
  const scrawl = (out: number, color: string, seed: number): void => {
    const pts = Array.from({ length: 29 }, (_, i) => {
      const p = at(r, i / 28, out * u);
      return { x: p.x + shaky(seed + i, 6), y: p.y + shaky(seed + i + 50, 6) };
    });
    c.globalAlpha = 0.85;
    path(c, pts, color, 3.4 * u);
    c.globalAlpha = 1;
  };
  scrawl(3, '#e8521e', 0);
  scrawl(7, '#2f6fe0', 100);
  const ball = (x: number, y: number, size: number, seed: number): void => {
    const pts = Array.from({ length: 13 }, (_, i) => ({ x: x + Math.cos((i / 12) * TAU) * size + shaky(seed + i, 5), y: y + Math.sin((i / 12) * TAU) * size * 0.86 + shaky(seed + i + 20, 5) }));
    c.fillStyle = '#ff8c1a';
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.fill();
    path(c, pts, '#5a2a00', 2 * u);
    path(c, [{ x: x - size, y: y + shaky(seed, 6) }, { x: x + size, y: y + shaky(seed + 1, 6) }], '#5a2a00', 1.6 * u);
    path(c, [{ x: x + shaky(seed + 2, 6), y: y - size }, { x: x + shaky(seed + 3, 6), y: y + size }], '#5a2a00', 1.6 * u);
  };
  ball(r.x - 2 * u, r.y - 3 * u, 12 * u, 200);
  // A stick player, very proud.
  const fx = r.x + r.width + 8 * u;
  const fy = r.y + r.height - 8 * u + shaky(9, 3);
  const stick = (a: number, b: number, d: number, e: number): void => path(c, [{ x: fx + a * u, y: fy + b * u }, { x: fx + d * u + shaky(a + b, 3), y: fy + e * u }], '#1b1b1b', 2 * u);
  stick(0, -22, 0, 0);
  stick(0, 0, -7, 14);
  stick(0, 0, 7, 14);
  stick(0, -16, -10, -26);
  stick(0, -16, 10, -28);
  disc(c, fx, fy - 29 * u, 7 * u, '#ffd9b0', '#1b1b1b', 1.6 * u);
  ball(fx + 12 * u, fy - 34 * u, 6 * u, 300);
  word(c, 'BALL!!', r.x + r.width * 0.5, r.y - 14 * u + shaky(3, 4), `bold ${13 * u}px "Comic Sans MS", cursive`, '#d11f3a', '#fff', 3 * u);
};

// ---- uncommon: a middle schooler's notebook ------------------------------------------------
const notebook: Paint = (_under, c, r, u, s) => {
  const band = 11 * u;
  c.save();
  c.beginPath();
  c.rect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2);
  c.rect(r.x + 2 * u, r.y + 2 * u, r.width - 4 * u, r.height - 4 * u);
  c.clip('evenodd');
  c.fillStyle = '#f7f4ea';
  c.fillRect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2);
  c.strokeStyle = '#9fc0e8';
  c.lineWidth = 0.8 * u;
  for (let y = r.y - band; y < r.y + r.height + band; y += 6 * u) path(c, [{ x: r.x - band, y }, { x: r.x + r.width + band, y }], '#9fc0e8', 0.8 * u);
  path(c, [{ x: r.x - 5 * u, y: r.y - band }, { x: r.x - 5 * u, y: r.y + r.height + band }], '#e2707a', 0.9 * u);
  c.restore();
  c.strokeStyle = '#1d2a6b';
  c.lineWidth = 1.2 * u;
  for (const out of [band, -2 * u]) c.strokeRect(r.x - out, r.y - out, r.width + out * 2, r.height + out * 2);
  // Carefully shaded balls, one orbiting.
  const pen = (x: number, y: number, size: number, turn: number): void => {
    sprite(c, x, y, size, turn, () => {
      disc(c, 0, 0, 46, '#f0933a', '#1d2a6b', 5);
      c.strokeStyle = '#1d2a6b';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(-46, 0);
      c.lineTo(46, 0);
      c.moveTo(0, -46);
      c.lineTo(0, 46);
      c.moveTo(-32, -33);
      c.quadraticCurveTo(-4, 0, -32, 33);
      c.moveTo(32, -33);
      c.quadraticCurveTo(4, 0, 32, 33);
      c.stroke();
      for (let i = 0; i < 6; i++) path(c, [{ x: 8 + i * 6, y: 38 - i * 2 }, { x: 24 + i * 4, y: 18 - i * 4 }], '#7a3c10', 2);
    });
  };
  const p = at(r, s * 0.08, band * 0.6);
  pen(p.x, p.y, 8 * u, s * 3);
  pen(r.x + r.width + 2 * u, r.y, 10 * u, 0.3);
  word(c, '#23', r.x + 8 * u, r.y - 4 * u, `900 ${15 * u}px "Arial Black", sans-serif`, '#ffd23f', '#1d2a6b', 3 * u);
  word(c, 'HOOPS 4 LIFE', r.x + r.width / 2, r.y + r.height + 5.5 * u, `bold ${7.5 * u}px "Comic Sans MS", cursive`, '#1d2a6b');
  star(c, r.x + r.width - 4 * u, r.y + r.height + 3 * u, 6 * u, '#ffd23f', '#1d2a6b');
};

// ---- rare: high school art class -----------------------------------------------------------
const court: Paint = (under, c, r, u, s) => {
  const band = 9 * u;
  shine(under, r.x + r.width / 2, r.y + r.height / 2, r.height * 0.72, '240,124,34', 0.35);
  const wood = linear(c, r.x, r.y, r.x + r.width, r.y + r.height, [[0, '#8a4f1d'], [0.35, '#d99a52'], [0.65, '#b9762f'], [1, '#e2a862']]);
  c.fillStyle = wood;
  c.beginPath();
  c.roundRect(r.x - band, r.y - band, r.width + band * 2, r.height + band * 2, 8 * u);
  c.rect(r.x + u, r.y + u, r.width - 2 * u, r.height - 2 * u);
  c.fill('evenodd');
  for (let i = 0; i < 44; i++) {
    const a = at(r, i / 44, u);
    const b = at(r, i / 44, band);
    path(c, [a, b], 'rgba(70,34,6,0.45)', 0.6 * u);
  }
  c.strokeStyle = '#fff7ea';
  c.lineWidth = 1.2 * u;
  c.beginPath();
  c.roundRect(r.x - band * 0.55, r.y - band * 0.55, r.width + band * 1.1, r.height + band * 1.1, 5 * u);
  c.stroke();
  for (const [y, from, to] of [[r.y - band * 0.55, 0, Math.PI], [r.y + r.height + band * 0.55, Math.PI, TAU]] as const) {
    c.beginPath();
    c.arc(r.x + r.width / 2, y, 14 * u, from, to);
    c.stroke();
  }
  sprite(c, r.x + r.width / 2, r.y - 9 * u, 17 * u, 0, () => hoop(c, Math.max(0, Math.sin(s * 3)) * 0.6));
  const hop = Math.abs(Math.sin(s * 3.2));
  oval(c, r.x + r.width + 3 * u, r.y + r.height + 8 * u, (10 - hop * 4) * u, 2.4 * u, 'rgba(0,0,0,0.35)');
  sprite(c, r.x + r.width + 3 * u, r.y + r.height - 2 * u - hop * 22 * u, 10 * u, s * 4, () => basketball(c));
};

// ---- epic: an indie game, in pixels --------------------------------------------------------
const PIXEL_BALL = ['..oooo..', '.oOOkOo.', 'oOOOkOOo', 'kkkkkkkk', 'oOOOkOOo', 'oOOOkOOo', '.oOOkOo.', '..oooo..'];
const pixel: Paint = (under, c, r, u, s) => {
  const px = Math.max(2, Math.round(3.2 * u));
  const snap = (v: number): number => Math.round(v / px) * px;
  const box = (x: number, y: number, w: number, h: number, color: string): void => {
    c.fillStyle = color;
    c.fillRect(snap(x), snap(y), w, h);
  };
  shine(under, r.x + r.width / 2, r.y + r.height / 2, r.height * 0.8, '190,80,255', 0.4 + 0.1 * Math.sin(s * 4));
  const hues = ['#ff4fc3', '#ffd23f', '#4dfff0', '#c07bff'];
  for (let i = 0; i < 112; i++) {
    const k = i / 112;
    for (const [ring, color] of [[1, '#1a1033'], [2, '#2b1a55'], [3, '#1a1033']] as const) {
      const p = at(r, k, ring * px);
      box(p.x, p.y, px, px, color);
    }
    if (i % 4 === 0) {
      const p = at(r, k, 2 * px);
      box(p.x, p.y, px, px, hues[(i / 4 + Math.floor(s * 8)) % 4]!);
    }
  }
  // A crowd that jumps.
  for (let i = 0; i < 13; i++) {
    const x = r.x + (i / 12) * (r.width - px * 2);
    const y = r.y + r.height + px * 4 - (Math.floor(s * 4 + i) % 3 === 0 ? px : 0);
    box(x, y, px * 2, px * 2, ['#f1c27d', '#8d5524', '#c68642', '#e0ac69'][i % 4]!);
    box(x - px / 2, y + px * 2, px * 3, px * 2, hues[i % 4]!);
  }
  const ball = (x: number, y: number): void => PIXEL_BALL.forEach((row, j) => [...row].forEach((cell, i) => {
    if (cell !== '.') box(x + (i - 4) * px * 0.9, y + (j - 4) * px * 0.9, px, px, cell === 'k' ? '#2a1002' : cell === 'o' ? '#b8540e' : '#ff8c1a');
  }));
  const frame = Math.floor(s * 12) / 12;
  const p = at(r, frame * 0.16, px * 3);
  for (let t = 1; t <= 4; t++) {
    const q = at(r, frame * 0.16 - t * 0.025, px * 3);
    box(q.x, q.y, px, px, hues[t - 1]!);
  }
  ball(p.x, p.y);
  c.imageSmoothingEnabled = false;
  box(r.x + r.width / 2 - px * 9, r.y - px * 9, px * 18, px * 6, '#0d0820');
  word(c, `${String(Math.floor(s) % 100).padStart(2, '0')} : 99`, r.x + r.width / 2, r.y - px * 6, `bold ${px * 4}px "Courier New", monospace`, '#4dfff0');
  if (Math.floor(s * 2) % 2 === 0) word(c, "HE'S ON FIRE!", r.x + r.width / 2, r.y + r.height + px * 11, `bold ${px * 3.2}px "Courier New", monospace`, '#ffd23f', '#1a1033', px);
};

// ---- the arena pieces the top two tiers share ----------------------------------------------
const metal = (c: C, r: Rect, s: number, stops: readonly string[]): CanvasGradient => {
  const shift = ((s * 0.35) % 2) - 1;
  return linear(c, r.x + shift * r.width, r.y, r.x + (shift + 1.2) * r.width, r.y + r.height, stops.map((color, i) => [i / (stops.length - 1), color] as [number, string]));
};
function rim(c: C, r: Rect, out: number, width: number, style: string | CanvasGradient, radius: number): void {
  c.strokeStyle = style;
  c.lineWidth = width;
  c.beginPath();
  c.roundRect(r.x - out, r.y - out, r.width + out * 2, r.height + out * 2, radius);
  c.stroke();
}
function beam(c: C, x: number, y: number, angle: number, length: number, spread: number, rgb: string, alpha: number): void {
  const ex = x + Math.cos(angle) * length;
  const ey = y + Math.sin(angle) * length;
  lit(c, () => poly(c, [x, y, ex - spread, ey, ex + spread, ey], linear(c, x, y, ex, ey, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]])));
}
function flames(c: C, x: number, y: number, size: number, s: number, seed: number, count: number): void {
  lit(c, () => {
    for (let i = 0; i < count; i++) {
      const k = (s * (1.2 + R(seed + i)) + R(seed + i + 7)) % 1;
      const px = x + (R(seed + i + 3) - 0.5) * size * 1.6 * (1 - k);
      const py = y - k * size * 2.4;
      const rad = size * (1 - k) * 0.75;
      c.fillStyle = radial(c, px, py, rad, [[0, `rgba(255,${230 - k * 190},${90 - k * 90},${0.8 * (1 - k)})`], [1, 'rgba(255,60,0,0)']]);
      c.beginPath();
      c.arc(px, py, rad, 0, TAU);
      c.fill();
    }
  });
}

// ---- legendary: a big-budget arena ---------------------------------------------------------
const arena: Paint = (under, c, r, u, s) => {
  const cx = r.x + r.width / 2;
  beam(under, r.x - 8 * u, r.y - 26 * u, 1.15 + Math.sin(s) * 0.25, 190 * u, 26 * u, '120,170,255', 0.35);
  beam(under, r.x + r.width + 8 * u, r.y - 26 * u, 1.99 - Math.sin(s * 1.1) * 0.25, 190 * u, 26 * u, '255,170,90', 0.35);
  shine(under, cx, r.y + r.height / 2, r.height * 0.85, '255,130,30', 0.45);
  rim(c, r, 5 * u, 9 * u, '#120a06', 9 * u);
  rim(c, r, 5 * u, 6.5 * u, metal(c, r, s, ['#5a2a06', '#ff9a2e', '#ffe2a8', '#d9641a', '#5a2a06']), 9 * u);
  rim(c, r, 1.6 * u, 0.9 * u, 'rgba(255,240,210,0.9)', 6 * u);
  rim(c, r, 9 * u, 0.9 * u, 'rgba(255,190,110,0.8)', 12 * u);
  for (let i = 0; i < 40; i++) {
    const p = at(r, i / 40, 5 * u);
    const on = (i + Math.floor(s * 14)) % 5 === 0;
    disc(c, p.x, p.y, 1.4 * u, on ? '#ffffff' : '#7a3a0a');
    if (on) shine(c, p.x, p.y, 6 * u, '255,200,120', 0.8);
  }
  sprite(c, cx, r.y - 11 * u, 22 * u, 0, () => hoop(c, Math.max(0, Math.sin(s * 2.4)) ** 6));
  const k = s * 0.22;
  for (let i = 14; i > 0; i--) {
    const q = at(r, k - i * 0.012, 8 * u);
    shine(c, q.x, q.y, (12 - i * 0.6) * u, '255,120,20', 0.5 * (1 - i / 15));
  }
  const p = at(r, k, 8 * u);
  flames(c, p.x, p.y, 8 * u, s, 40, 16);
  sprite(c, p.x, p.y, 9.5 * u, s * 7, () => basketball(c));
  for (let i = 0; i < 6; i++) {
    const tw = Math.max(0, Math.sin(s * 3 + i * 1.9));
    const q = at(r, R(i + 60), 10 * u);
    glint(c, q.x, q.y, 9 * u * tw, '255,230,190', tw);
  }
};

// ---- super epic legendary: everything --------------------------------------------------------
const goat: Paint = (under, c, r, u, s) => {
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  const slam = (s % 3.2) / 3.2; // one slam every few seconds
  const boom = slam < 0.22 ? 1 - slam / 0.22 : 0;
  // Sky, searchlights and the city behind.
  shine(under, cx, cy, r.height * 0.95, '80,40,190', 0.65);
  shine(under, cx, r.y + r.height, r.height * 0.6, '255,150,40', 0.45 + boom * 0.3);
  for (let i = 0; i < 6; i++) beam(under, cx + (i - 2.5) * 24 * u, r.y + r.height + 14 * u, -Math.PI / 2 + Math.sin(s * 0.7 + i * 1.7) * 0.55, 185 * u, 9 * u, i % 2 ? '255,200,90' : '90,160,255', 0.28);
  for (let i = 0; i < 16; i++) {
    const w = 9 * u;
    const h = (14 + R(i + 5) * 30) * u;
    const x = r.x - 26 * u + i * w * 1.02;
    under.fillStyle = '#0a0a1c';
    under.fillRect(x, r.y + r.height + 14 * u - h, w - u, h);
    for (let j = 0; j < 8; j++) if (R(i * 9 + j) > 0.55) {
      under.fillStyle = Math.sin(s * 2 + i * j) > -0.6 ? '#ffd97a' : '#3a3560';
      under.fillRect(x + (j % 2) * 4 * u + u, r.y + r.height + 14 * u - h + 3 * u + Math.floor(j / 2) * 6 * u, 2 * u, 2.6 * u);
    }
  }
  // Crowd cameras.
  for (let i = 0; i < 14; i++) {
    const flash = Math.max(0, Math.sin(s * (3 + R(i) * 4) + i * 9) - 0.93) * 14;
    glint(under, r.x - 24 * u + R(i + 80) * (r.width + 48 * u), r.y - 24 * u + R(i + 120) * (r.height + 48 * u), 10 * u * flash, '255,255,255', flash);
  }
  // Two counter-turning rings of light.
  for (let i = 0; i < 48; i++) {
    const a = at(r, i / 48 + s * 0.05, 13 * u);
    const b = at(r, i / 48 + s * 0.05 + 0.011, 13 * u);
    lit(under, () => path(under, [a, b], i % 2 ? 'rgba(255,210,120,0.8)' : 'rgba(120,200,255,0.5)', 1.6 * u));
  }
  const push = boom * 2.5 * u;
  rim(c, r, 6 * u + push, 12 * u, '#0b0716', 11 * u);
  rim(c, r, 6 * u + push, 9 * u, metal(c, r, s, ['#4a2f05', '#c8901c', '#fff6c8', '#ffcf45', '#8a5a0a', '#fff0b0', '#4a2f05']), 11 * u);
  rim(c, r, 6 * u + push, 2.6 * u, '#3b1d6e', 11 * u);
  rim(c, r, 11 * u + push, 0.9 * u, 'rgba(255,245,205,0.95)', 15 * u);
  rim(c, r, 1.2 * u, 0.9 * u, 'rgba(255,245,205,0.95)', 5 * u);
  for (let i = 0; i < 56; i++) {
    const p = at(r, i / 56, 6 * u + push);
    const tw = 0.5 + 0.5 * Math.sin(s * 6 - i * 0.55);
    disc(c, p.x, p.y, 1.25 * u, `hsl(${265 + tw * 60} 90% ${55 + tw * 40}%)`);
  }
  // A highlight that runs the whole rim.
  for (let i = 0; i < 18; i++) {
    const q = at(r, s * 0.3 - i * 0.008, 6 * u + push);
    shine(c, q.x, q.y, (9 - i * 0.4) * u, '255,250,220', 0.55 * (1 - i / 18));
  }
  // Two burning balls chasing each other.
  for (const offset of [0, 0.5]) {
    const k = s * 0.2 + offset;
    for (let i = 16; i > 0; i--) {
      const q = at(r, k - i * 0.01, 14 * u);
      shine(c, q.x, q.y, (13 - i * 0.6) * u, offset ? '90,150,255' : '255,110,20', 0.55 * (1 - i / 17));
    }
    const p = at(r, k, 14 * u);
    if (!offset) flames(c, p.x, p.y, 9 * u, s, 200, 22);
    shine(c, p.x, p.y, 17 * u, offset ? '120,180,255' : '255,160,60', 0.7);
    sprite(c, p.x, p.y, 10 * u, (offset ? -1 : 1) * s * 8, () => basketball(c));
  }
  // The crown: trophy, stars and banner.
  const top = r.y - 17 * u - push;
  for (let i = 0; i < 12; i++) beam(c, cx, top, (i / 12) * TAU + s * 0.6, 30 * u, 3 * u, '255,225,140', 0.4 + boom * 0.4);
  shine(c, cx, top, 20 * u, '255,210,100', 0.8);
  sprite(c, cx, top, (15 + boom * 3) * u, 0, () => trophy(c));
  for (let i = -2; i <= 2; i++) if (i) star(c, cx + i * 13 * u, r.y - (11 - Math.abs(i) * 1.5) * u - push, (4.6 - Math.abs(i)) * u, '#fff2b8', '#7a4f08');
  const by = r.y + r.height + 14 * u + push;
  poly(c, [cx - 50 * u, by - 9 * u, cx + 50 * u, by - 9 * u, cx + 43 * u, by, cx + 50 * u, by + 9 * u, cx - 50 * u, by + 9 * u, cx - 43 * u, by], linear(c, cx, by - 9 * u, cx, by + 9 * u, [[0, '#5b2ca0'], [1, '#1d0b3d']]), '#ffd86b', u);
  word(c, 'G . O . A . T', cx, by + 0.4 * u, `900 ${13 * u}px Impact, sans-serif`, metal(c, r, s * 2, ['#ffd23f', '#ffffff', '#ffd23f']) as unknown as string, '#1d0b3d', 2 * u);
  // Confetti, always falling.
  for (let i = 0; i < 34; i++) {
    const k = (s * (0.14 + R(i + 300) * 0.16) + R(i + 340)) % 1;
    const x = r.x - 22 * u + R(i + 260) * (r.width + 44 * u) + Math.sin(s * 3 + i) * 3 * u;
    const y = r.y - 30 * u + k * (r.height + 58 * u);
    const inside = x > r.x + 4 * u && x < r.x + r.width - 4 * u && y > r.y + 4 * u && y < r.y + r.height - 4 * u;
    if (inside) continue;
    sprite(c, x, y, 2.4 * u, s * 5 + i, () => poly(c, [-50, -25, 50, -25, 50, 25, -50, 25], ['#ffd23f', '#a06bff', '#ffffff', '#4dd2ff'][i % 4]!), Math.sin(s * 8 + i) || 0.1);
  }
  if (boom > 0) {
    rim(c, r, (6 + (1 - boom) * 22) * u, 3 * u * boom, `rgba(255,240,200,${boom})`, 18 * u);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const d = (48 + (1 - boom) * 55) * u;
      streak(c, cx + Math.cos(a) * d * 0.9, cy + Math.sin(a) * d * 1.25, cx + Math.cos(a) * (d + 12 * u) * 0.9, cy + Math.sin(a) * (d + 12 * u) * 1.25, 3 * u, '255,215,140', boom);
    }
  }
};

export const SAMPLE_BORDERS: readonly FrameCosmetic[] = [
  make('crayon', 'My Drawing of Ball', 'common', 'Drawn by a very talented seven year old.', crayon),
  make('notebook', 'Back of the Notebook', 'uncommon', 'Doodled during math class, in two colors of pen.', notebook),
  make('court', 'Home Court', 'rare', 'Art class did the floorboards. The ball bounces.', court),
  make('pixel', 'Jam Session', 'epic', 'A sixteen-pixel love letter to arcade hoops.', pixel),
  make('arena', 'Prime Time', 'legendary', 'Spotlights, a chrome rim and a ball on fire.', arena),
  make('goat', 'Greatest of All Time', 'super-epic-legendary', 'The whole arena, on one card.', goat),
];
