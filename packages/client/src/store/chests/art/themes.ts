// The six chests themselves: silhouette, materials and ornament, richer with every tier.
import { rng } from '../../../cosmetics/fx.js';
import type { ChestTheme } from '../types.js';
import {
  band, bevel, brushSky, circle, fill, filigree, gem, hgrad, paintedStar, path, planks, rivet, sheen, star, stroke, vgrad,
  type G, type Ramp, type Style, type Vortex,
} from './paint.js';

export interface ThemeArt {
  /** Half the width of the mouth. */
  half: number;
  /** The rim is at y = -height. */
  height: number;
  /** How far the lid rises above the rim. */
  lid: number;
  /** Behind the chest, standing still. Floor coordinates. */
  back?: (g: G, s: Style) => void;
  body: (g: G, s: Style) => void;
  /** The lid's outline, rim at y = 0. */
  lidShape: (g: G) => void;
  lidArt: (g: G, s: Style) => void;
  /** Moving parts, drawn over the shut chest every frame. Floor coordinates. */
  live?: (g: G, s: Style, t: number) => void;
}

const IRON: Ramp = ['#0e0f14', '#3a3f4c', '#9aa3b5'];
const BRASS: Ramp = ['#4a2c08', '#c08a2e', '#ffe6a0'];
const COPPER: Ramp = ['#3d1508', '#b0562c', '#ffc59a'];
const CHROME: Ramp = ['#333b48', '#aab6c8', '#ffffff'];

/** Fills `shape` with the theme's material, or with the painted night for the top tier. */
function skin(g: G, s: Style, shape: () => void, y0: number, y1: number, plain: () => void, seed: number, ghost?: () => void): void {
  g.save();
  shape();
  g.clip();
  if (s.cosmic) {
    g.fillStyle = vgrad(g, y0, y1, ['#35127a', '#1c0750', '#0c022a']);
    g.fillRect(-90, y0, 180, y1 - y0);
    const h = y1 - y0;
    const vortices: Vortex[] = [
      { x: -34, y: y0 + h * 0.4, r: 19, spin: 1 },
      { x: 33, y: y0 + h * 0.6, r: 16, spin: -1 },
    ];
    brushSky(g, -80, y0 - 4, 160, h + 8, vortices, Math.round(h * 9), 7, 1.5, seed, () => 0.62);
    const r = rng(seed + 5);
    for (let i = 0; i < 22; i++) star(g, -62 + r() * 124, y0 + r() * h, 0.6 + r() * 1.5, i % 3 ? '#fffbe6' : '#8ffff4', 4, 0.25);
    paintedStar(g, -44, y0 + h * 0.3, 3.4, seed + 1);
    paintedStar(g, 45, y0 + h * 0.34, 2.6, seed + 2);
    // What makes it this theme, still showing through the night.
    ghost?.();
  } else {
    plain();
  }
  // Light from above, shade below and at the flanks.
  g.fillStyle = vgrad(g, y0, y1, ['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.42)']);
  g.fillRect(-90, y0, 180, y1 - y0);
  g.fillStyle = hgrad(g, -66, 66, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(255,255,255,0.05)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']);
  g.fillRect(-90, y0, 180, y1 - y0);
  // Rim light in the tier's colour.
  shape();
  stroke(g, `rgba(${s.rgb},0.75)`, 6);
  shape();
  stroke(g, `rgba(${s.rgb2},0.5)`, 2.4);
  g.restore();
  shape();
  stroke(g, '#08040f', 1.8);
}

/** Vines that multiply with the tier, mirrored about the middle. */
function vines(g: G, s: Style, x: number, y: number, size: number, up: 1 | -1): void {
  if (s.level < 2) return;
  for (const d of [-1, 1] as const) {
    filigree(g, d * x, y, size, d === 1 ? -1 : 1, up, s.metal);
    if (s.level >= 4) filigree(g, d * x, y, size * 0.7, d, up, s.metal);
  }
}

/** A sunburst with a stone: the badge the higher tiers wear on the peak of the lid. */
function finial(g: G, s: Style, y: number): void {
  if (s.level < 3) return;
  const n = s.level === 3 ? 7 : s.level === 4 ? 9 : 11;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI + (i / (n - 1)) * Math.PI;
    const long = (i % 2 ? 9 : 14) + (s.level - 3) * 2;
    path(g, [Math.cos(a - 0.14) * 5, y + Math.sin(a - 0.14) * 5, Math.cos(a) * long, y + Math.sin(a) * long, Math.cos(a + 0.14) * 5, y + Math.sin(a + 0.14) * 5]);
    fill(g, sheen(g, y - long, y, s.metal));
    stroke(g, '#160a02', 0.7);
  }
  for (const d of [-1, 1] as const) filigree(g, d * 5, y + 2, 0.85, d, 1, s.metal);
  gem(g, 0, y, 5.2, s.cosmic ? s.rgb2 : s.rgb, s.metal);
}

/** A heavy foot under each corner; claws from super legendary up. */
function feet(g: G, s: Style, x: number, m: Ramp): void {
  for (const d of [-1, 1] as const) {
    if (s.level >= 4) {
      for (const k of [-1, 0, 1]) {
        g.beginPath();
        g.moveTo(d * x + k * 3, -8);
        g.quadraticCurveTo(d * x + k * 9, -3, d * x + k * 7.5, 6);
        g.quadraticCurveTo(d * x + k * 4, 0, d * x + k * 1, -2);
        g.closePath();
        fill(g, sheen(g, -8, 6, s.metal));
        stroke(g, '#0b0712', 0.8);
      }
      circle(g, d * x, -7, 5);
      fill(g, sheen(g, -12, -2, s.metal));
      stroke(g, '#0b0712', 0.8);
    } else {
      path(g, [d * x - 8, -6, d * x + 8, -6, d * x + 6, 4, d * x - 6, 4]);
      fill(g, sheen(g, -6, 4, m));
      stroke(g, '#0b0712', 1.2);
    }
  }
}

// ---------------------------------------------------------------- Magic: an arcane reliquary

const MANA = ['255,244,200', '70,150,255', '140,95,170', '255,78,52', '62,214,112'] as const;

function runeMark(g: G, x: number, y: number, size: number, k: number): void {
  const shapes = [
    [0, -1, 0, 1, 0, -1, 0.7, -0.3, 0, 0.2],
    [-0.6, -1, 0.6, 1, 0, 0, 0.6, -1],
    [0, 1, 0, -1, -0.7, -0.3, 0, -1, 0.7, -0.3],
    [-0.6, 1, -0.6, -1, 0.6, 0, -0.6, 0.4],
  ];
  const p = shapes[k % shapes.length]!;
  path(g, p.map((v, i) => (i % 2 ? y : x) + v * size), false);
  g.stroke();
}

const magic: ThemeArt = {
  half: 60,
  height: 56,
  lid: 42,
  back(g, s) {
    // Crystal pinnacles behind the corners.
    for (const d of [-1, 1] as const) {
      const x = d * 66;
      const h = 76 + s.level * 5;
      band(g, x - 4, -h + 14, 8, h - 14, s.cosmic ? s.metal : ['#161033', '#4b3f86', '#b6a8ff']);
      path(g, [x - 6, -h + 14, x, -h - 14, x + 6, -h + 14, x, -h + 20]);
      fill(g, hgrad(g, x - 6, x + 6, [`rgba(${s.rgb},1)`, '#ffffff', `rgba(${s.rgb},1)`]));
      stroke(g, '#12061f', 1);
      band(g, x - 6, -h + 17, 12, 4, s.metal);
      band(g, x - 6, -34, 12, 4, s.metal);
    }
  },
  body(g, s) {
    const shape = (): void => path(g, [-62, -56, 62, -56, 58, -40, 55, -14, 64, 0, -64, 0, -55, -14, -58, -40]);
    skin(g, s, shape, -56, 0, () => {
      g.fillStyle = vgrad(g, -56, 0, ['#3a2f78', '#221a52', '#100b2e']);
      g.fillRect(-70, -56, 140, 56);
      const r = rng(7);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = i % 2 ? 'rgba(170,160,255,0.10)' : 'rgba(0,0,10,0.25)';
        g.fillRect(-64 + r() * 128, -56 + r() * 56, 0.6 + r() * 2.4, 0.6 + r() * 1.4);
      }
    }, 11);
    // Gothic niches on the flanks.
    for (const d of [-1, 1] as const) {
      const arch = (): void => {
        g.beginPath();
        g.moveTo(d * 51, -14);
        g.lineTo(d * 51, -36);
        g.quadraticCurveTo(d * 50, -45, d * 42, -48);
        g.quadraticCurveTo(d * 34, -45, d * 33, -36);
        g.lineTo(d * 33, -14);
        g.closePath();
      };
      arch();
      fill(g, 'rgba(6,2,24,0.62)');
      bevel(g, arch, 1.8, s.metal);
      gem(g, d * 42, -28, 3.4 + s.level * 0.25, s.rgb, s.metal, 4);
      g.strokeStyle = `rgba(${s.rgb2},0.9)`;
      g.lineWidth = 0.9;
      runeMark(g, d * 42, -39, 3, d + 2);
      runeMark(g, d * 42, -18, 2.4, d + 4);
    }
    // The runic circle and its five stones.
    circle(g, 0, -28, 25);
    fill(g, 'rgba(8,3,30,0.7)');
    bevel(g, () => circle(g, 0, -28, 25), 2.6, s.metal);
    bevel(g, () => circle(g, 0, -28, 18.5), 1.1, s.metal);
    g.strokeStyle = `rgba(${s.rgb2},0.95)`;
    g.lineWidth = 0.75;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      runeMark(g, Math.cos(a) * 21.8, -28 + Math.sin(a) * 21.8, 1.7, i);
    }
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = ((i * 2) / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(Math.cos(a) * 14, -28 + Math.sin(a) * 14);
    }
    stroke(g, `rgba(${s.rgb},0.9)`, 1.1);
    MANA.forEach((c, i) => {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      gem(g, Math.cos(a) * 14, -28 + Math.sin(a) * 14, 3.5, c, s.metal);
    });
    gem(g, 0, -28, 4.4, s.cosmic ? s.rgb2 : s.rgb, s.metal, 6);
    band(g, -66, -5, 132, 7, s.metal);
    band(g, -64, -57, 128, 6, s.metal);
    for (let x = -56; x <= 56; x += 14) rivet(g, x, -54, 1.5, s.metal);
    for (const d of [-1, 1] as const) {
      path(g, [d * 63, -57, d * 50, -57, d * 58, -46, d * 56, -16, d * 50, -5, d * 66, -5, d * 57, -16]);
      fill(g, sheen(g, -57, -5, s.metal));
      stroke(g, '#0b0712', 1);
    }
    vines(g, s, 33, -5, 0.8, 1);
    feet(g, s, 56, s.metal);
  },
  lidShape(g) {
    g.beginPath();
    g.moveTo(-64, 0);
    g.lineTo(-64, -10);
    g.bezierCurveTo(-48, -14, -20, -22, 0, -42);
    g.bezierCurveTo(20, -22, 48, -14, 64, -10);
    g.lineTo(64, 0);
    g.closePath();
  },
  lidArt(g, s) {
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -42, 0, () => {
      g.fillStyle = vgrad(g, -42, 0, ['#5445a8', '#2c2168', '#171040']);
      g.fillRect(-70, -44, 140, 44);
      // Slate shingles.
      for (let row = 0; row < 7; row++) {
        for (let x = -66 + (row % 2) * 4.5; x < 68; x += 9) {
          g.beginPath();
          g.arc(x, -40 + row * 6, 4.6, 0, Math.PI);
          stroke(g, 'rgba(5,0,25,0.6)', 1.1);
        }
      }
    }, 23);
    for (const d of [-1, 1] as const) {
      bevel(g, () => {
        g.beginPath();
        g.moveTo(0, -42);
        g.bezierCurveTo(d * 8, -22, d * 22, -12, d * 30, -5);
      }, 2, s.metal);
    }
    bevel(g, () => {
      g.beginPath();
      g.moveTo(-64, -10);
      g.bezierCurveTo(-48, -14, -20, -22, 0, -42);
      g.bezierCurveTo(20, -22, 48, -14, 64, -10);
    }, 3.2, s.metal);
    band(g, -65, -7, 130, 7, s.metal);
    for (let x = -54; x <= 54; x += 18) gem(g, x, -3.5, 1.7, s.rgb, s.metal, 4);
    // Rose window.
    circle(g, 0, -18, 9.5);
    fill(g, '#0d0628');
    MANA.forEach((c, i) => {
      g.beginPath();
      g.moveTo(0, -18);
      g.arc(0, -18, 8, (i / 5) * Math.PI * 2 - Math.PI / 2, ((i + 1) / 5) * Math.PI * 2 - Math.PI / 2);
      g.closePath();
      fill(g, `rgba(${c},0.95)`);
      stroke(g, '#0d0628', 1);
    });
    bevel(g, () => circle(g, 0, -18, 9), 2, s.metal);
    circle(g, 0, -18, 2.6);
    fill(g, s.metal[2]);
    vines(g, s, 40, -8, 0.75, 1);
    if (s.level >= 3) finial(g, s, -45);
    else gem(g, 0, -43, 3.4, s.rgb, s.metal, 4);
  },
};

// ---------------------------------------------------------------- Elder scrolls: dragon-carved iron

/** A horned serpent head rearing outwards, carved in iron. Faces +x. */
function dragonHead(g: G, s: Style, m: Ramp): void {
  const neck = (): void => {
    g.beginPath();
    g.moveTo(-14, 14);
    g.bezierCurveTo(-4, 6, -8, -10, 4, -16);
    g.lineTo(11, -18);
    g.lineTo(27, -12);
    g.lineTo(28, -8);
    g.lineTo(17, -8);
    g.lineTo(25, -2);
    g.lineTo(22, 0);
    g.lineTo(11, -4);
    g.bezierCurveTo(2, -2, 8, 10, -2, 18);
    g.closePath();
  };
  // Horns.
  for (const [len, lift] of [[20, 12], [15, 3]] as const) {
    g.beginPath();
    g.moveTo(8, -15);
    g.quadraticCurveTo(-4, -20 - lift * 0.4, 8 - len, -18 - lift);
    g.quadraticCurveTo(-1, -13 - lift * 0.3, 4, -10);
    g.closePath();
    fill(g, sheen(g, -30, -8, s.level >= 2 ? s.metal : ['#3b3326', '#a3937a', '#efe4c8']));
    stroke(g, '#06050a', 1);
  }
  neck();
  fill(g, vgrad(g, -18, 18, [m[2], m[1], m[0]]));
  stroke(g, '#06050a', 1.4);
  // Scales along the throat.
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.arc(2 - i * 1.6, -9 + i * 4.4, 4.5, 0.1, 1.9);
    stroke(g, 'rgba(0,0,0,0.6)', 0.9);
  }
  for (let i = 0; i < 4; i++) {
    path(g, [1 - i * 3.6, -14 + i * 6, -8 - i * 3.6, -15 + i * 7, -1 - i * 3.6, -8 + i * 6]);
    fill(g, sheen(g, -16, 16, s.level >= 3 ? s.metal : m));
  }
  // Teeth and eye.
  for (const [x, y, d] of [[24, -8, 3], [20, -8, 2.4], [20, -3.4, -2.6], [16, -4.6, -2.2]] as const) {
    path(g, [x - 1.1, y, x, y + d, x + 1.1, y]);
    fill(g, '#efe6cf');
  }
  circle(g, 12, -13, 2.6);
  fill(g, `rgb(${s.rgb})`);
  circle(g, 12, -13, 1);
  fill(g, '#fffbe8');
  g.beginPath();
  g.moveTo(5, -16);
  g.quadraticCurveTo(12, -19, 18, -14);
  stroke(g, m[2], 1.2);
}

/** A run of interlaced cord. */
function knotwork(g: G, x0: number, x1: number, y: number, amp: number, m: Ramp): void {
  for (const phase of [0, Math.PI]) {
    const trace = (): void => {
      g.beginPath();
      for (let x = x0; x <= x1; x += 1.5) g.lineTo(x, y + Math.sin(((x - x0) / 12) * Math.PI * 2 + phase) * amp);
    };
    trace();
    stroke(g, '#07050a', 3);
    trace();
    stroke(g, m[1], 1.6);
    trace();
    stroke(g, m[2], 0.4);
  }
  for (let x = x0 + 3; x < x1; x += 12) rivet(g, x, y, 0.9, m);
}

const scrolls: ThemeArt = {
  half: 60,
  height: 54,
  lid: 38,
  back(g, s) {
    const iron = s.cosmic ? s.metal : IRON;
    for (const d of [-1, 1] as const) {
      g.save();
      g.translate(d * 63, -54);
      g.scale(d * 1.05, 1.05);
      dragonHead(g, s, iron);
      g.restore();
    }
  },
  body(g, s) {
    const iron = s.cosmic || s.level >= 4 ? s.metal : IRON;
    const shape = (): void => path(g, [-62, -54, 62, -54, 59, -2, 54, 0, -54, 0, -59, -2]);
    skin(g, s, shape, -54, 0, () => planks(g, -66, -54, 132, 54, 9, ['#27140a', '#6a4022', '#8d5a30'], 31), 41, () => {
      for (let x = -51; x < 60; x += 14.7) band(g, x, -54, 1, 54, s.metal);
    });
    knotwork(g, -54, 54, -10, 3.4, s.level >= 2 ? s.metal : IRON);
    for (const x of [-44, 36]) {
      band(g, x, -55, 8, 55, IRON);
      for (let y = -48; y < 0; y += 12) rivet(g, x + 4, y, 1.7, s.level >= 1 ? s.metal : IRON);
    }
    band(g, -64, -55, 128, 8, IRON);
    band(g, -60, -3, 120, 6, IRON);
    for (let x = -57; x <= 57; x += 9.5) rivet(g, x, -51, 1.4, s.level >= 1 ? s.metal : IRON);
    for (const d of [-1, 1] as const) {
      path(g, [d * 63, -47, d * 50, -47, d * 56, -38, d * 52, -28, d * 57, -16, d * 52, -3, d * 61, -3]);
      fill(g, sheen(g, -47, -3, iron));
      stroke(g, '#07050a', 1.2);
      rivet(g, d * 57, -42, 1.6, s.metal);
      rivet(g, d * 56, -9, 1.6, s.metal);
    }
    // The shield boss: a serpent coiled about a stone.
    const plate = (): void => path(g, [-19, -48, 19, -48, 17, -24, 0, -6, -17, -24]);
    plate();
    fill(g, vgrad(g, -48, -6, ['#596072', '#23262f', '#3d424f']));
    bevel(g, plate, 2.6, s.level >= 2 ? s.metal : IRON);
    const coil = (): void => {
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const a = -Math.PI / 2 + (i / 60) * Math.PI * 3.1;
        const rr = 14 - (i / 60) * 6.5;
        g.lineTo(Math.cos(a) * rr, -30 + Math.sin(a) * rr);
      }
    };
    bevel(g, coil, 3.2, s.level >= 1 ? s.metal : CHROME);
    path(g, [-4, -46, 7, -44, 3, -40, -3, -41]);
    fill(g, sheen(g, -46, -40, s.metal));
    stroke(g, '#07050a', 0.8);
    gem(g, 0, -30, 4.8 + s.level * 0.2, s.cosmic ? s.rgb2 : s.rgb, s.metal, 6);
    g.strokeStyle = `rgba(${s.rgb2},0.95)`;
    g.lineWidth = 1;
    for (const [i, x] of [-28, 28].entries()) {
      runeMark(g, x, -37, 3.6, i);
      runeMark(g, x, -23, 3.6, i + 2);
    }
    vines(g, s, 21, -47, 0.8, -1);
    feet(g, s, 52, IRON);
  },
  lidShape(g) {
    g.beginPath();
    g.moveTo(-64, 0);
    g.lineTo(-64, -10);
    g.bezierCurveTo(-58, -34, -30, -38, 0, -38);
    g.bezierCurveTo(30, -38, 58, -34, 64, -10);
    g.lineTo(64, 0);
    g.closePath();
  },
  lidArt(g, s) {
    const trim = s.level >= 3 ? s.metal : IRON;
    // Spine of blades.
    for (let i = -4; i <= 4; i++) {
      const x = i * 9;
      const tall = 13 - Math.abs(i) * 1.5 + s.level;
      const y = -36 + Math.abs(i) * Math.abs(i) * 0.4;
      path(g, [x - 4, y + 2, x + i * 0.9, y - tall, x + 4, y + 2]);
      fill(g, sheen(g, y - tall, y, s.level >= 2 ? s.metal : IRON));
      stroke(g, '#07050a', 1);
    }
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -38, 0, () => {
      g.save();
      g.translate(0, -19);
      g.rotate(Math.PI / 2);
      planks(g, -20, -66, 40, 132, 5, ['#2b170b', '#74482a', '#9a6436'], 53);
      g.restore();
    }, 47);
    for (const x of [-46, -24, 16, 38]) {
      g.save();
      shape();
      g.clip();
      band(g, x, -40, 8, 40, IRON);
      for (let y = -30; y < -6; y += 8) rivet(g, x + 4, y, 1.4, s.metal);
      g.restore();
    }
    bevel(g, () => {
      g.beginPath();
      g.moveTo(-63, -9);
      g.bezierCurveTo(-57, -33, -30, -37, 0, -37);
      g.bezierCurveTo(30, -37, 57, -33, 63, -9);
    }, 3.4, trim);
    band(g, -65, -8, 130, 8, IRON);
    knotwork(g, -56, 56, -4, 2.2, s.metal);
    // Wings spread over the crown, about a stone eye.
    for (const d of [-1, 1] as const) {
      path(g, [d * 4, -24, d * 14, -32, d * 30, -31, d * 40, -22, d * 29, -23, d * 27, -16, d * 19, -20, d * 15, -13, d * 9, -18, d * 3, -12]);
      fill(g, sheen(g, -32, -12, s.level >= 1 ? s.metal : CHROME));
      stroke(g, '#07050a', 1.2);
      path(g, [d * 6, -23, d * 17, -28, d * 30, -28], false);
      stroke(g, 'rgba(0,0,0,0.5)', 1);
    }
    gem(g, 0, -20, 5.4, s.cosmic ? s.rgb2 : s.rgb, s.metal, 4);
    vines(g, s, 58, -9, 0.7, 1);
    if (s.level >= 3) finial(g, s, -43);
  },
};

// ---------------------------------------------------------------- Basketball: parquet, leather, rim and net

function pebbles(g: G, x0: number, y0: number, w: number, h: number): void {
  const r = rng(61);
  for (let y = y0; y < y0 + h; y += 3) {
    for (let x = x0; x < x0 + w; x += 3.2) {
      const px = x + r() * 2;
      const py = y + r() * 2;
      g.fillStyle = 'rgba(70,20,0,0.42)';
      g.fillRect(px, py, 1.5, 1.5);
      g.fillStyle = 'rgba(255,214,160,0.28)';
      g.fillRect(px - 0.6, py - 0.7, 1, 0.8);
    }
  }
}

const hoops: ThemeArt = {
  half: 60,
  height: 56,
  lid: 40,
  back(g, s) {
    // A glass backboard standing behind.
    const top = -126 - s.level * 2;
    const board = (): void => path(g, [-56, top, 56, top, 56, -68, -56, -68]);
    band(g, -5, -72, 10, 30, CHROME);
    board();
    const glass = g.createLinearGradient(-56, top, 56, -68);
    glass.addColorStop(0, 'rgba(225,245,255,0.42)');
    glass.addColorStop(0.45, `rgba(${s.rgb},0.20)`);
    glass.addColorStop(0.5, 'rgba(255,255,255,0.45)');
    glass.addColorStop(0.56, `rgba(${s.rgb},0.18)`);
    glass.addColorStop(1, 'rgba(160,210,255,0.28)');
    fill(g, glass);
    bevel(g, board, 4, s.level >= 2 ? s.metal : CHROME);
    path(g, [-19, top + 34, -19, top + 9, 19, top + 9, 19, top + 34]);
    stroke(g, '#08040f', 4.4);
    path(g, [-19, top + 34, -19, top + 9, 19, top + 9, 19, top + 34]);
    stroke(g, s.cosmic ? '#4dfff0' : '#ff3b30', 2.4);
    for (const x of [-49, 49]) for (const y of [top + 7, -75]) rivet(g, x, y, 2.2, s.metal);
    if (s.level >= 1) for (let x = -32; x <= 32; x += 16) gem(g, x, top, 2.2 + s.level * 0.2, s.rgb, s.metal, 4);
    vines(g, s, 56, top + 2, 0.8, -1);
  },
  body(g, s) {
    const trim = s.level >= 2 ? s.metal : CHROME;
    const shape = (): void => path(g, [-62, -56, 62, -56, 60, 0, -60, 0]);
    skin(g, s, shape, -56, 0, () => {
      // Parquet: squares of strips laid crosswise.
      const r = rng(71);
      const tones = ['#c8883f', '#b7742f', '#d99d52', '#a96a2a', '#cf9147'];
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 9; col++) {
          const x = -63 + col * 14;
          const y = -56 + row * 14;
          for (let i = 0; i < 4; i++) {
            g.fillStyle = tones[Math.floor(r() * tones.length)]!;
            if ((row + col) % 2) g.fillRect(x + i * 3.5, y, 3.5, 14);
            else g.fillRect(x, y + i * 3.5, 14, 3.5);
            g.fillStyle = 'rgba(60,25,0,0.5)';
            if ((row + col) % 2) g.fillRect(x + i * 3.5, y, 0.45, 14);
            else g.fillRect(x, y + i * 3.5, 14, 0.45);
          }
        }
      }
    }, 67);
    // Court paint: the key and the three-point arc.
    g.save();
    shape();
    g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.ellipse(0, -56, 47, 45, 0, 0, Math.PI);
    g.stroke();
    g.fillStyle = s.cosmic ? 'rgba(77,255,240,0.22)' : `rgba(${s.rgb},0.42)`;
    g.fillRect(-20, -56, 40, 34);
    g.strokeRect(-20, -56, 40, 34);
    g.beginPath();
    g.arc(0, -22, 12, 0, Math.PI);
    g.stroke();
    g.restore();
    band(g, -65, -57, 130, 7, trim);
    band(g, -63, -5, 126, 7, trim);
    for (const d of [-1, 1] as const) {
      band(g, d * 56 - 5, -57, 10, 58, trim);
      for (let y = -49; y < -4; y += 14) rivet(g, d * 56, y, 1.8, s.metal);
      gem(g, d * 40, -20, 3 + s.level * 0.45, s.cosmic ? s.rgb2 : s.rgb, s.metal, 8);
      if (s.level >= 1) star(g, d * 40, -38, 5.5, s.metal[2]);
    }
    vines(g, s, 51, -5, 0.85, 1);
    feet(g, s, 52, CHROME);
  },
  lidShape(g) {
    g.beginPath();
    g.moveTo(-64, 0);
    g.bezierCurveTo(-63, -52, 63, -52, 64, 0);
    g.closePath();
  },
  lidArt(g, s) {
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -39, 0, () => {
      const ball = g.createRadialGradient(-18, -30, 2, 0, -5, 76);
      ball.addColorStop(0, '#ffb15c');
      ball.addColorStop(0.4, '#e0701f');
      ball.addColorStop(1, '#6e2a05');
      g.fillStyle = ball;
      g.fillRect(-66, -42, 132, 42);
      pebbles(g, -64, -40, 128, 40);
    }, 73, () => pebbles(g, -64, -40, 128, 40));
    // The ball's seams.
    g.save();
    shape();
    g.clip();
    const seam = (trace: () => void): void => {
      trace();
      stroke(g, s.cosmic ? s.metal[0] : '#140702', 3.4);
      trace();
      stroke(g, s.cosmic ? s.metal[2] : 'rgba(255,190,130,0.25)', 1);
    };
    seam(() => path(g, [0, -42, 0, 0], false));
    for (const d of [-1, 1] as const) {
      seam(() => {
        g.beginPath();
        g.moveTo(d * 34, -38);
        g.bezierCurveTo(d * 20, -26, d * 25, -10, d * 46, 0);
      });
    }
    seam(() => {
      g.beginPath();
      g.moveTo(-64, -17);
      g.quadraticCurveTo(0, -27, 64, -17);
    });
    g.restore();
    band(g, -65, -7, 130, 7, s.level >= 2 ? s.metal : CHROME);
    for (let x = -56; x <= 56; x += 16) star(g, x, -3.5, 2.6, s.cosmic ? '#4dfff0' : `rgb(${s.rgb})`);
    vines(g, s, 56, -8, 0.8, 1);
    if (s.level >= 3) finial(g, s, -40);
  },
  live(g, s, t) {
    g.save();
    const sway = Math.sin(t / 620) * 1.6;
    // Net.
    g.lineCap = 'round';
    for (let i = 0; i <= 8; i++) {
      const top = -17 + i * 4.25;
      for (const lean of [-1, 1]) {
        const end = Math.max(-11, Math.min(11, top * 0.6 + lean * 8));
        g.beginPath();
        g.moveTo(top, -52);
        g.quadraticCurveTo((top + end) / 2 + sway, -38, end + sway, -20);
        stroke(g, i % 2 ? 'rgba(255,255,255,0.92)' : `rgba(${s.rgb2},0.9)`, 0.9);
      }
    }
    // Rim.
    bevel(g, () => {
      g.beginPath();
      g.ellipse(0, -53, 20, 5.2, 0, 0, Math.PI * 2);
    }, 3, s.level >= 3 ? s.metal : ['#6b1400', '#ff6a1f', '#ffd0a0']);
    band(g, -7, -62, 14, 6, CHROME);
    rivet(g, -3.5, -59, 1.3, s.metal);
    rivet(g, 3.5, -59, 1.3, s.metal);
    g.restore();
  },
};

// ---------------------------------------------------------------- America: a steamer trunk

/** A spread eagle of our own, in brass. */
function eagle(g: G, m: Ramp, size: number, rgb: string): void {
  g.save();
  g.scale(size, size);
  for (const d of [-1, 1] as const) {
    for (let i = 0; i < 6; i++) {
      const tipX = d * (34 - i * 3.6);
      const tipY = -17 + i * 4.6;
      g.beginPath();
      g.moveTo(d * 3, -5 + i * 1.3);
      g.quadraticCurveTo(d * (16 - i), -16 + i * 3, tipX, tipY);
      g.quadraticCurveTo(d * (18 - i * 2), tipY + 6, d * 3, 1 + i * 1.5);
      g.closePath();
      fill(g, sheen(g, tipY - 4, tipY + 8, m));
      stroke(g, '#1c0f00', 0.65);
    }
    path(g, [d * 2, 9, d * 9, 15, d * 7, 17]);
    stroke(g, m[1], 1.6);
  }
  path(g, [-7, 17, -4, 7, 4, 7, 7, 17, 3, 14, 0, 19, -3, 14]);
  fill(g, '#f6f1e4');
  stroke(g, '#1c0f00', 0.7);
  g.beginPath();
  g.ellipse(0, 2, 6, 9, 0, 0, Math.PI * 2);
  fill(g, sheen(g, -7, 11, m));
  stroke(g, '#1c0f00', 0.8);
  path(g, [-4, -2, 4, -2, 3, 6, 0, 9, -3, 6]);
  fill(g, `rgb(${rgb})`);
  stroke(g, m[2], 0.8);
  star(g, 0, 2, 2.4, '#ffffff');
  // Head, turned to the right.
  circle(g, 0.5, -10, 4.4);
  fill(g, '#fbf8ef');
  stroke(g, '#1c0f00', 0.7);
  path(g, [3.5, -12, 10, -9.5, 8, -6.5, 7, -8.5, 3.5, -7.5]);
  fill(g, '#ffc22e');
  stroke(g, '#3a1d00', 0.6);
  circle(g, 2, -10.8, 0.8);
  fill(g, '#160a00');
  g.restore();
}

function leatherStrap(g: G, x: number, y0: number, y1: number, m: Ramp): void {
  g.fillStyle = hgrad(g, x, x + 9, ['#2e1406', '#8a4a20', '#5a2b10']);
  g.fillRect(x, y0, 9, y1 - y0);
  g.strokeStyle = 'rgba(255,220,160,0.7)';
  g.lineWidth = 0.55;
  g.beginPath();
  for (let y = y0 + 1; y < y1 - 2; y += 3.4) {
    for (const sx of [x + 1.6, x + 7.4]) {
      g.moveTo(sx, y);
      g.lineTo(sx, y + 1.9);
    }
  }
  g.stroke();
  g.strokeStyle = '#160801';
  g.lineWidth = 1;
  g.strokeRect(x, y0, 9, y1 - y0);
  rivet(g, x + 4.5, y1 - 4, 1.5, m);
}

const usa: ThemeArt = {
  half: 62,
  height: 55,
  lid: 30,
  back(g, s) {
    // Two flag pennants furled out behind.
    for (const d of [-1, 1] as const) {
      g.save();
      g.translate(d * 48, -74);
      g.scale(d, 1);
      band(g, -1.5, -30, 3, 70, BRASS);
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(1.5, -26 + i * 5);
        g.bezierCurveTo(14, -32 + i * 5, 24, -16 + i * 5, 36, -23 + i * 5);
        g.lineTo(36, -18 + i * 5);
        g.bezierCurveTo(24, -11 + i * 5, 14, -27 + i * 5, 1.5, -21 + i * 5);
        g.closePath();
        fill(g, hgrad(g, 0, 36, i % 2 ? ['#f4efe2', '#bdb6a6', '#fffaf0'] : ['#d8262f', '#86101a', '#e83d42']));
      }
      path(g, [1.5, -27, 18, -27, 18, -11, 1.5, -11]);
      fill(g, '#14245e');
      for (const [x, y] of [[6, -23], [13, -23], [9.5, -19], [6, -15], [13, -15]] as const) star(g, x, y, 1.9, '#ffffff');
      star(g, 0, -33, 5, s.metal[2]);
      g.restore();
    }
  },
  body(g, s) {
    const brass = s.level >= 3 ? s.metal : BRASS;
    const shape = (): void => {
      g.beginPath();
      g.moveTo(-64, -55);
      g.lineTo(64, -55);
      g.lineTo(64, -9);
      g.quadraticCurveTo(64, 0, 54, 0);
      g.lineTo(-54, 0);
      g.quadraticCurveTo(-64, 0, -64, -9);
      g.closePath();
    };
    skin(g, s, shape, -55, 0, () => {
      for (let i = 0; i < 7; i++) {
        g.fillStyle = i % 2 ? '#e9e0cc' : '#b01e2b';
        g.fillRect(-66, -55 + i * (55 / 7), 132, 55 / 7 + 0.2);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(-66, -55 + (i + 1) * (55 / 7) - 0.8, 132, 0.8);
      }
      const r = rng(83);
      for (let i = 0; i < 380; i++) {
        g.fillStyle = i % 3 ? 'rgba(60,25,0,0.2)' : 'rgba(255,245,220,0.2)';
        g.fillRect(-64 + r() * 128, -55 + r() * 55, 0.5 + r() * 2, 0.5 + r());
      }
    }, 79, () => {
      for (let i = 1; i < 7; i += 2) {
        g.fillStyle = 'rgba(255,240,220,0.24)';
        g.fillRect(-66, -55 + i * (55 / 7), 132, 55 / 7);
      }
    });
    for (const x of [-42, 33]) leatherStrap(g, x, -55, 0, brass);
    band(g, -66, -56, 132, 7, brass);
    band(g, -58, -3, 116, 5, brass);
    for (let x = -60; x <= 60; x += 10) rivet(g, x, -52.5, 1.3, s.metal);
    // Lock plate with a great star.
    const plate = (): void => path(g, [-19, -49, 19, -49, 22, -34, 14, -14, 0, -7, -14, -14, -22, -34]);
    plate();
    fill(g, vgrad(g, -49, -7, s.cosmic ? ['#3a1588', '#12053a'] : ['#26408f', '#0d1a47']));
    bevel(g, plate, 2.6, brass);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.02 + (i / 8) * 0.96);
      star(g, Math.cos(a) * 17, -30 + Math.sin(a) * 17, 1.7, '#ffffff');
    }
    star(g, 0, -31, 12.5, sheenStar(g, brass), 5, 0.42);
    gem(g, 0, -30.5, 4 + s.level * 0.2, s.cosmic ? s.rgb2 : s.rgb, s.metal, 5);
    for (const d of [-1, 1] as const) {
      g.beginPath();
      g.moveTo(d * 65, -26);
      g.lineTo(d * 65, -8);
      g.quadraticCurveTo(d * 65, 2, d * 52, 2);
      g.lineTo(d * 46, 2);
      g.quadraticCurveTo(d * 54, -11, d * 65, -26);
      fill(g, sheen(g, -26, 2, brass));
      stroke(g, '#1c0f00', 1);
      rivet(g, d * 59, -5, 1.8, s.metal);
      path(g, [d * 65, -56, d * 48, -56, d * 65, -38]);
      fill(g, sheen(g, -56, -38, brass));
      stroke(g, '#1c0f00', 1);
      rivet(g, d * 60, -51, 1.6, s.metal);
    }
    vines(g, s, 30, -5, 0.6, 1);
    feet(g, s, 50, brass);
  },
  lidShape(g) {
    g.beginPath();
    g.moveTo(-65, 0);
    g.lineTo(-65, -16);
    g.quadraticCurveTo(-64, -29, -48, -29);
    g.quadraticCurveTo(0, -36, 48, -29);
    g.quadraticCurveTo(64, -29, 65, -16);
    g.lineTo(65, 0);
    g.closePath();
  },
  lidArt(g, s) {
    const brass = s.level >= 3 ? s.metal : BRASS;
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -33, 0, () => {
      g.fillStyle = vgrad(g, -33, 0, ['#2f4ea8', '#182d6e', '#0c163d']);
      g.fillRect(-68, -35, 136, 35);
      for (let row = 0; row < 4; row++) {
        for (let x = -60 + (row % 2) * 7; x <= 60; x += 14) star(g, x, -27 + row * 7, 2.5, '#f3efe4');
      }
    }, 89);
    for (const x of [-42, 33]) {
      g.save();
      shape();
      g.clip();
      leatherStrap(g, x, -36, 0, brass);
      g.restore();
      band(g, x - 1.5, -15, 12, 8, brass);
      path(g, [x + 2, -13, x + 7, -13, x + 7, -9, x + 2, -9]);
      stroke(g, '#2a1600', 1);
    }
    bevel(g, () => {
      g.beginPath();
      g.moveTo(-64, -3);
      g.lineTo(-64, -16);
      g.quadraticCurveTo(-63, -28, -48, -28);
      g.quadraticCurveTo(0, -35, 48, -28);
      g.quadraticCurveTo(63, -28, 64, -16);
      g.lineTo(64, -3);
    }, 3.2, brass);
    band(g, -66, -6, 132, 6, brass);
    vines(g, s, 60, -7, 0.75, 1);
    if (s.level >= 3) for (let i = -2; i <= 2; i++) star(g, i * 17, -49 + Math.abs(i) * 6 - (i === 0 ? 3 : 0), i === 0 ? 5 : 3.6, s.metal[2]);
    g.save();
    g.translate(0, -23);
    eagle(g, brass, 0.92 + s.level * 0.04, s.rgb);
    g.restore();
  },
};

function sheenStar(g: G, m: Ramp): CanvasGradient {
  return sheen(g, -44, -18, m);
}

// ---------------------------------------------------------------- Original: the inventor's contraption

export function cog(g: G, x: number, y: number, r: number, teeth: number, turn: number, m: Ramp): void {
  g.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a = turn + (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    for (const [k, rr] of [[0, r * 0.8], [0.16, r], [0.46, r], [0.62, r * 0.8]] as const) g.lineTo(x + Math.cos(a + step * k) * rr, y + Math.sin(a + step * k) * rr);
  }
  g.closePath();
  fill(g, sheen(g, y - r, y + r, m));
  stroke(g, '#150a02', 1);
  circle(g, x, y, r * 0.55);
  fill(g, m[0]);
  for (let i = 0; i < 4; i++) {
    const a = turn + (i / 4) * Math.PI * 2;
    path(g, [x, y, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62], false);
    stroke(g, m[1], r * 0.16);
  }
  rivet(g, x, y, r * 0.2, m);
}

function pipe(g: G, trace: () => void, m: Ramp): void {
  g.lineCap = 'butt';
  g.lineJoin = 'round';
  trace();
  stroke(g, '#140702', 9);
  trace();
  stroke(g, m[0], 7);
  trace();
  stroke(g, m[1], 4.6);
  g.save();
  g.translate(-0.9, -0.9);
  trace();
  stroke(g, m[2], 1.3);
  g.restore();
}

const original: ThemeArt = {
  half: 58,
  height: 54,
  lid: 40,
  back(g, s) {
    const brass = s.level >= 3 ? s.metal : BRASS;
    for (const d of [-1, 1] as const) {
      pipe(g, () => {
        g.beginPath();
        g.moveTo(d * 50, -10);
        g.lineTo(d * 71, -10);
        g.quadraticCurveTo(d * 75, -12, d * 75, -20);
        g.lineTo(d * 75, -80 - s.level * 3);
      }, COPPER);
      const y = -80 - s.level * 3;
      path(g, [d * 75 - 7, y - 9, d * 75 + 7, y - 9, d * 75 + 4, y + 1, d * 75 - 4, y + 1]);
      fill(g, sheen(g, y - 9, y + 1, brass));
      stroke(g, '#140702', 1);
      for (const yy of [-30, -62]) band(g, d * 75 - 5.5, yy, 11, 4, brass);
    }
    cog(g, -44, -82, 17 + s.level, 12, 0.1, brass);
    cog(g, 46, -76, 13 + s.level, 10, 0.3, COPPER);
  },
  body(g, s) {
    const brass = s.level >= 3 ? s.metal : BRASS;
    const shape = (): void => path(g, [-55, -54, 55, -54, 63, -44, 63, -10, 55, 0, -55, 0, -63, -10, -63, -44]);
    skin(g, s, shape, -54, 0, () => {
      g.fillStyle = vgrad(g, -54, 0, ['#d98a52', '#a44f29', '#6a2a14', '#8a3b1d']);
      g.fillRect(-66, -54, 132, 54);
      const r = rng(97);
      for (let i = 0; i < 300; i++) {
        g.fillStyle = i % 9 === 0 ? 'rgba(60,190,160,0.35)' : i % 2 ? 'rgba(255,210,170,0.16)' : 'rgba(40,10,0,0.22)';
        g.beginPath();
        g.arc(-64 + r() * 128, -54 + r() * 54, 0.4 + r() * 1.3, 0, Math.PI * 2);
        g.fill();
      }
    }, 101);
    for (const x of [-25, 25]) {
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(x - 1, -54, 2, 54);
      for (let y = -46; y < -4; y += 7) {
        rivet(g, x - 3.5, y, 1.2, brass);
        rivet(g, x + 3.5, y, 1.2, brass);
      }
    }
    band(g, -60, -56, 120, 8, brass);
    band(g, -58, -4, 116, 6, brass);
    for (let x = -52; x <= 52; x += 8) rivet(g, x, -52, 1.3, s.metal);
    // Vent louvres and a porthole that shows the charge inside.
    for (let y = -20; y <= -9; y += 4) {
      g.fillStyle = '#1a0802';
      g.fillRect(31, y, 24, 2.4);
      g.fillStyle = `rgba(${s.rgb},0.9)`;
      g.fillRect(32, y + 0.6, 22, 1);
    }
    circle(g, 0, -27, 17);
    const lens = g.createRadialGradient(-5, -32, 1, 0, -27, 17);
    lens.addColorStop(0, '#ffffff');
    lens.addColorStop(0.3, `rgb(${s.cosmic ? s.rgb2 : s.rgb})`);
    lens.addColorStop(1, '#10061c');
    fill(g, lens);
    bevel(g, () => circle(g, 0, -27, 17.5), 4.6, brass);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rivet(g, Math.cos(a) * 17.5, -27 + Math.sin(a) * 17.5, 1.1, s.metal);
    }
    vines(g, s, 22, -4, 0.6, 1);
    feet(g, s, 48, brass);
  },
  lidShape(g) {
    g.beginPath();
    g.moveTo(-62, 0);
    g.lineTo(-62, -10);
    g.lineTo(-46, -18);
    g.bezierCurveTo(-40, -46, 40, -46, 46, -18);
    g.lineTo(62, -10);
    g.lineTo(62, 0);
    g.closePath();
  },
  lidArt(g, s) {
    const brass = s.level >= 3 ? s.metal : BRASS;
    // Antenna with a bulb.
    band(g, -1.5, -53, 3, 16, brass);
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -39, 0, () => {
      g.fillStyle = vgrad(g, -39, 0, ['#f0c468', '#b07f2a', '#5d3b0c', '#8c6018']);
      g.fillRect(-66, -42, 132, 42);
      for (let x = -40; x <= 40; x += 10) {
        g.beginPath();
        g.moveTo(x * 0.4, -38);
        g.quadraticCurveTo(x * 1.05, -30, x * 1.1, -8);
        stroke(g, 'rgba(50,25,0,0.55)', 1.2);
      }
    }, 103);
    band(g, -63, -9, 126, 9, brass);
    for (let x = -56; x <= 56; x += 9) rivet(g, x, -4.5, 1.5, s.metal);
    bevel(g, () => {
      g.beginPath();
      g.moveTo(-46, -18);
      g.bezierCurveTo(-40, -46, 40, -46, 46, -18);
    }, 2.8, brass);
    cog(g, -38, -15, 11, 10, 0.2, brass);
    cog(g, 39, -14, 9, 9, 0, COPPER);
    // Skylight.
    circle(g, 0, -21, 10);
    fill(g, `rgb(${s.rgb})`);
    circle(g, -3, -24, 3.4);
    fill(g, 'rgba(255,255,255,0.75)');
    bevel(g, () => circle(g, 0, -21, 10.5), 3.4, brass);
    path(g, [-10, -21, 10, -21], false);
    stroke(g, brass[0], 1.4);
    path(g, [0, -31, 0, -11], false);
    stroke(g, brass[0], 1.4);
    vines(g, s, 58, -9, 0.7, 1);
    if (s.level >= 3) finial(g, s, -50);
    else gem(g, 0, -54, 4, s.rgb, brass);
  },
  live(g, s, t) {
    g.save();
    const brass = s.level >= 3 ? s.metal : BRASS;
    const turn = t / 1100;
    cog(g, -47, -20, 12.5, 11, turn, brass);
    cog(g, -35, -36, 8, 8, -turn * 1.55 + 0.35, COPPER);
    // Pressure gauge.
    circle(g, 43, -37, 9.5);
    fill(g, '#f3ead0');
    bevel(g, () => circle(g, 43, -37, 9.8), 2.6, brass);
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (0.8 + (i / 8) * 1.4);
      path(g, [43 + Math.cos(a) * 6, -37 + Math.sin(a) * 6, 43 + Math.cos(a) * 8, -37 + Math.sin(a) * 8], false);
      stroke(g, i > 6 ? '#d0201a' : '#2a1a0a', 0.8);
    }
    const needle = Math.PI * (1.25 + Math.sin(t / 430) * 0.14 + Math.sin(t / 97) * 0.02);
    path(g, [43, -37, 43 + Math.cos(needle) * 7.2, -37 + Math.sin(needle) * 7.2], false);
    stroke(g, '#b01010', 1.3);
    rivet(g, 43, -37, 1.6, brass);
    g.restore();
  },
};

// ---------------------------------------------------------------- Universal: all five about a prism

const FACETS = ['70,150,255', '255,140,60', '255,120,40', '235,60,70', '210,160,60'] as const;

/** Little emblems of the five themes. */
export function emblem(g: G, k: number, x: number, y: number, s: Style): void {
  if (k === 0) gem(g, x, y, 4, '80,170,255', s.metal, 5);
  else if (k === 1) {
    path(g, [x - 8, y - 3, x - 2, y - 5, x, y - 1, x + 2, y - 5, x + 8, y - 3, x + 4, y - 1, x + 4, y + 3, x + 1, y + 1, x, y + 6, x - 1, y + 1, x - 4, y + 3, x - 4, y - 1]);
    fill(g, sheen(g, y - 5, y + 6, CHROME));
    stroke(g, '#08040f', 0.8);
  } else if (k === 2) {
    circle(g, x, y, 5.8);
    fill(g, '#e8751f');
    stroke(g, '#1c0902', 1);
    g.beginPath();
    g.moveTo(x - 6, y);
    g.lineTo(x + 6, y);
    g.moveTo(x, y - 6);
    g.lineTo(x, y + 6);
    g.moveTo(x - 4, y - 4);
    g.quadraticCurveTo(x, y, x - 4, y + 4);
    g.moveTo(x + 4, y - 4);
    g.quadraticCurveTo(x, y, x + 4, y + 4);
    stroke(g, '#1c0902', 0.7);
  } else if (k === 3) {
    star(g, x, y, 6.6, '#ffffff');
    star(g, x, y, 4, '#e0283a');
  } else cog(g, x, y, 6, 8, 0.2, BRASS);
}

const TRIS: readonly (readonly [readonly number[], string])[] = [
  [[-64, -56, -33, -56, -58, -22], '80,170,255'],
  [[-58, -22, -33, -56, -20, -18, -40, 0], '190,205,230'],
  [[-40, 0, -20, -18, 20, -18, 40, 0], '255,140,50'],
  [[58, -22, 33, -56, 20, -18, 40, 0], '240,60,80'],
  [[64, -56, 33, -56, 58, -22], '230,180,70'],
];

const FACES: readonly (readonly [readonly number[], string])[] = [
  [[-65, -9, -44, -30, -34, -8], '80,170,255'],
  [[-44, -30, -18, -40, -34, -8], '190,205,230'],
  [[-34, -8, -18, -40, 0, -8], '150,110,255'],
  [[-18, -40, 18, -40, 0, -8], '255,255,255'],
  [[0, -8, 18, -40, 34, -8], '255,140,50'],
  [[18, -40, 44, -30, 34, -8], '240,60,80'],
  [[34, -8, 44, -30, 65, -9], '230,180,70'],
];

/** Cut crystal faces, each lit from its first corner. */
function facet(g: G, faces: readonly (readonly [readonly number[], string])[], alpha: number): void {
  for (const [pts, c] of faces) {
    path(g, pts);
    const gr = g.createLinearGradient(pts[0]!, pts[1]!, pts[4]!, pts[5]!);
    gr.addColorStop(0, `rgba(${c},${alpha})`);
    gr.addColorStop(1, `rgba(${c},${alpha * 0.25})`);
    fill(g, gr);
    stroke(g, 'rgba(255,255,255,0.5)', 0.9);
  }
}

const universal: ThemeArt = {
  half: 61,
  height: 56,
  lid: 40,
  back(g, s) {
    // Five shards fanned behind, one for each kind of chest.
    FACETS.forEach((_, i) => {
      const c = ['80,170,255', '185,200,220', '255,140,50', '240,60,80', '230,180,70'][i]!;
      const a = -Math.PI / 2 + (i - 2) * 0.46;
      const len = 66 - Math.abs(i - 2) * 1 + s.level * 3;
      const bx = 0;
      const by = -62;
      const tx = bx + Math.cos(a) * len;
      const ty = by + Math.sin(a) * len;
      const nx = -Math.sin(a) * 8;
      const ny = Math.cos(a) * 8;
      const mx = bx + Math.cos(a) * len * 0.72;
      const my = by + Math.sin(a) * len * 0.72;
      path(g, [bx, by, mx + nx, my + ny, tx, ty, mx - nx, my - ny]);
      const gr = g.createLinearGradient(bx, by, tx, ty);
      gr.addColorStop(0, `rgba(${c},0.35)`);
      gr.addColorStop(0.75, `rgba(${c},0.95)`);
      gr.addColorStop(1, '#ffffff');
      fill(g, gr);
      stroke(g, s.metal[1], 1.2);
      path(g, [bx, by, tx, ty], false);
      stroke(g, 'rgba(255,255,255,0.65)', 0.9);
    });
  },
  body(g, s) {
    const shape = (): void => path(g, [-64, -56, 64, -56, 58, -22, 40, 0, -40, 0, -58, -22]);
    skin(g, s, shape, -56, 0, () => {
      g.fillStyle = vgrad(g, -56, 0, ['#3b4256', '#1b1f2e', '#0c0e18']);
      g.fillRect(-66, -56, 132, 56);
      // Cut facets, each with a breath of one theme's colour.
      facet(g, TRIS, 0.28);
    }, 107, () => facet(g, TRIS, 0.24));
    // Seams of prismatic metal along the cuts.
    for (const d of [-1, 1] as const) {
      bevel(g, () => path(g, [d * 33, -55, d * 58, -22], false), 1.8, s.metal);
      bevel(g, () => path(g, [d * 33, -55, d * 20, -18, d * 40, -1], false), 2.2, s.metal);
    }
    emblem(g, 0, -50 + 3, -38, s);
    emblem(g, 1, -36, -22, s);
    emblem(g, 2, 0, -8, s);
    emblem(g, 3, 36, -22, s);
    emblem(g, 4, 47, -38, s);
    band(g, -66, -57, 132, 7, s.metal);
    band(g, -42, -3, 84, 5, s.metal);
    for (const x of [-56, -38, 38, 56]) rivet(g, x, -53.5, 1.6, s.metal);
    const frame = (): void => path(g, [0, -54, 22, -33, 0, -13, -22, -33]);
    frame();
    fill(g, '#0a0618');
    bevel(g, frame, 3.2, s.metal);
    vines(g, s, 20, -54, 0.65, -1);
    for (const d of [-1, 1] as const) {
      path(g, [d * 66, -57, d * 52, -57, d * 58, -24, d * 63, -30]);
      fill(g, sheen(g, -57, -24, s.metal));
      stroke(g, '#0b0712', 1);
    }
    feet(g, s, 38, s.metal);
  },
  lidShape(g) {
    path(g, [-65, 0, -65, -9, -44, -30, -18, -40, 18, -40, 44, -30, 65, -9, 65, 0]);
  },
  lidArt(g, s) {
    const shape = (): void => this.lidShape(g);
    skin(g, s, shape, -40, 0, () => {
      g.fillStyle = '#242a3d';
      g.fillRect(-68, -42, 136, 42);
      facet(g, FACES, 0.75);
    }, 109, () => facet(g, FACES, 0.34));
    bevel(g, () => path(g, [-64, -8, -44, -29, -18, -39, 18, -39, 44, -29, 64, -8], false), 3.2, s.metal);
    band(g, -66, -7, 132, 7, s.metal);
    FACETS.forEach((_, i) => gem(g, (i - 2) * 24, -3.5, 2.2, MANA[[1, 0, 3, 4, 2][i]!]!, s.metal, 4));
    vines(g, s, 58, -9, 0.75, 1);
    if (s.level >= 3) finial(g, s, -43);
    else gem(g, 0, -41, 4.5, s.rgb, s.metal, 6);
  },
  live(g, s, t) {
    g.save();
    // The prismatic core, turning through every colour.
    const hue = (t / 18) % 360;
    const pulse = 1 + Math.sin(t / 340) * 0.07;
    const pts = [0, -49, 14, -33, 0, -17, -14, -33].map((v, i) => (i % 2 ? (v + 33) * pulse - 33 : v * pulse));
    for (let i = 0; i < 4; i++) {
      const j = ((i + 1) % 4) * 2;
      path(g, [0, -33, pts[i * 2]!, pts[i * 2 + 1]!, pts[j]!, pts[j + 1]!]);
      fill(g, `hsl(${Math.round(hue + i * 72)},95%,${[76, 56, 44, 66][i]}%)`);
      stroke(g, 'rgba(255,255,255,0.85)', 0.7);
    }
    star(g, 0, -33, 9 * pulse, 'rgba(255,255,255,0.95)', 4, 0.14, t / 900);
    g.restore();
  },
};

export const THEMES: Record<ChestTheme, ThemeArt> = { magic, scrolls, hoops, usa, original, universal };
