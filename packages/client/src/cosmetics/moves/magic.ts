// Attacks from the spellbook.
import { crystalSword, iceShard, meteor, phoenix, skullWraith } from '../art/things.js';
import { bolt, disc, glint, lines, lit, oval, poly, radial, shine, sprite, star, streak, TAU } from '../art/kit.js';
import { easeOut } from '../fx.js';
import { cracks, guide, pop, puffs, seg, stream, trail, type Move, type Paint } from './kit.js';

/** A summoning circle: rings, a turning star and marks round the edge. */
export function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, p: Paint, alpha = 1, flat = 1): void {
  if (r <= 3 || alpha <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  c.globalAlpha = alpha;
  shine(c, 0, 0, r * 1.3, p.ra, 0.3);
  lit(c, () => {
    c.strokeStyle = `rgba(${p.ra},0.9)`;
    for (const [rr, w] of [[r, 2.5], [r * 0.82, 1.2], [r * 0.46, 1.5]] as const) {
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, rr, 0, TAU);
      c.stroke();
    }
    for (const spin of [turn, turn + Math.PI / 3]) {
      const pts: number[] = [];
      for (let i = 0; i <= 3; i++) pts.push(Math.cos(spin + (i * TAU) / 3) * r * 0.82, Math.sin(spin + (i * TAU) / 3) * r * 0.82);
      lines(c, `rgba(${p.rb},0.8)`, 1.6, pts);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - turn;
      lines(c, `rgba(${p.ra},0.9)`, 1.8, [Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, Math.cos(a + 0.08) * r * 0.96, Math.sin(a + 0.08) * r * 0.96, Math.cos(a - 0.06) * r * 0.96, Math.sin(a - 0.06) * r * 0.96]);
    }
  });
  c.globalAlpha = 1;
  c.restore();
}

export const MAGIC: readonly Move[] = [
  {
    name: 'Fireball', blurb: 'The classic, done properly.', bow: 40,
    aim(shot, p) {
      guide(shot, p, 40);
      circle(shot.c, shot.a.x, shot.a.y, 30, shot.s * 2, p);
      stream(shot, { x: shot.a.x, y: shot.a.y + 6 }, { x: shot.a.x, y: shot.a.y - 30 }, p, 1, 13);
    },
    fly(shot, k, p) {
      const at = shot.at(k, 40);
      const back = shot.at(Math.max(0, k - 0.5), 40);
      stream(shot, at, back, p, 1, 28 + p.tier * 2.5);
      shine(shot.c, at.x, at.y, 70, p.ra, 0.9);
      disc(shot.c, at.x, at.y, 17 + p.tier, radial(shot.c, at.x, at.y, 17 + p.tier, [[0, '#ffffff'], [0.45, p.a], [1, p.d]]));
      for (let i = 0; i < 3; i++) {
        const spin = k * 24 + (i * TAU) / 3;
        streak(shot.c, at.x + Math.cos(spin - 1) * 24, at.y + Math.sin(spin - 1) * 24, at.x + Math.cos(spin) * 24, at.y + Math.sin(spin) * 24, 9, p.rb);
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const grow = easeOut(seg(k, 0, 0.3));
      puffs(c, b.x, b.y - k * 50, 40 + grow * 50, 30, '26,16,14', 0.7 * seg(k, 0.25, 0.5) * (1 - k), shot.rand, 61, 40);
      const fade = 1 - seg(k, 0.25, 0.7);
      if (fade > 0) disc(c, b.x, b.y, 30 + grow * (40 + p.tier * 4), radial(c, b.x, b.y, 30 + grow * (40 + p.tier * 4), [[0, `rgba(255,255,255,${fade})`], [0.4, `rgba(${p.ra},${fade * 0.9})`], [1, `rgba(${p.rb},0)`]]));
      for (let i = 0; i < 14 + p.tier; i++) {
        const at = (i / (14 + p.tier)) * TAU;
        const r = easeOut(k) * (50 + shot.rand[i]! * 50);
        stream(shot, { x: b.x + Math.cos(at) * r * 0.45, y: b.y + Math.sin(at) * r * 0.45 }, { x: b.x + Math.cos(at) * r, y: b.y + Math.sin(at) * r - k * 30 }, p, 1, 12 * (1 - k), 1 - k);
      }
    },
  },
  {
    name: 'Lightning Call', blurb: 'The sky answers.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      circle(shot.c, shot.b.x, shot.b.y + 14, 34, shot.s * 2, p, 0.8, 0.45);
      const tick = Math.floor(shot.s * 14);
      for (let i = 0; i < 3; i++) bolt(shot.c, shot.a.x, shot.a.y, shot.a.x + Math.cos(i * 2.1 + tick) * 30, shot.a.y + Math.sin(i * 2.1 + tick) * 30, shot.rand, tick + i * 11, 18, p.ra, 2);
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      const tick = Math.floor(k * 18);
      // Cloud gathers overhead, the leader comes down.
      puffs(c, b.x, b.y - 150, 60, 26, '30,32,48', 0.85 * seg(k, 0, 0.4), shot.rand, 9);
      shine(c, b.x, b.y - 150, 60, p.ra, 0.3 + 0.4 * ((tick % 3) / 2));
      const tip = seg(k, 0.25, 1);
      if (tip > 0) bolt(c, b.x + 20, b.y - 150, b.x + 20 * (1 - tip), b.y - 150 * (1 - tip), shot.rand, tick, 44, p.ra, 3 + p.tier * 0.3);
      bolt(c, shot.a.x, shot.a.y, shot.at(k).x, shot.at(k).y, shot.rand, tick * 3, 50, p.rb, 3);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const tick = Math.floor(k * 22);
      const on = k < 0.55 && tick % 4 !== 3;
      puffs(c, b.x, b.y - 150, 60, 26, '30,32,48', 0.85 * (1 - k), shot.rand, 9);
      if (on) {
        bolt(c, b.x + 20, b.y - 160, b.x, b.y, shot.rand, tick * 7, 60, p.ra, 6 + p.tier * 0.8);
        if (p.tier >= 3) bolt(c, b.x - 46, b.y - 150, b.x, b.y, shot.rand, tick * 5 + 3, 50, p.rb, 3);
        if (p.tier >= 6) bolt(c, b.x + 70, b.y - 140, b.x, b.y, shot.rand, tick * 11 + 8, 56, p.ra, 3);
      }
      for (let i = 0; i < 5 + Math.floor(p.tier / 2); i++) {
        const at = (i / 5) * TAU + tick * 0.4;
        bolt(c, b.x, b.y + 8, b.x + Math.cos(at) * (30 + k * 80), b.y + 8 + Math.sin(at) * (14 + k * 34), shot.rand, tick + i * 13, 22, p.ra, 2.4, 1 - k);
      }
      cracks(shot, p.d, p.ra, seg(k, 0, 0.25), 1 - seg(k, 0.55, 1), 70);
    },
  },
  {
    name: 'Ice Lance', blurb: 'Cold, long and very sharp.', bow: -44,
    aim(shot, p) {
      guide(shot, p, -44);
      for (let i = 0; i < 5; i++) {
        const at = shot.s * 2 + (i * TAU) / 5;
        sprite(shot.c, shot.a.x + Math.cos(at) * 28, shot.a.y + Math.sin(at) * 28, 14, at, () => iceShard(shot.c));
      }
    },
    fly(shot, k, p) {
      const n = 1 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const q = seg(k * (1 + n * 0.08) - i * 0.08, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = -44 + (i ? (i % 2 ? 60 : -60) * Math.ceil(i / 2) : 0);
        const at = shot.at(q, bow);
        const next = shot.at(Math.min(1, q + 0.02), bow);
        trail(shot, q, bow, p.ra, i ? 14 : 30, 0.4);
        shine(shot.c, at.x, at.y, 30, p.ra, 0.7);
        sprite(shot.c, at.x, at.y, i ? 22 : 40 + p.tier * 3, Math.atan2(next.y - at.y, next.x - at.x), () => iceShard(shot.c));
        for (let j = 1; j < 5; j++) glint(shot.c, shot.at(Math.max(0, q - j * 0.05), bow).x + (shot.rand[i * 7 + j]! - 0.5) * 24, shot.at(Math.max(0, q - j * 0.05), bow).y + (shot.rand[i * 5 + j]! - 0.5) * 24, 6, p.ra);
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const grow = pop(seg(k, 0, 0.2));
      const gone = seg(k, 0.6, 1);
      // A thorn crown of ice, then it shatters.
      for (let i = 0; i < 9 + p.tier; i++) {
        const at = (i / (9 + p.tier)) * TAU;
        const long = (44 + shot.rand[i]! * 36 + p.tier * 3) * grow;
        const off = gone * 70;
        poly(c, [b.x + Math.cos(at - 0.22) * (14 + off), b.y + Math.sin(at - 0.22) * (14 + off), b.x + Math.cos(at) * (long + off), b.y + Math.sin(at) * (long + off), b.x + Math.cos(at + 0.22) * (14 + off), b.y + Math.sin(at + 0.22) * (14 + off)], `rgba(${p.ra},${0.85 * (1 - gone)})`, `rgba(255,255,255,${1 - gone})`, 1.6);
      }
      puffs(c, b.x, b.y + 8, 40 + easeOut(k) * 60, 22, '214,240,255', 0.5 * (1 - k), shot.rand, 15);
      star(c, b.x, b.y, 30 * grow * (1 - gone), '#ffffff', p.a, 6, 0.3);
      for (let i = 0; i < 10; i++) glint(c, b.x + (shot.rand[i]! - 0.5) * 160, b.y + (shot.rand[i + 10]! - 0.5) * 140 + k * 30, 10 * Math.sin(seg(k * 1.4 - shot.rand[i + 20]! * 0.4, 0, 1) * Math.PI));
    },
  },
  {
    name: 'Arcane Missiles', blurb: 'A circle, and then a swarm.', bow: 90,
    aim(shot, p) {
      guide(shot, p, 90);
      circle(shot.c, shot.a.x, shot.a.y, 36, shot.s * 1.6, p);
    },
    fly(shot, k, p) {
      circle(shot.c, shot.a.x, shot.a.y, 36 + k * 14, shot.s * 4, p, 1 - k);
      const n = 6 + p.tier;
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.5 - i * (0.5 / n), 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = (shot.rand[i]! - 0.5) * 320;
        const eased = q * q * (1.5 - 0.5 * q);
        const at = shot.at(eased, bow);
        trail(shot, eased, bow, i % 2 ? p.ra : p.rb, 9, 0.3);
        shine(shot.c, at.x, at.y, 16, p.ra, 1);
        star(shot.c, at.x, at.y, 7, '#ffffff', p.a, 4, 0.3, q * 20);
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      circle(c, b.x, b.y, 30 + easeOut(k) * 46, k * 5, p, 1 - k);
      for (let i = 0; i < 6 + p.tier; i++) {
        const q = seg(k * 1.8 - i * 0.06, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const x = b.x + (shot.rand[i]! - 0.5) * 80;
        const y = b.y + (shot.rand[i + 40]! - 0.5) * 80;
        shine(c, x, y, 34 * q, p.ra, 1 - q);
        star(c, x, y, 22 * (1 - q), '#ffffff', p.a, 4, 0.22, i);
      }
    },
  },
  {
    name: 'Soul Wraith', blurb: 'It goes through whatever it wants.', bow: -80,
    aim(shot, p) {
      guide(shot, p, -80);
      sprite(shot.c, shot.a.x + Math.sin(shot.s * 2) * 8, shot.a.y - 10 + Math.sin(shot.s * 3) * 6, 26, 0, () => skullWraith(shot.c, shot.s));
    },
    fly(shot, k, p) {
      const n = p.tier >= 4 ? 3 : 1;
      for (let i = n - 1; i >= 0; i--) {
        const bow = -80 + i * 90;
        const at = shot.at(k, bow);
        for (let j = 7; j >= 1; j--) {
          const g = shot.at(Math.max(0, k - j * 0.045), bow);
          const r = (i ? 14 : 30) * (1 - j / 9);
          disc(shot.c, g.x + Math.sin(j + k * 20) * 7, g.y + Math.cos(j + k * 18) * 7, r, radial(shot.c, g.x + Math.sin(j + k * 20) * 7, g.y + Math.cos(j + k * 18) * 7, r, [[0, `rgba(${p.ra},0.6)`], [1, `rgba(${p.rb},0)`]]));
        }
        shine(shot.c, at.x, at.y, 40, p.ra, 0.6);
        sprite(shot.c, at.x, at.y, i ? 20 : 34 + p.tier * 3, Math.sin(k * 14 + i) * 0.3, () => skullWraith(shot.c, shot.s * 3));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const loom = easeOut(seg(k, 0, 0.3));
      c.globalAlpha = 1 - seg(k, 0.3, 0.75);
      sprite(c, b.x, b.y - 10, (36 + p.tier * 3) * (1 + loom * 1.4), 0, () => skullWraith(c, shot.s * 4));
      c.globalAlpha = 1;
      for (let i = 0; i < 10 + p.tier; i++) {
        const at = (i / (10 + p.tier)) * TAU + k * 3;
        const x = b.x + Math.cos(at) * (20 + k * 80);
        const y = b.y + Math.sin(at) * (20 + k * 60) - k * 50;
        disc(c, x, y, 16 * (1 - k), radial(c, x, y, 16 * (1 - k) + 0.1, [[0, `rgba(${p.ra},0.8)`], [1, `rgba(${p.rb},0)`]]));
      }
      puffs(c, b.x, b.y, 50, 24, '8,20,18', 0.5 * (1 - k), shot.rand, 33, 30);
    },
  },
  {
    name: 'Phoenix Dive', blurb: 'A bird made of fire, falling.', bow: -130,
    aim(shot, p) {
      guide(shot, p, -130);
      shine(shot.c, shot.a.x, shot.a.y - 14, 46, p.ra, 0.6);
      sprite(shot.c, shot.a.x, shot.a.y - 14 + Math.sin(shot.s * 4) * 4, 34, 0, () => phoenix(shot.c, Math.sin(shot.s * 6)), Math.cos(shot.angle) < 0 ? -1 : 1);
    },
    fly(shot, k, p) {
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      const at = shot.at(k, -130);
      const next = shot.at(Math.min(1, k + 0.03), -130);
      const lean = Math.atan2(next.y - at.y, next.x - at.x);
      stream(shot, at, shot.at(Math.max(0, k - 0.5), -130), p, 1, 24 + p.tier * 2);
      shine(shot.c, at.x, at.y, 70, p.ra, 0.7);
      sprite(shot.c, at.x, at.y, 52 + p.tier * 4, flip < 0 ? lean + Math.PI : lean, () => phoenix(shot.c, Math.sin(k * 20)), flip);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const rise = seg(k, 0.15, 0.85);
      for (let i = 0; i < 10; i++) {
        const x = b.x + (i - 4.5) * 14;
        stream(shot, { x, y: b.y + 24 }, { x: x + Math.sin(i + k * 9) * 14, y: b.y - 30 - (i % 3) * 30 }, p, 1, 15 * (1 - k), 1 - k);
      }
      c.globalAlpha = 1 - seg(k, 0.6, 0.95);
      shine(c, b.x, b.y - rise * 100, 70, p.ra, 0.6 * (1 - rise));
      sprite(c, b.x, b.y - easeOut(rise) * 100, (60 + p.tier * 5) * pop(seg(k, 0.05, 0.3)), -1.57, () => phoenix(c, Math.sin(k * 24)));
      c.globalAlpha = 1;
    },
  },
  {
    name: 'Falling Star', blurb: 'Something very large from very high up.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      circle(shot.c, shot.b.x, shot.b.y + 14, 42, -shot.s, p, 0.9, 0.45);
      glint(shot.c, shot.b.x + 90, shot.b.y - 160, 14 + Math.sin(shot.s * 7) * 6, p.ra);
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      const q = k ** 1.7;
      const x = b.x + 130 * (1 - q);
      const y = b.y - 220 * (1 - q);
      oval(c, b.x, b.y + 16, 16 + k * 44, 6 + k * 14, `rgba(0,0,0,${k * 0.5})`);
      circle(c, b.x, b.y + 14, 42 + k * 16, -shot.s * 3, p, 1, 0.45);
      stream(shot, { x, y }, { x: x + 90, y: y - 150 }, p, 1, 30 + p.tier * 3);
      shine(c, x, y, 90, p.ra, 0.8);
      sprite(c, x, y, 30 + p.tier * 3 + k * 14, k * 6, () => meteor(c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.25), 1 - seg(k, 0.65, 1), 130 + p.tier * 6);
      const dome = easeOut(seg(k, 0, 0.35));
      const fade = 1 - seg(k, 0.2, 0.65);
      if (fade > 0) oval(c, b.x, b.y + 8, 20 + dome * (70 + p.tier * 6), 16 + dome * (52 + p.tier * 4), radial(c, b.x, b.y + 8, 20 + dome * (70 + p.tier * 6), [[0, `rgba(255,255,255,${fade})`], [0.5, `rgba(${p.ra},${fade * 0.8})`], [1, `rgba(${p.rb},0)`]]));
      puffs(c, b.x, b.y - easeOut(k) * 70, 46 + easeOut(k) * 40, 32, '40,26,22', 0.75 * seg(k, 0.15, 0.4) * (1 - k), shot.rand, 27, 60);
      for (let i = 0; i < 12 + p.tier * 2; i++) {
        const dir = shot.rand[i]! * 2 - 1;
        const x = b.x + dir * easeOut(k) * 130;
        const y = b.y - Math.sin(Math.min(1, k * 1.2) * Math.PI) * (40 + shot.rand[i + 30]! * 110) + k * 20;
        sprite(c, x, y, 7 + shot.rand[i + 60]! * 8, k * 12 * dir, () => meteor(c));
      }
    },
  },
  {
    name: 'Blade Judgment', blurb: 'Swords of light, point down.', bow: 30,
    aim(shot, p) {
      guide(shot, p, 30);
      circle(shot.c, shot.b.x, shot.b.y - 120, 30, shot.s, p, 0.8, 0.4);
      for (let i = 0; i < 3; i++) sprite(shot.c, shot.a.x + (i - 1) * 24, shot.a.y - 16 - Math.sin(shot.s * 3 + i) * 5, 20, -1.57, () => crystalSword(shot.c, p.a));
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      circle(c, b.x, b.y - 130, 30 + k * 40, shot.s * 3, p, 1, 0.4);
      const n = 3 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.5 - i * (0.5 / n), 0, 1);
        const x = b.x + (i - (n - 1) / 2) * 26;
        const y = b.y - 130 + q * q * 118;
        streak(c, x, y - 80 * q, x, y, 12, p.ra, q);
        sprite(c, x, y, 26 * pop(seg(q, 0, 0.3)), 1.57, () => crystalSword(c, p.a));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      circle(c, b.x, b.y + 16, 40 + easeOut(k) * 50, k * 2, p, 1 - k, 0.45);
      const n = 3 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const x = b.x + (i - (n - 1) / 2) * 26;
        streak(c, x, b.y - 140 * (1 - k), x, b.y + 12, 18 * (1 - k), p.ra, 1 - k);
        c.globalAlpha = 1 - seg(k, 0.6, 1);
        sprite(c, x, b.y - 8 + (i % 2) * 8, 26, 1.57 + Math.sin(k * 50 + i) * 0.08 * (1 - k), () => crystalSword(c, p.a));
        c.globalAlpha = 1;
      }
      star(c, b.x, b.y, 44 * pop(seg(k, 0.05, 0.25)) * (1 - seg(k, 0.4, 0.8)), '#ffffff', p.a, 4, 0.16);
    },
  },
  {
    name: 'Thorn Lash', blurb: 'The forest reaches out.', bow: 60,
    aim(shot, p) {
      guide(shot, p, 60);
      vine(shot, p, 0, 0.14 + Math.sin(shot.s * 3) * 0.03, 60, shot.s);
    },
    fly(shot, k, p) {
      for (let i = 0; i < 1 + (p.tier >= 3 ? 1 : 0) + (p.tier >= 6 ? 1 : 0); i++) vine(shot, p, 0, seg(k * (1 + i * 0.15) - i * 0.1, 0, 1), 60 - i * 90, shot.s * 2 + i);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const fade = 1 - seg(k, 0.65, 1);
      c.globalAlpha = fade;
      for (let i = 0; i < 1 + (p.tier >= 3 ? 1 : 0) + (p.tier >= 6 ? 1 : 0); i++) vine(shot, p, seg(k, 0.5, 1), 1, 60 - i * 90, shot.s * 2 + i);
      // It wraps round and squeezes.
      for (let j = 0; j < 3; j++) {
        c.strokeStyle = j % 2 ? p.a : p.d;
        c.lineWidth = 7 - j;
        c.beginPath();
        const r = 48 - easeOut(seg(k, 0, 0.3)) * 18 + j * 5;
        c.ellipse(b.x, b.y - 16 + j * 16, r, r * 0.38, (j - 1) * 0.35, 0, TAU * easeOut(seg(k, j * 0.05, 0.3 + j * 0.05)));
        c.stroke();
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 14 + p.tier; i++) {
        const at = shot.rand[i]! * TAU;
        const r = easeOut(k) * (40 + shot.rand[i + 30]! * 80);
        sprite(c, b.x + Math.cos(at) * r, b.y + Math.sin(at) * r + k * k * 60, 9 * fade, k * 8 + i, () => {
          poly(c, [-50, 0, -10, -26, 50, 0, -10, 26], i % 3 ? p.a : p.b, p.d, 6);
          lines(c, p.d, 4, [-50, 0, 40, 0]);
        });
      }
    },
  },
  {
    name: 'Void Rift', blurb: 'A hole opens. Things go into it.', bow: -50,
    aim(shot, p) {
      guide(shot, p, -50);
      rift(shot.c, shot.a.x, shot.a.y, 20, shot.s, p, shot.rand);
    },
    fly(shot, k, p) {
      const at = shot.at(easeOut(k), -50);
      trail(shot, easeOut(k), -50, p.ra, 26, 0.45);
      rift(shot.c, at.x, at.y, 18 + k * 16 + p.tier * 2, shot.s * 3, p, shot.rand);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const open = k < 0.7 ? pop(seg(k, 0, 0.3)) : 1 - seg(k, 0.7, 0.85);
      lit(c, () => {
        for (let i = 0; i < 24 + p.tier * 2; i++) {
          const q = (shot.rand[i]! + k * 2.6) % 1;
          if (k > 0.72) break;
          const at = shot.rand[i + 40]! * TAU + q * 3;
          const r = 120 * (1 - q);
          streak(c, b.x + Math.cos(at - 0.25) * (r + 26), b.y + Math.sin(at - 0.25) * (r + 26), b.x + Math.cos(at) * r, b.y + Math.sin(at) * r, 4, i % 2 ? p.ra : p.rb, q);
        }
      });
      rift(c, b.x, b.y, (38 + p.tier * 5) * open, shot.s * 4, p, shot.rand);
      if (k > 0.8) shine(c, b.x, b.y, 130, p.ra, 1 - seg(k, 0.8, 1));
    },
  },
];

function vine(shot: Parameters<Move['aim']>[0], p: Paint, from: number, to: number, bow: number, time: number): void {
  const { c } = shot;
  if (to - from <= 0.01) return;
  const pts: number[] = [];
  const point = (q: number): { x: number; y: number } => {
    const at = shot.at(q, bow);
    const w = Math.sin(q * 13 - time * 5) * 12 * Math.sin(q * Math.PI);
    return { x: at.x - Math.sin(shot.angle) * w, y: at.y + Math.cos(shot.angle) * w };
  };
  for (let i = 0; i <= 30; i++) {
    const at = point(from + ((to - from) * i) / 30);
    pts.push(at.x, at.y);
  }
  lines(c, p.d, 12, pts);
  lines(c, p.b, 7, pts);
  lines(c, p.a, 2.4, pts);
  for (let i = 2; i < 30; i += 3) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const side = i % 2 ? 1 : -1;
    const at = shot.angle + side * 1.3;
    poly(c, [x - 4, y, x + Math.cos(at) * 15, y + Math.sin(at) * 15, x + 4, y], p.a, p.d, 1.4);
  }
  const head = point(to);
  poly(c, [head.x + Math.cos(shot.angle) * 20, head.y + Math.sin(shot.angle) * 20, head.x + Math.cos(shot.angle + 2.3) * 12, head.y + Math.sin(shot.angle + 2.3) * 12, head.x + Math.cos(shot.angle - 2.3) * 12, head.y + Math.sin(shot.angle - 2.3) * 12], p.a, p.d, 2);
}

function rift(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number, p: Paint, rand: readonly number[]): void {
  if (r <= 2) return;
  shine(c, x, y, r * 2.2, p.ra, 0.6);
  for (let arm = 0; arm < 5; arm++) {
    const pts: number[] = [];
    for (let i = 0; i <= 14; i++) {
      const q = i / 14;
      const a = turn * 2 + (arm / 5) * TAU + q * 3.6;
      pts.push(x + Math.cos(a) * r * (1.6 - q * 1.3), y + Math.sin(a) * r * (1.6 - q * 1.3));
    }
    lit(c, () => lines(c, `rgba(${arm % 2 ? p.ra : p.rb},0.85)`, r * 0.13, pts));
  }
  disc(c, x, y, r, radial(c, x, y, r, [[0, '#000000'], [0.66, '#000000'], [0.85, p.d], [1, `rgba(${p.ra},0)`]]));
  for (let i = 0; i < 7; i++) disc(c, x + (rand[i]! - 0.5) * r, y + (rand[i + 7]! - 0.5) * r, 1.4, '#ffffff');
}
