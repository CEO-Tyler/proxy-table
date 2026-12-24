// The first store's showpiece entrances, restaged. Six share a themed scene; six have their own.
import { disc, glint, lines, lit, oval, poly, radial, shine, star, streak, TAU, type C } from '../art/kit.js';
import { tierOf } from '../rarity.js';
import type { GroundCosmetic } from '../types.js';
import { cinema, lookOf, sceneNamed, type Look, type Scene } from './cinema.js';
import { out, part, pop } from './kit.js';

const fading = (c: C, alpha: number, draw: () => void): void => {
  if (alpha <= 0.01) return;
  c.save();
  c.globalAlpha *= Math.min(1, alpha);
  draw();
  c.restore();
};
function ring(c: C, x: number, y: number, rx: number, ry: number, width: number, color: string): void {
  if (rx <= 0 || ry <= 0 || width <= 0) return;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.stroke();
}

const seal: Scene = {
  name: 'Seal',
  blurb: 'A golden rune circle writes itself, spins up and ignites.',
  set(fx, look) {
    const { u, cx, p, k, s } = fx;
    const y = fx.r.y + fx.r.height - 8 * p;
    const draw = out(part(k, 0.02, 0.36));
    const flat = 0.42;
    fading(u, 1 - part(k, 0.8, 0.96), () => {
      for (const [radius, width, way] of [[165, 4, 1], [138, 2, -1], [92, 3, 1]] as const) {
        u.strokeStyle = look.a;
        u.lineWidth = width * p;
        u.beginPath();
        u.ellipse(cx, y, radius * p, radius * flat * p, 0, way * s, way * s + TAU * draw);
        u.stroke();
      }
      // A six-pointed seal turning inside.
      for (const offset of [0, TAU / 6]) {
        const pts: number[] = [];
        for (let i = 0; i <= 3; i++) {
          const a = offset + s * 0.8 + (i / 3) * TAU;
          pts.push(cx + Math.cos(a) * 138 * p * draw, y + Math.sin(a) * 138 * flat * p * draw);
        }
        lines(u, look.b, 2.4 * p, pts);
      }
      for (let i = 0; i < 24; i++) {
        if (i / 24 > draw) break;
        const a = (i / 24) * TAU - s * 0.6;
        const x = cx + Math.cos(a) * 152 * p;
        const yy = y + Math.sin(a) * 152 * flat * p;
        lines(u, '#fff6d0', 2 * p, i % 3 === 0 ? [x - 4 * p, yy - 5 * p, x + 4 * p, yy, x - 4 * p, yy + 5 * p] : i % 3 === 1 ? [x, yy - 6 * p, x, yy + 6 * p, x + 5 * p, yy - 2 * p] : [x - 4 * p, yy + 5 * p, x, yy - 5 * p, x + 4 * p, yy + 5 * p]);
      }
    });
    shine(u, cx, y, 150 * p * draw, look.ra, 0.5 * (1 - part(k, 0.6, 0.9)));
  },
  act(fx, look) {
    const { o, cx, p, k, s } = fx;
    const up = out(part(k, 0.4, 0.56)) * (1 - part(k, 0.68, 0.9));
    if (up <= 0) return;
    lit(o, () => {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + s;
        const x = cx + Math.cos(a) * 130 * p;
        const y = fx.r.y + fx.r.height - 8 * p + Math.sin(a) * 55 * p;
        streak(o, x, y - 190 * p * up, x, y, 13 * p, look.ra, up);
        glint(o, x, y - 190 * p * up, 12 * p * up);
      }
    });
  },
};

const coins: Scene = {
  name: 'Coins',
  blurb: 'The vault bursts and it rains gold until the table rings.',
  act(fx) {
    const { o, u, r, cx, p, k, s, rand } = fx;
    const floor = r.y + r.height;
    shine(u, cx, floor, 160 * p * part(k, 0.3, 0.5) * (1 - part(k, 0.75, 0.95)), '255,200,60', 0.8);
    const coin = (c: C, x: number, y: number, size: number, turn: number): void => {
      const w = Math.max(0.15, Math.abs(Math.cos(turn))) * size;
      oval(c, x, y, w, size, radial(c, x, y, size * 1.3, [[0, '#fff6c0'], [0.5, '#f0b828'], [1, '#8a5a06']]), '#5a3a00', 1.4 * p);
      oval(c, x, y, w * 0.6, size * 0.6, 'rgba(0,0,0,0)', '#ffe070', 1.4 * p);
    };
    // The heap that builds.
    const heap = out(part(k, 0.4, 0.8));
    for (let i = 0; i < 46; i++) {
      if (i / 46 > heap) break;
      const spread = (rand[i]! - 0.5) * 2;
      coin(o, cx + spread * 120 * p, floor + 8 * p - (1 - Math.abs(spread)) * rand[i + 46]! * 34 * p, 10 * p, rand[i + 92]! * 2 - 1);
    }
    const rain = part(k, 0.08, 0.2) * (1 - part(k, 0.74, 0.88));
    fading(o, rain, () => {
      for (let i = 0; i < 70; i++) {
        const q = (rand[(i + 20) % 200]! + s * (0.8 + rand[(i + 90) % 200]! * 0.5)) % 1;
        const x = cx + (rand[(i + 140) % 200]! - 0.5) * 330 * p;
        const y = floor - 260 * p + q * 270 * p;
        coin(o, x, y, (6 + rand[i]! * 6) * p, s * 9 + i);
        if (i % 6 === 0) glint(o, x, y, 16 * p * Math.max(0, Math.sin(s * 9 + i)), '255,240,170');
      }
    });
  },
};

const digital: Scene = {
  name: 'Digital',
  blurb: 'The card is scanned, broken into code and compiled back.',
  act(fx, look) {
    const { o, u, r, cx, cy, p, k, s, rand } = fx;
    const live = part(k, 0.02, 0.12) * (1 - part(k, 0.78, 0.94));
    fading(u, live, () => {
      for (let i = -8; i <= 8; i++) {
        lines(u, 'rgba(60,255,150,0.35)', 1.2 * p, [cx + i * 24 * p, r.y + r.height + 40 * p, cx + i * 7 * p, cy]);
        const q = ((i + 8) / 17 + s * 0.6) % 1;
        const y = cy + q * q * 120 * p;
        lines(u, `rgba(60,255,150,${q * 0.6})`, 1.2 * p, [cx - 200 * p, y, cx + 200 * p, y]);
      }
      u.fillStyle = 'rgba(120,255,180,0.85)';
      u.font = `bold ${Math.max(4, 13 * p).toFixed(1)}px monospace`;
      u.textAlign = 'center';
      for (let col = 0; col < 16; col++) {
        for (let j = 0; j < 7; j++) {
          const q = (rand[col]! + s * (0.7 + rand[col + 20]! * 0.6) - j * 0.07 + 2) % 1;
          fading(u, 1 - j / 7, () => u.fillText(rand[(col * 9 + j + Math.floor(s * 8)) % 200]! > 0.5 ? '1' : '0', cx + (col - 7.5) * 20 * p, r.y - 130 * p + q * 280 * p));
        }
      }
    });
    // Voxels fly in and lock onto the card, then a scan passes.
    for (let i = 0; i < 90; i++) {
      const q = out(part(k, 0.06 + rand[i]! * 0.2, 0.4));
      if (q >= 1 || q <= 0) continue;
      const tx = r.x + (i % 9) * (r.width / 9);
      const ty = r.y + Math.floor(i / 9) * (r.height / 10);
      const x = tx + (1 - q) * (rand[i + 40]! - 0.5) * 340 * p;
      const y = ty + (1 - q) * (rand[i + 80]! - 0.5) * 300 * p;
      o.fillStyle = i % 5 ? look.a : '#ffffff';
      o.fillRect(x, y, (r.width / 9) * 0.8, (r.height / 10) * 0.8);
    }
    const scan = part(k, 0.42, 0.68);
    if (scan > 0 && scan < 1) {
      const y = r.y + r.height * scan;
      lit(o, () => streak(o, cx - 80 * p, y, cx + 80 * p, y, 13 * p, look.ra, 1));
      lines(o, '#ffffff', 2 * p, [r.x - 10 * p, y, r.x + r.width + 10 * p, y]);
    }
  },
};

const hyperspace: Scene = {
  name: 'Hyperspace',
  blurb: 'Stars stretch to lines, and your card drops out of the jump.',
  act(fx, look) {
    const { o, u, cx, cy, p, k, s, rand } = fx;
    const jump = part(k, 0.02, 0.4);
    const gone = part(k, 0.4, 0.62);
    disc(u, cx, cy, 250 * p, radial(u, cx, cy, 250 * p, [[0, `rgba(4,8,30,${0.9 * jump * (1 - gone)})`], [1, 'rgba(4,8,30,0)']]));
    lit(u, () => {
      for (let i = 0; i < 110; i++) {
        const a = rand[i]! * TAU;
        const q = (rand[i + 80]! + s * (0.6 + jump * 1.6)) % 1;
        const far = (240 - q * 220) * p;
        const long = (6 + jump * jump * 90) * p * (1 - gone);
        streak(u, cx + Math.cos(a) * (far + long), cy + Math.sin(a) * (far + long), cx + Math.cos(a) * far, cy + Math.sin(a) * far, 2.6 * p, i % 3 ? '200,225,255' : look.ra, q * (1 - part(k, 0.7, 0.9)));
      }
    });
    if (k < 0.4) shine(o, cx, cy, 90 * p * jump, '255,255,255', jump);
    for (let i = 0; i < 4; i++) {
      const q = part(k, 0.4 + i * 0.04, 0.66 + i * 0.05);
      if (q > 0 && q < 1) lit(o, () => ring(o, cx, cy, (20 + q * 210) * p, (20 + q * 210) * p, (10 - 8 * q) * p, `rgba(${i % 2 ? look.ra : '190,220,255'},${1 - q})`));
    }
  },
};

const coronation: Scene = {
  name: 'Coronation',
  blurb: 'Velvet, trumpets of light, and a jewelled crown coming down.',
  act(fx) {
    const { o, u, r, cx, p, k, s } = fx;
    const floor = r.y + r.height;
    const inn = out(part(k, 0.02, 0.26));
    const leave = part(k, 0.82, 0.96);
    fading(u, 1 - leave, () => {
      poly(u, [cx - 40 * p, floor - 10 * p, cx + 40 * p, floor - 10 * p, cx + 110 * p * inn, floor + 90 * p, cx - 110 * p * inn, floor + 90 * p], '#8a0c24', '#e8c060', 4 * p);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 5; i++) {
          const x = cx + side * (178 - 84 * inn + i * 13) * p;
          poly(u, [x, r.y - 110 * p, x + side * 16 * p, r.y - 104 * p, x + side * (20 + Math.sin(s * 2 + i) * 4) * p, floor + 30 * p, x + side * 2 * p, floor + 30 * p], i % 2 ? '#7a0a20' : '#a81430');
        }
      }
    });
    lit(u, () => {
      for (let i = -3; i <= 3; i++) {
        const open = part(k, 0.3, 0.5) * (1 - leave);
        poly(u, [cx, r.y - 60 * p, cx + (i * 70 - 20) * p, r.y - 270 * p, cx + (i * 70 + 20) * p, r.y - 270 * p], `rgba(255,220,120,${0.22 * open})`);
      }
    });
    const come = out(part(k, 0.1, 0.42));
    fading(o, part(k, 0.08, 0.18) * (1 - leave), () => {
      o.save();
      o.translate(cx, r.y - 30 * p - (1 - come) * 210 * p);
      o.scale(p * (1 + 0.12 * pop(part(k, 0.4, 0.55))), p * (1 + 0.12 * pop(part(k, 0.4, 0.55))));
      shine(o, 0, -14, 90, '255,210,90', 0.9);
      poly(o, [-58, 22, -68, -38, -34, -10, -18, -52, 0, -18, 18, -52, 34, -10, 68, -38, 58, 22], radial(o, -20, -30, 120, [[0, '#fff2a8'], [0.45, '#e8b028'], [1, '#7a5206']]), '#3a2600', 3);
      poly(o, [-58, 18, 58, 18, 54, 38, -54, 38], '#c88a14', '#3a2600', 3);
      oval(o, 0, 4, 44, 14, '#8a0c24');
      for (const [x, y, hue] of [[-68, -40, '#ff4d6d'], [-18, -54, '#4a9dff'], [18, -54, '#4a9dff'], [68, -40, '#ff4d6d']] as const) disc(o, x, y, 7, hue, '#ffffff', 2);
      for (let i = -2; i <= 2; i++) disc(o, i * 22, 28, i ? 5 : 8, i % 2 ? '#3bceac' : '#e8243c', '#fff2a8', 2);
      glint(o, -30, -20, 26 * Math.max(0, Math.sin(s * 5)));
      glint(o, 36, 24, 22 * Math.max(0, Math.sin(s * 5 + 2)));
      o.restore();
    });
  },
};

const goat: Scene = {
  name: 'GOAT',
  blurb: 'A golden goat rises behind your card and stares the whole table down.',
  set(fx) {
    const { u, cx, r, p, k, s } = fx;
    const live = part(k, 0.25, 0.45) * (1 - part(k, 0.8, 0.95));
    lit(u, () => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + s * 0.6;
        poly(u, [cx, r.y - 30 * p, cx + Math.cos(a - 0.07) * 250 * p, r.y - 30 * p + Math.sin(a - 0.07) * 250 * p, cx + Math.cos(a + 0.07) * 250 * p, r.y - 30 * p + Math.sin(a + 0.07) * 250 * p], `rgba(255,205,80,${0.3 * live})`);
      }
    });
  },
  act(fx) {
    const { o, u, r, cx, p, k, s } = fx;
    const rise = out(part(k, 0.12, 0.46));
    const leave = part(k, 0.84, 0.98);
    fading(u, part(k, 0.1, 0.2) * (1 - leave), () => {
      u.save();
      u.translate(cx, r.y + 50 * p - rise * 108 * p);
      u.scale(p * 1.25, p * 1.25);
      const gold = radial(u, -14, -30, 110, [[0, '#fff6c0'], [0.5, '#f0bc34'], [1, '#8a5c08']]);
      for (const side of [-1, 1]) {
        poly(u, [side * 10, -44, side * 26, -82, side * 56, -92, side * 70, -68, side * 56, -76, side * 40, -68, side * 30, -40], '#f4ecd4', '#5a4410', 3);
        for (let i = 0; i < 4; i++) lines(u, '#9a8450', 2, [side * (18 + i * 9), -66 - i * 7, side * (28 + i * 9), -58 - i * 6]);
        poly(u, [side * 30, -30, side * 74, -26 + Math.sin(s * 4) * 3, side * 36, -8], gold, '#5a3a00', 3);
      }
      poly(u, [-38, -40, -14, -54, 14, -54, 38, -40, 30, 6, 20, 38, 0, 50, -20, 38, -30, 6], gold, '#5a3a00', 3.4);
      // Shades down, chin up.
      poly(u, [-35, -22, -5, -20, -8, -4, -30, -6], '#101014', '#ffffff', 1.6);
      poly(u, [35, -22, 5, -20, 8, -4, 30, -6], '#101014', '#ffffff', 1.6);
      lines(u, '#101014', 4, [-6, -18, 6, -18]);
      lines(u, '#ffffff', 2.4, [-28, -18, -18, -10], [12, -18, 22, -10]);
      oval(u, 0, 26, 17, 13, '#fff0c0', '#5a3a00', 2.4);
      for (const side of [-1, 1]) oval(u, side * 6, 22, 2.6, 3.6, '#3a2400');
      lines(u, '#3a2400', 2.4, [-9, 32, 0, 35, 11, 29]);
      poly(u, [-12, 42, 0, 78, 12, 42], '#f4ecd4', '#5a4410', 2.6);
      u.restore();
    });
    if (k > 0.46) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + s;
        fading(o, (1 - leave) * part(k, 0.46, 0.55), () => star(o, cx + Math.cos(a) * 118 * p, r.y + 40 * p + Math.sin(a) * 130 * p, (9 + (i % 3) * 4) * p, '#ffe27a', '#7a5206'));
      }
      glint(o, cx + 26 * p, r.y - 72 * p, 46 * p * (1 - part(k, 0.46, 0.66)));
    }
  },
};

const STAGE: Record<string, readonly [Scene, string, string, string]> = {
  'ground-molten-rift': [sceneNamed('Oblivion Gate'), '#ff7a2a', '#ffd04a', '#2a0a02'],
  'ground-arcane-circle': [seal, '#ffd86b', '#fff3c4', '#3a2600'],
  'ground-event-horizon': [sceneNamed('Planar Rift'), '#b06bff', '#4dfff0', '#10042a'],
  'ground-slam-dunk': [sceneNamed('Posterizer'), '#ff8a2a', '#ffd23f', '#2a1002'],
  'ground-buzzer-beater': [sceneNamed('Final Horn'), '#ff3b4a', '#ffffff', '#2a0408'],
  'ground-fireworks': [sceneNamed('Banner Night'), '#4a9dff', '#ffd23f', '#061c36'],
  'ground-meteor': [sceneNamed('Sky Fall'), '#ff6a3a', '#ffd06a', '#2a0804'],
  'ground-coin-shower': [coins, '#ffd23f', '#fff2b0', '#3a2600'],
  'ground-digitize': [digital, '#4dff9a', '#d0ffe4', '#04200f'],
  'ground-hyperspace': [hyperspace, '#7ab8ff', '#e8f4ff', '#04081e'],
  'ground-coronation': [coronation, '#ffd23f', '#ff4d6d', '#2a0410'],
  'ground-goat': [goat, '#ffd23f', '#ffffff', '#2a1c00'],
};

/** A first-store entrance restaged, if it sits at Epic or higher and has a scene. */
export function restage(item: GroundCosmetic): GroundCosmetic {
  const found = STAGE[item.id];
  if (!found || tierOf(item.rarity) < 4) return item;
  const [scene, a, b, d] = found;
  const look: Look = lookOf(a, b, d, tierOf(item.rarity));
  return cinema(item.id.slice('ground-'.length), item.name, item.rarity, item.blurb, scene, look);
}

