// What every attack move is made of, and the light show that goes off when one lands.
import type { Shot } from '../aim/kit.js';
import { clamp, easeOut } from '../fx.js';
import { rgb } from '../packs/borders.js';
import { disc, linear, lit, lines, poly, radial, shine, star, streak, TAU, type C } from '../art/kit.js';

export interface Paint {
  /** Bright, second and dark colours. */
  a: string;
  b: string;
  d: string;
  /** `a` and `b` as r,g,b. */
  ra: string;
  rb: string;
  /** 0 (Generic) to 8. */
  tier: number;
}
export const paintOf = (a: string, b: string, d: string, tier: number): Paint => ({ a, b, d, ra: rgb(a), rb: rgb(b), tier });

export interface Move {
  /** The last words of the item's name. */
  name: string;
  blurb: string;
  /** How far the path bows, in pixels. */
  bow: number;
  aim(shot: Shot, p: Paint): void;
  fly(shot: Shot, k: number, p: Paint): void;
  hit(shot: Shot, k: number, p: Paint): void;
}

export const seg = (k: number, from: number, to: number): number => clamp((k - from) / (to - from));
export const pop = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);

/** A marching guide from the attacker to the target, with a reticle. */
export function guide(shot: Shot, p: Paint, bow: number): void {
  const { c, s, b } = shot;
  for (let i = 0; i < 22; i++) {
    const q = (i / 22 + s * 0.22) % 1;
    const at = shot.at(q, bow);
    const fade = Math.sin(q * Math.PI);
    disc(c, at.x, at.y, 2 + fade * 2.4, `rgba(${p.ra},${0.25 + fade * 0.6})`);
  }
  shine(c, b.x, b.y, 34, p.ra, 0.45 + Math.sin(s * 6) * 0.15);
  c.save();
  c.translate(b.x, b.y);
  c.rotate(s * 1.4);
  c.strokeStyle = p.a;
  c.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(0, 0, 25 + Math.sin(s * 5) * 2, (i * TAU) / 4, (i * TAU) / 4 + 0.9);
    c.stroke();
  }
  if (p.tier >= 4) {
    c.rotate(-s * 2.8);
    for (let i = 0; i < 3 + (p.tier - 4); i++) star(c, Math.cos((i * TAU) / (p.tier - 1)) * 34, Math.sin((i * TAU) / (p.tier - 1)) * 34, 4, p.b);
  }
  c.restore();
  // Power gathering where it will come from.
  if (p.tier >= 4) {
    shine(c, shot.a.x, shot.a.y, 40, p.ra, 0.5 + Math.sin(s * 9) * 0.2);
    for (let i = 0; i < 12; i++) {
      const q = (s * 1.3 + i / 12) % 1;
      const at = i * 2.4;
      const from = 52 * (1 - q);
      streak(c, shot.a.x + Math.cos(at) * (from + 14), shot.a.y + Math.sin(at) * (from + 14), shot.a.x + Math.cos(at) * from, shot.a.y + Math.sin(at) * from, 4, p.rb, q);
    }
  }
}

/** Behind the blow: for the rare tiers the world darkens around the target. */
export function dim(shot: Shot, p: Paint, k: number): void {
  if (p.tier < 4) return;
  const { c, b } = shot;
  const amount = (0.3 + (p.tier - 4) * 0.08) * (1 - seg(k, 0.6, 1));
  disc(c, b.x, b.y, 320, radial(c, b.x, b.y, 320, [[0, 'rgba(0,0,0,0)'], [0.22, `rgba(0,0,0,${amount})`], [1, 'rgba(0,0,0,0)']]));
}

/** The blow itself: flash, speed lines, shock rings and sparks, all bigger with the tier. */
export function impact(shot: Shot, p: Paint, k: number): void {
  const { c, b, rand } = shot;
  const t = p.tier;
  const power = 0.75 + t * 0.075;
  if (k < 0.18) {
    const f = 1 - k / 0.18;
    shine(c, b.x, b.y, (44 + t * 9) * (1.2 - f * 0.4), '255,255,255', f * 0.85);
  }
  lit(c, () => {
    // Speed lines thrown outward.
    if (t >= 4 && k < 0.45) {
      for (let i = 0; i < 26; i++) {
        const at = (i / 26) * TAU + rand[i]! * 0.3;
        const far = (50 + rand[i + 26]! * 90) * power * easeOut(k / 0.45);
        streak(c, b.x + Math.cos(at) * (far * 0.8 + 24), b.y + Math.sin(at) * (far * 0.8 + 24), b.x + Math.cos(at) * (far + 30), b.y + Math.sin(at) * (far + 30), 3 + rand[i + 52]! * 4, i % 2 ? p.ra : '255,255,255', 1 - k / 0.45);
      }
    }
    for (let ring = 0; ring < 1 + (t >= 3 ? 1 : 0) + (t >= 6 ? 1 : 0); ring++) {
      const q = seg(k, ring * 0.1, 0.6 + ring * 0.12);
      if (q <= 0 || q >= 1) continue;
      c.strokeStyle = `rgba(${ring % 2 ? p.rb : p.ra},${1 - q})`;
      c.lineWidth = (8 - ring * 2) * (1 - q) + 1;
      c.beginPath();
      c.ellipse(b.x, b.y, easeOut(q) * 100 * power, easeOut(q) * (ring === 2 ? 38 : 100) * power, 0, 0, TAU);
      c.stroke();
    }
    for (let i = 0; i < 10 + t * 5; i++) {
      const at = rand[i % 120]! * TAU;
      const reach = (30 + rand[(i + 40) % 120]! * 90) * power;
      const x = b.x + Math.cos(at) * reach * easeOut(k);
      const y = b.y + Math.sin(at) * reach * easeOut(k) + k * k * 55;
      streak(c, x - Math.cos(at) * 14 * (1 - k), y - Math.sin(at) * 14 * (1 - k), x, y, 3.2, i % 3 ? p.ra : p.rb, 1 - k);
    }
  });
  // The very best leave the air ringing in every colour.
  if (t >= 8) {
    const hues = ['77,255,240', '192,123,255', '255,79,195', '255,210,63'];
    hues.forEach((hue, i) => {
      const q = seg(k, 0.12 + i * 0.07, 0.75 + i * 0.07);
      if (q > 0 && q < 1) {
        lit(c, () => {
          c.strokeStyle = `rgba(${hue},${1 - q})`;
          c.lineWidth = 4;
          c.beginPath();
          c.arc(b.x, b.y, 24 + q * (120 + i * 16), 0, TAU);
          c.stroke();
        });
      }
    });
    for (let i = 0; i < 8; i++) {
      const at = (i / 8) * TAU + k * 2;
      star(c, b.x + Math.cos(at) * (50 + k * 80), b.y + Math.sin(at) * (50 + k * 80), 9 * (1 - k), `rgb(${hues[i % 4]})`, '#fff', 4, 0.25);
    }
  }
}

/** Cracks running out across the table. */
export function cracks(shot: Shot, color: string, rimRgb: string, grow: number, fade: number, reach = 80): void {
  const { c, b, rand } = shot;
  if (fade <= 0) return;
  for (let i = 0; i < 9; i++) {
    const at = (i / 9) * TAU + rand[i]!;
    const pts = [b.x, b.y];
    for (let j = 1; j <= 4; j++) {
      const r = (j / 4) * reach * easeOut(grow) * (0.6 + rand[i + 9]! * 0.6);
      const off = (rand[(i * 5 + j) % 120]! - 0.5) * 0.6;
      pts.push(b.x + Math.cos(at + off) * r, b.y + Math.sin(at + off) * r * 0.72);
    }
    lines(c, `rgba(${rimRgb},${fade * 0.55})`, 7, pts);
    lines(c, color, 3 * fade, pts);
  }
}

/** Rolling smoke or dust. */
export function puffs(c: C, x: number, y: number, spread: number, size: number, color: string, alpha: number, rand: readonly number[], seed = 0, rise = 0): void {
  if (alpha <= 0 || size <= 0) return;
  for (let i = 0; i < 9; i++) {
    const at = rand[(seed + i) % 120]! * TAU;
    const r = size * (0.6 + rand[(seed + i + 20) % 120]!);
    const px = x + Math.cos(at) * spread * rand[(seed + i + 40) % 120]!;
    const py = y + Math.sin(at) * spread * 0.6 * rand[(seed + i + 60) % 120]! - rise * rand[(seed + i + 80) % 120]!;
    disc(c, px, py, r, radial(c, px, py, r, [[0, `rgba(${color},${Math.min(1, alpha)})`], [1, `rgba(${color},0)`]]));
  }
}

/** A tongue of fire or breath from one point to another, made of rolling balls of light. */
export function stream(shot: Shot, from: { x: number; y: number }, to: { x: number; y: number }, p: Paint, grow: number, width: number, fade = 1): void {
  const { c, s, rand } = shot;
  lit(c, () => {
    for (let i = 0; i < 46; i++) {
      const q = (i / 46 + s * 2.1) % 1;
      if (q > grow) continue;
      const wobble = (rand[i % 120]! - 0.5) * width * q * 1.6;
      const x = from.x + (to.x - from.x) * q - Math.sin(shot.angle) * wobble;
      const y = from.y + (to.y - from.y) * q + Math.cos(shot.angle) * wobble;
      const r = width * (0.25 + q * 0.85) * (0.6 + rand[(i + 50) % 120]! * 0.7);
      const color = q < 0.18 ? '255,255,255' : q < 0.6 ? p.ra : p.rb;
      disc(c, x, y, r, radial(c, x, y, r, [[0, `rgba(${color},${0.75 * fade})`], [1, `rgba(${color},0)`]]));
    }
  });
}

/** A ribbon along the path behind a flying thing. */
export function trail(shot: Shot, k: number, bow: number, rgbColor: string, width: number, length = 0.35): void {
  lit(shot.c, () => {
    for (let i = 10; i >= 1; i--) {
      const q = Math.max(0, k - (i / 10) * length);
      const r = Math.max(0, k - ((i - 1) / 10) * length);
      const from = shot.at(q, bow);
      const to = shot.at(r, bow);
      streak(shot.c, from.x, from.y, to.x, to.y, width * (1 - i / 11), rgbColor, 1 - i / 11);
    }
  });
}

export { linear, poly };
