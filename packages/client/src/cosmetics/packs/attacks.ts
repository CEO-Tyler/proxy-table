// The themed attacks: a line while aiming, something that flies, and what it does when it lands.
import { glow } from '../fx.js';
import { line, path, stroke, type Shot } from '../aim/kit.js';
import { TAU } from '../frames/common.js';
import type { AimCosmetic, Point } from '../types.js';
import { rgb } from './borders.js';
import { paintMotif } from './motifs.js';
import { seeds, type Seed } from './themes.js';

type Phase = (shot: Shot, seed: Seed, bow: number) => void;
type Timed = (shot: Shot, seed: Seed, bow: number, k: number) => void;

const AIMS: readonly Phase[] = [
  (shot, { ink: [a, , dark] }, bow) => (path(shot, 0, 1, bow), stroke(shot.c, dark, 7), stroke(shot.c, a, 3, [12, 10], -shot.s * 40)),
  (shot, { motif, ink: [a, b] }, bow) => {
    for (let i = 0; i < 9; i++) {
      const q = (i / 9 + shot.s * 0.25) % 1;
      const p = shot.at(q, bow);
      paintMotif(shot.c, motif, p.x, p.y, 4 + q * 7, a, b, shot.angle);
    }
  },
  (shot, { ink: [a, b] }, bow) => {
    for (const [side, color] of [[1, a], [-1, b]] as const) {
      path(shot, 0, 1, bow, (q) => Math.sin(q * 18 - shot.s * 7) * 9 * side);
      stroke(shot.c, color, 3);
    }
  },
  (shot, { ink: [a, b] }, bow) => {
    path(shot, 0, 1, bow);
    stroke(shot.c, b, 1.2);
    for (let i = 0; i < 16; i++) {
      const p = shot.at((i + 0.5) / 16, bow);
      shot.c.fillStyle = i % 2 ? a : b;
      shot.c.beginPath();
      shot.c.arc(p.x, p.y, 3 + 2.5 * Math.max(0, Math.sin(shot.s * 6 - i * 0.7)), 0, TAU);
      shot.c.fill();
    }
  },
  (shot, { ink: [a, b] }, bow) => {
    const tick = Math.floor(shot.s * 14);
    path(shot, 0, 1, bow, (q) => (shot.rand[(tick + Math.floor(q * 18)) % 100]! - 0.5) * 26 * Math.sin(q * Math.PI));
    stroke(shot.c, a, 6);
    stroke(shot.c, b, 2);
  },
  (shot, { ink: [a, , dark] }, bow) => {
    for (let i = 0; i < 12; i++) {
      const q = (i / 12 + shot.s * 0.35) % 1;
      const p = shot.at(q, bow);
      const c = shot.c;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(shot.angle + Math.cos(q * Math.PI) * (bow / shot.len) * 3);
      c.beginPath();
      c.moveTo(-6, -8);
      c.lineTo(6, 0);
      c.lineTo(-6, 8);
      stroke(c, dark, 7);
      stroke(c, a, 3.5);
      c.restore();
    }
  },
  (shot, { ink: [a, b] }, bow) => {
    path(shot, 0, 1, bow);
    shot.c.globalAlpha = 0.35;
    stroke(shot.c, a, 14 + Math.sin(shot.s * 6) * 4);
    shot.c.globalAlpha = 1;
    stroke(shot.c, b, 2.5);
  },
  (shot, { motif, ink: [a, b] }, bow) => {
    path(shot, 0, 1, bow, (q) => Math.sin(q * 9 + shot.s * 4) * 7);
    stroke(shot.c, a, 2, [2, 8], -shot.s * 30);
    paintMotif(shot.c, motif, shot.a.x, shot.a.y, 17 + Math.sin(shot.s * 5) * 3, a, b, shot.s * 2);
    paintMotif(shot.c, motif, shot.b.x, shot.b.y, 13, a, b, -shot.s * 2);
  },
];

const head = (shot: Shot, seed: Seed, p: Point, size: number, angle: number): void => {
  const [a, b] = seed.ink;
  glow(shot.c, p.x, p.y, size * 2, rgb(a), 0.75);
  paintMotif(shot.c, seed.motif, p.x, p.y, size, a, b, angle);
};

const FLIES: readonly Timed[] = [
  // Spinning throw.
  (shot, seed, bow, k) => {
    for (let i = 4; i >= 0; i--) {
      const q = Math.max(0, k - i * 0.05);
      shot.c.globalAlpha = 1 - i * 0.2;
      paintMotif(shot.c, seed.motif, shot.at(q, bow).x, shot.at(q, bow).y, 19 - i * 2, seed.ink[0], seed.ink[1], q * 14);
    }
  },
  // Volley.
  (shot, seed, bow, k) => {
    for (let i = 0; i < 5; i++) {
      const q = Math.min(1, Math.max(0, k * 1.5 - i * 0.12));
      if (q > 0 && q < 1) head(shot, seed, shot.at(q, bow + (i - 2) * 38), 12, shot.angle + Math.PI / 2);
    }
  },
  // High lob.
  (shot, seed, bow, k) => {
    const p = shot.at(k, bow * 0.4);
    const lift = Math.sin(k * Math.PI) * Math.min(160, shot.len * 0.45);
    shot.c.fillStyle = 'rgba(0,0,0,0.35)';
    shot.c.beginPath();
    shot.c.ellipse(p.x, p.y, 16 - lift * 0.05, 7, 0, 0, TAU);
    shot.c.fill();
    head(shot, seed, { x: p.x, y: p.y - lift }, 18 + lift * 0.08, k * 9);
  },
  // Beam.
  (shot, seed, bow, k) => {
    path(shot, Math.max(0, k - 0.6), k, bow);
    stroke(shot.c, seed.ink[2], 20);
    stroke(shot.c, seed.ink[0], 13);
    stroke(shot.c, '#ffffff', 4);
    head(shot, seed, shot.at(k, bow), 17, shot.s * 9);
  },
  // Comet.
  (shot, seed, bow, k) => {
    for (let i = 14; i >= 1; i--) {
      const q = Math.max(0, k - i * 0.028);
      const p = shot.at(q, bow);
      shot.c.globalAlpha = 1 - i / 15;
      shot.c.fillStyle = i % 2 ? seed.ink[0] : seed.ink[1];
      shot.c.beginPath();
      shot.c.arc(p.x + (shot.rand[i]! - 0.5) * i, p.y + (shot.rand[i + 20]! - 0.5) * i, 13 - i * 0.7, 0, TAU);
      shot.c.fill();
    }
    shot.c.globalAlpha = 1;
    head(shot, seed, shot.at(k, bow), 18, shot.angle);
  },
  // Zigzag dash.
  (shot, seed, bow, k) => {
    const wob = (q: number) => Math.asin(Math.sin(q * 26)) * 20 * Math.sin(q * Math.PI);
    path(shot, 0, k, bow, wob);
    stroke(shot.c, seed.ink[0], 4);
    const p = shot.at(k, bow);
    head(shot, seed, { x: p.x - Math.sin(shot.angle) * wob(k), y: p.y + Math.cos(shot.angle) * wob(k) }, 16, shot.angle);
  },
  // Orbiting pair.
  (shot, seed, bow, k) => {
    const p = shot.at(k, bow);
    for (const side of [0, Math.PI]) {
      const at = k * 16 + side;
      head(shot, seed, { x: p.x + Math.cos(at) * 24 * (1 - k * 0.6), y: p.y + Math.sin(at) * 24 * (1 - k * 0.6) }, 13, at);
    }
  },
  // Growing giant.
  (shot, seed, bow, k) => {
    path(shot, 0, k, bow);
    stroke(shot.c, seed.ink[1], 2, [4, 9]);
    head(shot, seed, shot.at(k * k, bow), 10 + k * 26, shot.angle + Math.PI / 2);
  },
];

const HITS: readonly Timed[] = [
  ({ c, b }, { motif, ink: [a, second], tier }, _bow, k) => {
    const n = 8 + tier;
    for (let i = 0; i < n; i++) {
      const at = (i / n) * TAU;
      const reach = 12 + k * (55 + (i % 3) * 16);
      paintMotif(c, motif, b.x + Math.cos(at) * reach, b.y + Math.sin(at) * reach, 11 * (1 - k * 0.6), a, second, at + k * 4);
    }
  },
  ({ c, b }, { ink: [a, second] }, _bow, k) => {
    for (let i = 0; i < 4; i++) {
      const q = Math.max(0, k * 1.6 - i * 0.18);
      if (q <= 0 || q >= 1) continue;
      c.beginPath();
      c.arc(b.x, b.y, q * 90, 0, TAU);
      stroke(c, i % 2 ? a : second, 9 * (1 - q));
    }
  },
  ({ c, b }, { motif, ink: [a, second, dark] }, _bow, k) => {
    const size = 90 - 50 * Math.min(1, k * 4);
    paintMotif(c, motif, b.x, b.y, size * 1.1, dark, dark);
    paintMotif(c, motif, b.x, b.y, size, a, second);
  },
  ({ c, b, rand }, { ink: [a, second] }, _bow, k) => {
    for (let i = 0; i < 18; i++) {
      const at = rand[i]! * TAU;
      const reach = k * (40 + rand[i + 30]! * 70);
      const x = b.x + Math.cos(at) * reach;
      const y = b.y + Math.sin(at) * reach + k * k * 60;
      c.fillStyle = i % 2 ? a : second;
      c.beginPath();
      c.moveTo(x + 8 * (1 - k), y);
      c.lineTo(x - 4 * (1 - k), y + 5 * (1 - k));
      c.lineTo(x - 3 * (1 - k), y - 6 * (1 - k));
      c.closePath();
      c.fill();
    }
  },
  ({ c, b }, { ink: [a, , dark] }, _bow, k) => {
    for (let i = 0; i < 3; i++) {
      const q = Math.min(1, Math.max(0, k * 3 - i * 0.6));
      if (q <= 0) continue;
      const at = -0.9 + i * 0.9;
      const dx = Math.cos(at) * 58;
      const dy = Math.sin(at) * 58;
      c.beginPath();
      c.moveTo(b.x - dx, b.y - dy);
      c.lineTo(b.x - dx + dx * 2 * q, b.y - dy + dy * 2 * q);
      stroke(c, dark, 11 * (1 - k));
      stroke(c, a, 6 * (1 - k));
    }
  },
  (shot, seed, _bow, k) => {
    const { c, b } = shot;
    glow(c, b.x, b.y, 30 + k * 80, rgb(seed.ink[0]), 1 - k);
    for (let i = 0; i < 10; i++) {
      const at = (i / 10) * TAU + k * 2;
      c.beginPath();
      c.moveTo(b.x + Math.cos(at) * 20, b.y + Math.sin(at) * 20);
      c.lineTo(b.x + Math.cos(at) * (40 + k * 60), b.y + Math.sin(at) * (40 + k * 60));
      stroke(c, seed.ink[1], 5 * (1 - k));
    }
  },
  ({ c, b }, { motif, ink: [a, second] }, _bow, k) => {
    for (let i = 0; i < 12; i++) {
      const at = (i / 12) * TAU + k * 7;
      const reach = (1 - k) * 80;
      paintMotif(c, motif, b.x + Math.cos(at) * reach, b.y + Math.sin(at) * reach, 9, a, second, at);
    }
    c.beginPath();
    c.arc(b.x, b.y, 8 + Math.max(0, k - 0.6) * 160, 0, TAU);
    stroke(c, second, 6 * (1 - k));
  },
  ({ c, b }, { motif, other, ink: [a, second] }, _bow, k) => {
    for (let i = 0; i < 6; i++) {
      const q = Math.min(1, Math.max(0, k * 1.8 - i * 0.12));
      paintMotif(c, i % 2 ? motif : other, b.x + (i - 2.5) * 22, b.y - 90 * (1 - q * q) + 6, 13, a, second, i);
    }
  },
];

const BLURB = ['A basic', 'A clean', 'A quick', 'A sharp', 'A fierce', 'A brutal', 'A legendary', 'A devastating', 'The nastiest'];

export const PACK_ATTACKS: readonly AimCosmetic[] = seeds(300, 3, ['Strike', 'Volley', 'Barrage', 'Smite', 'Shot', 'Assault', 'Lash']).map((seed) => {
  const { n, tier } = seed;
  const aim = AIMS[(n * 3 + Math.floor(n / 8)) % AIMS.length]!;
  const fly = FLIES[(n * 5 + Math.floor(n / 64) + 1) % FLIES.length]!;
  const hit = HITS[(n * 7 + 2) % HITS.length]!;
  const extra = HITS[(n * 7 + 5) % HITS.length]!;
  const bow = [0, 60, -60, 110, -110][n % 5]!;
  return line({
    id: seed.slug,
    name: seed.name,
    rarity: seed.rarity,
    blurb: `${BLURB[tier]} ${seed.name.split(' ').slice(0, -1).join(' ').toLowerCase()} attack.`,
    aim(shot) {
      if (tier >= 6) glow(shot.c, shot.b.x, shot.b.y, 34 + Math.sin(shot.s * 6) * 8, rgb(seed.ink[0]), 0.7);
      shot.c.save();
      aim(shot, seed, bow);
      shot.c.restore();
      if (tier >= 4) paintMotif(shot.c, seed.other, shot.b.x, shot.b.y, 9 + tier, seed.ink[1], seed.ink[2], shot.s);
    },
    fly(shot, k) {
      // The higher tiers come with an escort.
      if (tier >= 7) {
        for (const side of [-1, 1]) {
          const p = shot.at(k, bow + side * 70);
          paintMotif(shot.c, seed.other, p.x, p.y, 12, seed.ink[1], seed.ink[0], k * 12 * side);
        }
      }
      fly(shot, seed, bow, k);
    },
    hit(shot, k) {
      if (tier >= 5) {
        shot.c.save();
        extra(shot, { ...seed, motif: seed.other, ink: [seed.ink[1], seed.ink[0], seed.ink[2]] }, bow, k);
        shot.c.restore();
      }
      if (tier >= 8 && k < 0.3) glow(shot.c, shot.b.x, shot.b.y, 170, '255,255,255', 1 - k / 0.3);
      hit(shot, seed, bow, k);
    },
  });
});
