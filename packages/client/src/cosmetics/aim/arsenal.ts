// Attack lines: weapons, beams and beasts.
import { line, path, stroke, TAU, type Shot } from './kit.js';
import { dot, poly, sparkle, text } from '../frames/kit.js';

const at = (c: CanvasRenderingContext2D, x: number, y: number, angle: number, draw: () => void): void => {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  draw();
  c.restore();
};
const slash = (c: CanvasRenderingContext2D, x: number, y: number, angle: number, len: number, color: string, width: number): void =>
  at(c, x, y, angle, () => poly(c, 1, [-len, 0, 0, -width, len, 0, 0, width], color));
const shards = ({ b, rand }: Shot, k: number, n: number, draw: (x: number, y: number, i: number, a: number) => void): void => {
  for (let i = 0; i < n; i++) {
    const a = rand[i]! * TAU;
    const d = (1 - (1 - k) ** 3) * (40 + rand[i + 40]! * 80);
    draw(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, i, a);
  }
};

const katana = line({
  id: 'katana',
  name: 'Iaijutsu',
  rarity: 'legendary',
  blurb: 'One breath, one step, one cut.',
  aim: (z) => {
    path(z, 0, 1, 0);
    stroke(z.c, '#e8f4ff88', 1.5);
    slash(z.c, z.b.x, z.b.y, -0.7, 34 + Math.sin(z.s * 4) * 6, '#ffffff99', 2);
  },
  fly: (z, k) => {
    const p = z.at(Math.min(1, k * k * 1.3));
    path(z, 0, Math.min(1, k * k * 1.3), 0);
    stroke(z.c, '#fff', 3 * (1 - k));
    at(z.c, p.x, p.y, z.angle, () => poly(z.c, 1, [-44, -3, 10, -5, 26, 0, 10, 2, -44, 3], '#eaf4ff', '#6c7f99', 1));
  },
  hit: (z, k) => {
    slash(z.c, z.b.x, z.b.y, -0.7, 120 * Math.min(1, k * 5), '#fff', 8 * (1 - k));
    if (k > 0.2) slash(z.c, z.b.x, z.b.y, 0.6, 100 * Math.min(1, (k - 0.2) * 6), '#ff5470', 6 * (1 - k));
    shards(z, k, 16, (x, y, i, a) => slash(z.c, x, y, a, 9 * (1 - k), i % 2 ? '#fff' : '#ff9aad', 2));
  },
});

const harpoon = line({
  id: 'harpoon',
  name: 'Harpoon',
  rarity: 'rare',
  blurb: 'Stick it and reel it.',
  aim: (z) => {
    path(z, 0, 1, 0, (q) => Math.sin(q * 30) * 2);
    stroke(z.c, '#c9a36a', 3);
    at(z.c, z.b.x, z.b.y, z.angle, () => poly(z.c, 1, [14, 0, -10, -10, -4, 0, -10, 10], '#cfd8e6', '#404a5a', 1.5));
  },
  fly: (z, k) => {
    path(z, 0, k, 0, (q) => Math.sin(q * 30 + k * 20) * 9 * (1 - q));
    stroke(z.c, '#c9a36a', 3);
    const p = z.at(k);
    at(z.c, p.x, p.y, z.angle, () => poly(z.c, 1.5, [18, 0, -8, -11, -3, -3, -26, -3, -26, 3, -3, 3, -8, 11], '#dfe6f2', '#404a5a', 1));
  },
  hit: (z, k) => {
    const tug = Math.sin(k * 30) * 14 * (1 - k);
    const q = 1 - k * 0.5;
    path(z, 0, q, tug);
    stroke(z.c, '#c9a36a', 3);
    shards(z, k, 12, (x, y) => dot(z.c, x, y, 4 * (1 - k), '#cfe9ff'));
    const p = z.at(q);
    at(z.c, p.x, p.y, z.angle, () => poly(z.c, 1.5, [18, 0, -8, -11, -3, -3, -8, 11], '#dfe6f2', '#404a5a', 1));
  },
});

const beam = line({
  id: 'super-beam',
  name: 'Final Beam',
  rarity: 'legendary',
  blurb: 'Charge. Charge more. Let go of everything.',
  aim: (z) => {
    dot(z.c, z.a.x, z.a.y, 10 + Math.min(26, z.s * 14) + Math.sin(z.s * 20) * 2, '#7fd4ff88');
    dot(z.c, z.a.x, z.a.y, 6 + Math.min(14, z.s * 8), '#fff');
    for (let i = 0; i < 14; i++) {
      const a = z.rand[i]! * TAU;
      const d = 60 * (1 - ((z.s * 1.5 + z.rand[i + 14]!) % 1));
      dot(z.c, z.a.x + Math.cos(a) * d, z.a.y + Math.sin(a) * d, 2.4, '#bfeaff');
    }
    path(z, 0, 1, 0);
    stroke(z.c, '#7fd4ff55', 2, [3, 12]);
  },
  fly: (z, k) => {
    z.c.shadowColor = '#3aa8ff';
    z.c.shadowBlur = 24;
    for (const [w, color] of [[38, '#2f8dff88'], [22, '#8fdcff'], [9, '#fff']] as const) {
      path(z, 0, Math.min(1, k * 1.4), 0);
      stroke(z.c, color, w * (1 + Math.sin(z.s * 60) * 0.12));
    }
  },
  hit: (z, k) => {
    z.c.shadowColor = '#3aa8ff';
    z.c.shadowBlur = 24;
    for (const [w, color] of [[38, '#2f8dff88'], [9, '#fff']] as const) {
      path(z, Math.min(1, k * 1.5), 1, 0);
      stroke(z.c, color, w * (1 - k));
    }
    dot(z.c, z.b.x, z.b.y, 20 + 60 * Math.sin(Math.min(1, k * 1.4) * Math.PI), '#bfe8ffcc');
  },
});

const shuriken = line({
  id: 'shuriken',
  name: 'Shadow Stars',
  rarity: 'epic',
  blurb: 'Three throwing stars on three paths.',
  aim: (z) => {
    for (const bow of [-70, 0, 70]) {
      path(z, 0, 1, bow);
      stroke(z.c, '#9aa4c499', 1.5, [3, 9], -z.s * 40);
    }
  },
  fly: (z, k) => {
    [-70, 0, 70].forEach((bow, i) => {
      const q = Math.min(1, Math.max(0, k * 1.4 - i * 0.12));
      const p = z.at(q, bow);
      at(z.c, p.x, p.y, z.s * 30, () => poly(z.c, 1, [0, -16, 4, -4, 16, 0, 4, 4, 0, 16, -4, 4, -16, 0, -4, -4], '#c9d1e4', '#2c3346', 1.5));
    });
  },
  hit: (z, k) => {
    for (const [i, a] of [-0.5, 0.9, 2.2].entries()) slash(z.c, z.b.x, z.b.y, a, 60 * Math.min(1, k * 4 - i * 0.3 < 0 ? 0 : k * 4 - i * 0.3), '#e6ecff', 5 * (1 - k));
    shards(z, k, 14, (x, y) => dot(z.c, x, y, 5 * (1 - k), '#3b4157'));
  },
});

const claws = line({
  id: 'claws',
  name: 'Beast Swipe',
  rarity: 'common',
  blurb: 'Three red gashes where it hurts.',
  aim: (z) => {
    for (const off of [-12, 0, 12]) {
      path(z, 0, 1, 30, () => off);
      stroke(z.c, '#ff6a5a66', 2.5, [18, 14], -z.s * 40);
    }
  },
  fly: (z, k) => {
    for (const off of [-14, 0, 14]) {
      path(z, Math.max(0, k - 0.3), k, 30, () => off);
      stroke(z.c, '#ff5a48', 6);
    }
  },
  hit: (z, k) => {
    for (const off of [-20, 0, 20]) slash(z.c, z.b.x + off, z.b.y + off * 0.3, 2.1, 55 * Math.min(1, k * 4), '#ff2d1f', 7 * (1 - k * 0.6));
  },
});

const vine = line({
  id: 'vine-lash',
  name: 'Vine Lash',
  rarity: 'common',
  blurb: 'A thorny whip that snaps.',
  aim: (z) => {
    const wob = (q: number) => Math.sin(q * 9 - z.s * 5) * 16 * Math.sin(q * Math.PI);
    path(z, 0, 1, 0, wob);
    stroke(z.c, '#3f8f3a', 6);
    for (let q = 0.12; q < 1; q += 0.12) {
      const p = z.at(q);
      at(z.c, p.x - Math.sin(z.angle) * wob(q), p.y + Math.cos(z.angle) * wob(q), z.angle + (q * 100) % 3, () => poly(z.c, 1, [0, 0, 6, -10, 12, -1], '#8fd05a'));
    }
  },
  fly: (z, k) => {
    path(z, 0, k, Math.sin(k * Math.PI) * 130);
    stroke(z.c, '#3f8f3a', 8);
    stroke(z.c, '#8fd05a', 2);
  },
  hit: (z, k) => {
    path(z, 0, 1 - k, Math.sin(k * 9) * 30);
    stroke(z.c, '#3f8f3a', 7 * (1 - k));
    shards(z, k, 14, (x, y, i, a) => at(z.c, x, y, a + k * 5, () => poly(z.c, 1 - k * 0.5, [-7, 0, 0, -5, 7, 0, 0, 5], i % 2 ? '#8fd05a' : '#3f8f3a')));
  },
});

const bats = line({
  id: 'bat-swarm',
  name: 'Bat Swarm',
  rarity: 'epic',
  blurb: 'A cloud of bats peels off your card.',
  aim: (z) => {
    for (let i = 0; i < 8; i++) {
      const p = z.at((z.rand[i]! + z.s * 0.18) % 1, Math.sin(z.s * 3 + i) * 50);
      at(z.c, p.x, p.y, 0, () => poly(z.c, 1, [0, 0, -14, -4 - Math.sin(z.s * 18 + i) * 7, -8, 3, 0, 5, 8, 3, 14, -4 - Math.sin(z.s * 18 + i) * 7], '#5b3b82', '#c9a6ff', 0.8));
    }
  },
  fly: (z, k) => {
    for (let i = 0; i < 18; i++) {
      const q = Math.min(1, Math.max(0, k * 1.5 - z.rand[i]! * 0.45));
      const p = z.at(q, (z.rand[i + 20]! - 0.5) * 180);
      at(z.c, p.x, p.y, 0, () => poly(z.c, 1.2, [0, 0, -14, -4 - Math.sin(z.s * 30 + i) * 8, -8, 3, 0, 5, 8, 3, 14, -4 - Math.sin(z.s * 30 + i) * 8], '#3b2358', '#c9a6ff', 0.6));
    }
  },
  hit: (z, k) => {
    for (let i = 0; i < 18; i++) {
      const a = z.rand[i]! * TAU + k * 6;
      const d = 14 + k * 100 * z.rand[i + 20]!;
      at(z.c, z.b.x + Math.cos(a) * d, z.b.y + Math.sin(a) * d * 0.7 - k * 60, 0, () => poly(z.c, 1, [0, 0, -14, -4 - Math.sin(z.s * 30 + i) * 8, -8, 3, 0, 5, 8, 3, 14, -4], '#3b2358', '#c9a6ff', 0.6));
    }
  },
});

const sonic = line({
  id: 'sonic-boom',
  name: 'Sonic Boom',
  rarity: 'rare',
  blurb: 'Rings of pure noise march across the table.',
  aim: (z) => {
    for (let i = 0; i < 7; i++) {
      const q = (i / 7 + z.s * 0.5) % 1;
      const p = z.at(q);
      z.c.beginPath();
      z.c.arc(p.x, p.y, 8 + q * 20, z.angle - 0.9, z.angle + 0.9);
      stroke(z.c, '#8ff0ff', 3);
    }
  },
  fly: (z, k) => {
    for (let i = 0; i < 5; i++) {
      const q = Math.max(0, k - i * 0.1);
      const p = z.at(q);
      z.c.beginPath();
      z.c.arc(p.x, p.y, 16 + q * 46, z.angle - 1.1, z.angle + 1.1);
      stroke(z.c, `rgba(190,245,255,${1 - i / 5})`, 8 - i);
    }
  },
  hit: (z, k) => {
    for (let i = 0; i < 4; i++) {
      z.c.beginPath();
      z.c.arc(z.b.x, z.b.y, Math.max(0, k * 170 - i * 24), 0, TAU);
      stroke(z.c, '#8ff0ff', 7 * (1 - k));
    }
    text(z.c, 'BWAAAM', z.b.x + Math.sin(k * 60) * 6, z.b.y - 40, 22, '#e8fdff');
  },
});

const pixelShot = line({
  id: 'pixel-blaster',
  name: 'Pixel Blaster',
  rarity: 'common',
  blurb: 'Pew pew, straight out of the arcade.',
  aim: (z) => {
    for (let i = 0; i < 18; i++) {
      const p = z.at((i / 18 + z.s * 0.2) % 1);
      z.c.fillStyle = i % 2 ? '#3ef' : '#f3e';
      z.c.fillRect(Math.round(p.x / 4) * 4 - 3, Math.round(p.y / 4) * 4 - 3, 6, 6);
    }
    poly(z.c, 1, [z.b.x - 16, z.b.y - 16, z.b.x + 16, z.b.y - 16, z.b.x + 16, z.b.y + 16, z.b.x - 16, z.b.y + 16], undefined, '#3ef', 3);
  },
  fly: (z, k) => {
    for (let n = 0; n < 3; n++) {
      const q = Math.min(1, Math.max(0, k * 1.6 - n * 0.25));
      const p = z.at(q);
      at(z.c, p.x, p.y, z.angle, () => {
        z.c.fillStyle = '#f3e';
        z.c.fillRect(-22, -5, 22, 10);
        z.c.fillStyle = '#fff';
        z.c.fillRect(0, -7, 12, 14);
      });
    }
  },
  hit: (z, k) => {
    shards(z, k, 32, (x, y, i) => {
      z.c.fillStyle = ['#3ef', '#f3e', '#fe3', '#fff'][i % 4]!;
      z.c.fillRect(Math.round(x / 6) * 6, Math.round(y / 6) * 6, 8, 8);
    });
    text(z.c, '+100', z.b.x, z.b.y - 36 - k * 30, 20, '#fe3');
  },
});

const comet = line({
  id: 'comet',
  name: 'Comet Tail',
  rarity: 'rare',
  blurb: 'A star loops high and crashes down.',
  aim: (z) => {
    path(z, 0, 1, -140);
    stroke(z.c, '#fff0a855', 3, [1, 10], -z.s * 30);
    sparkle(z.c, z.a.x, z.a.y, 16 + Math.sin(z.s * 7) * 5, '#fff3b0');
  },
  fly: (z, k) => {
    for (let i = 20; i >= 0; i--) {
      const p = z.at(Math.max(0, k - i * 0.022), -140);
      dot(z.c, p.x, p.y, 13 - i * 0.55, `rgba(255,${230 - i * 7},${140 - i * 5},${1 - i / 22})`);
    }
  },
  hit: (z, k) => {
    sparkle(z.c, z.b.x, z.b.y, 80 * Math.sin(Math.min(1, k * 1.5) * Math.PI), '#fff3b0');
    shards(z, k, 22, (x, y) => sparkle(z.c, x, y, 9 * (1 - k), '#ffe27a'));
  },
});

const chess = line({
  id: 'checkmate',
  name: 'Checkmate',
  rarity: 'epic',
  blurb: 'A knight’s move, and the king falls.',
  aim: (z) => {
    z.c.beginPath();
    z.c.moveTo(z.a.x, z.a.y);
    z.c.lineTo(z.a.x, z.b.y);
    z.c.lineTo(z.b.x, z.b.y);
    stroke(z.c, '#ffffffaa', 4, [10, 8], -z.s * 40);
    for (let i = 0; i < 4; i++) {
      z.c.fillStyle = i % 3 === 0 ? '#ffffffcc' : '#22222299';
      z.c.fillRect(z.b.x - 22 + (i % 2) * 22, z.b.y - 22 + Math.floor(i / 2) * 22, 22, 22);
    }
  },
  fly: (z, k) => {
    const first = Math.min(1, k * 2);
    const second = Math.max(0, k * 2 - 1);
    const x = z.a.x + (z.b.x - z.a.x) * second;
    const y = z.a.y + (z.b.y - z.a.y) * first - Math.abs(Math.sin(k * TAU)) * 50;
    text(z.c, '♞', x, y, 52, '#fff');
  },
  hit: (z, k) => {
    text(z.c, '♞', z.b.x - 26, z.b.y, 52, '#fff');
    at(z.c, z.b.x + 18, z.b.y + 22, Math.min(1.5, k * k * 6), () => text(z.c, '♚', 0, -22, 46, '#ffcc44'));
    text(z.c, 'CHECKMATE', z.b.x, z.b.y - 46, 19, '#fff');
  },
});

export const ARSENAL = [katana, harpoon, beam, shuriken, claws, vine, bats, sonic, pixelShot, comet, chess];
