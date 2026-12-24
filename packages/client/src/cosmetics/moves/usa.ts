// Attacks from the heartland.
import { bisonHead, cannon, cannonball, eagle, firework, flag, libertyBell, libertyTorch, stetson, woodAxe } from '../art/things.js';
import { disc, lines, lit, oval, poly, shine, sprite, star, streak, TAU, glint, radial } from '../art/kit.js';
import { easeOut } from '../fx.js';
import { cracks, guide, pop, puffs, seg, stream, trail, type Move } from './kit.js';

const RWB = ['255,70,80', '255,255,255', '80,140,255'];

/** A shell going off: falling embers on long tails. */
function burst(c: CanvasRenderingContext2D, x: number, y: number, k: number, color: string, rand: readonly number[], seed: number, reach: number): void {
  if (k <= 0 || k >= 1) return;
  shine(c, x, y, reach * 0.7, color, (1 - k) * 0.8);
  lit(c, () => {
    for (let i = 0; i < 26; i++) {
      const at = (i / 26) * TAU + rand[(seed + i) % 120]! * 0.25;
      const r = reach * (0.7 + rand[(seed + i + 30) % 120]! * 0.45);
      const px = x + Math.cos(at) * r * easeOut(k);
      const py = y + Math.sin(at) * r * easeOut(k) + k * k * 46;
      streak(c, x + Math.cos(at) * r * easeOut(k * 0.62), y + Math.sin(at) * r * easeOut(k * 0.62) + k * k * 24, px, py, 4.5, color, 1 - k);
      if ((i + Math.floor(k * 20)) % 3 === 0) disc(c, px, py, 2.4 * (1 - k), '#ffffff');
    }
  });
}

export const USA: readonly Move[] = [
  {
    name: 'Eagle Strike', blurb: 'Talons first, out of the sun.', bow: -90,
    aim(shot, p) {
      guide(shot, p, -90);
      sprite(shot.c, shot.a.x, shot.a.y - 14 + Math.sin(shot.s * 4) * 5, 36, 0, () => eagle(shot.c, Math.sin(shot.s * 7)), Math.cos(shot.angle) < 0 ? -1 : 1);
    },
    fly(shot, k, p) {
      const { c } = shot;
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      const at = shot.at(k, -90);
      const next = shot.at(Math.min(1, k + 0.03), -90);
      const lean = Math.atan2(next.y - at.y, next.x - at.x);
      trail(shot, k, -90, p.ra, 34, 0.35);
      for (const side of [-1, 1]) trail(shot, Math.max(0, k - 0.05), -90 + side * 22, side < 0 ? p.ra : p.rb, 7, 0.3);
      sprite(c, at.x, at.y, 46 + p.tier * 4, flip < 0 ? lean + Math.PI : lean, () => eagle(c, k < 0.7 ? Math.sin(k * 24) : 1), flip);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 3; i++) {
        const q = seg(k, i * 0.04, 0.16 + i * 0.04);
        if (q > 0) {
          const fade = 1 - seg(k, 0.5, 0.95);
          lit(c, () => {
            lines(c, `rgba(${p.ra},${fade * 0.6})`, 14, [b.x - 46 + i * 26, b.y - 50, b.x - 46 + i * 26 + 42 * q, b.y - 50 + 100 * q]);
            lines(c, `rgba(255,255,255,${fade})`, 4, [b.x - 46 + i * 26, b.y - 50, b.x - 46 + i * 26 + 42 * q, b.y - 50 + 100 * q]);
          });
        }
      }
      // Feathers drift down.
      for (let i = 0; i < 8 + p.tier; i++) {
        const x = b.x + (shot.rand[i]! - 0.5) * 140 * easeOut(k) + Math.sin(k * 9 + i) * 10;
        const y = b.y - 40 * shot.rand[i + 20]! + k * k * 90;
        sprite(c, x, y, 9, Math.sin(k * 7 + i) * 0.9, () => {
          poly(c, [-50, 0, -16, -18, 30, -14, 50, 0, 26, 14, -18, 16], i % 3 ? '#4a2a14' : '#f4f2ea', '#140a02', 5);
          lines(c, '#c8a878', 4, [-50, 0, 40, 0]);
        });
      }
      const away = seg(k, 0.12, 0.8);
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      sprite(c, b.x + away * 90 * flip, b.y - 10 - easeOut(away) * 110, (50 + p.tier * 4) * (1 - away * 0.5), -0.5 * away * flip, () => eagle(c, Math.sin(k * 26)), flip);
      star(c, b.x, b.y, 24 * pop(seg(k, 0, 0.18)) * (1 - seg(k, 0.4, 0.7)), '#ffffff', p.a);
    },
  },
  {
    name: 'Fireworks Salvo', blurb: 'The whole Fourth, all at once.', bow: 70,
    aim(shot, p) {
      guide(shot, p, 70);
      for (let i = 0; i < 3; i++) sprite(shot.c, shot.a.x + (i - 1) * 18, shot.a.y - 8, 20, -1.57 + (i - 1) * 0.35, () => firework(shot.c, i === 1 ? p.a : i ? '#2a5ad0' : '#d4172a'));
    },
    fly(shot, k, p) {
      const n = 3 + Math.floor(p.tier / 3);
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.25 - i * (0.25 / n), 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = (i - (n - 1) / 2) * 85;
        const at = shot.at(q, bow);
        const next = shot.at(Math.min(1, q + 0.02), bow);
        trail(shot, q, bow, '255,200,90', 12, 0.4);
        for (let j = 1; j < 6; j++) {
          const g = shot.at(Math.max(0, q - j * 0.045), bow);
          glint(shot.c, g.x + (shot.rand[i * 9 + j]! - 0.5) * 18, g.y + (shot.rand[i * 7 + j]! - 0.5) * 18, 7 - j, RWB[(i + j) % 3]);
        }
        sprite(shot.c, at.x, at.y, 24, Math.atan2(next.y - at.y, next.x - at.x), () => firework(shot.c, ['#d4172a', p.a, '#2a5ad0'][i % 3]));
      }
    },
    hit(shot, k, p) {
      const { c, b, rand } = shot;
      burst(c, b.x, b.y, seg(k, 0, 0.7), p.ra, rand, 1, 82 + p.tier * 5);
      burst(c, b.x - 50, b.y - 34, seg(k, 0.12, 0.82), RWB[0]!, rand, 31, 60);
      burst(c, b.x + 54, b.y - 20, seg(k, 0.22, 0.92), RWB[2]!, rand, 61, 60);
      if (p.tier >= 4) burst(c, b.x + 6, b.y - 66, seg(k, 0.32, 1), RWB[1]!, rand, 91, 70);
      if (p.tier >= 6) {
        burst(c, b.x - 30, b.y + 40, seg(k, 0.4, 1), '255,210,63', rand, 17, 56);
        star(c, b.x, b.y, 30 * pop(seg(k, 0.05, 0.3)) * (1 - seg(k, 0.5, 0.8)), '#ffffff', p.a);
      }
    },
  },
  {
    name: 'Cannon Volley', blurb: 'Fire when you see the whites of their sleeves.', bow: 34,
    aim(shot, p) {
      guide(shot, p, 34);
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      sprite(shot.c, shot.a.x, shot.a.y, 34, flip < 0 ? shot.angle + Math.PI : shot.angle, () => cannon(shot.c), flip);
      disc(shot.c, shot.a.x - Math.cos(shot.angle) * 28, shot.a.y - Math.sin(shot.angle) * 28 - 4, 3 + Math.random(), '#ffd23f');
    },
    fly(shot, k, p) {
      const { c, a } = shot;
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      const kick = Math.sin(seg(k, 0, 0.35) * Math.PI) * 14;
      sprite(c, a.x - Math.cos(shot.angle) * kick, a.y - Math.sin(shot.angle) * kick, 40, flip < 0 ? shot.angle + Math.PI : shot.angle, () => cannon(c), flip);
      const mouth = { x: a.x + Math.cos(shot.angle) * 36, y: a.y + Math.sin(shot.angle) * 36 };
      puffs(c, mouth.x, mouth.y, 20 + k * 40, 20, '220,216,208', 0.8 * (1 - k), shot.rand, 5);
      if (k < 0.3) {
        shine(c, mouth.x, mouth.y, 60, '255,190,80', 1 - k / 0.3);
        star(c, mouth.x, mouth.y, 34 * (1 - k / 0.3), '#fff2b0', '#ff8a1a', 9, 0.4, k * 5);
      }
      const n = 1 + Math.floor(p.tier / 3);
      for (let i = 0; i < n; i++) {
        const q = seg(k * (1 + (n - 1) * 0.18) - i * 0.18, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const at = shot.at(q, 34 - i * 40);
        for (let j = 1; j < 5; j++) {
          const g = shot.at(Math.max(0, q - j * 0.05), 34 - i * 40);
          puffs(c, g.x, g.y, 6, 8, '190,188,184', 0.4 - j * 0.07, shot.rand, j * 9);
        }
        trail(shot, q, 34 - i * 40, p.ra, 14, 0.2);
        sprite(c, at.x, at.y, 15 + p.tier, q * 9, () => cannonball(c));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.25), 1 - seg(k, 0.6, 1), 80 + p.tier * 6);
      stream(shot, { x: b.x, y: b.y + 10 }, { x: b.x, y: b.y - 60 }, p, 1, 26 * (1 - k), 1 - seg(k, 0, 0.55));
      puffs(c, b.x, b.y - easeOut(k) * 40, 36 + easeOut(k) * 70, 30, '90,84,80', 0.75 * (1 - k), shot.rand, 8, 40);
      for (let i = 0; i < 10 + p.tier; i++) {
        const at = shot.rand[i]! * TAU;
        const r = easeOut(k) * (40 + shot.rand[i + 40]! * 80);
        sprite(c, b.x + Math.cos(at) * r, b.y + Math.sin(at) * r * 0.7 + k * k * 80 - Math.sin(k * Math.PI) * 40, 6 + shot.rand[i + 80]! * 6, k * 14 + i, () => poly(c, [-46, -16, 40, -30, 24, 30, -20, 40], '#4a4038', '#0c0804', 8));
      }
    },
  },
  {
    name: 'Liberty Torch', blurb: 'Lady Liberty’s flame, thrown.', bow: -70,
    aim(shot, p) {
      guide(shot, p, -70);
      shine(shot.c, shot.a.x, shot.a.y - 20, 44, '255,170,40', 0.6);
      sprite(shot.c, shot.a.x, shot.a.y, 34, 0, () => libertyTorch(shot.c, shot.s));
    },
    fly(shot, k, p) {
      const at = shot.at(k, -70);
      const back = shot.at(Math.max(0, k - 0.45), -70);
      stream(shot, at, back, p, 1, 22 + p.tier * 2);
      shine(shot.c, at.x, at.y, 54, '255,170,40', 0.8);
      sprite(shot.c, at.x, at.y, 34 + p.tier * 2, k * 13, () => libertyTorch(shot.c, shot.s));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      // A crown of light rises where it lands.
      const up = pop(seg(k, 0, 0.3));
      lit(c, () => {
        for (let i = 0; i < 7; i++) {
          const at = -Math.PI + (i / 6) * Math.PI;
          const long = up * (90 + (i % 2) * 24) * (1 - seg(k, 0.65, 1));
          poly(c, [b.x + Math.cos(at - 0.13) * 24, b.y - 4 + Math.sin(at - 0.13) * 24, b.x + Math.cos(at) * long, b.y - 4 + Math.sin(at) * long, b.x + Math.cos(at + 0.13) * 24, b.y - 4 + Math.sin(at + 0.13) * 24], `rgba(${p.rb},${0.85 * (1 - k)})`);
        }
      });
      for (let i = 0; i < 9; i++) {
        const x = b.x + (i - 4) * 16;
        stream(shot, { x, y: b.y + 22 }, { x: x + (shot.rand[i]! - 0.5) * 24, y: b.y - 40 - shot.rand[i + 9]! * 40 }, p, 1, 12 * (1 - k), 1 - k);
      }
      sprite(c, b.x, b.y - 24 - easeOut(seg(k, 0.1, 0.4)) * 24, 46 * up * (1 - seg(k, 0.75, 1)), 0, () => libertyTorch(c, shot.s));
    },
  },
  {
    name: 'Bison Stampede', blurb: 'The plains get up and run.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.a.x, shot.a.y + Math.abs(Math.sin(shot.s * 8)) * 4, 30, 0, () => bisonHead(shot.c));
      puffs(shot.c, shot.a.x, shot.a.y + 26, 34, 10, '190,150,100', 0.4 + Math.sin(shot.s * 8) * 0.15, shot.rand, 3);
    },
    fly(shot, k, p) {
      const { c } = shot;
      const n = 3 + Math.floor(p.tier / 2);
      for (let i = n - 1; i >= 0; i--) {
        const q = seg(k * 1.35 - i * (0.35 / n), 0, 1);
        if (q <= 0) continue;
        const off = ((i % 3) - 1) * 34;
        const base = shot.at(q);
        const x = base.x - Math.sin(shot.angle) * off;
        const y = base.y + Math.cos(shot.angle) * off;
        const back = shot.at(Math.max(0, q - 0.14));
        puffs(c, back.x - Math.sin(shot.angle) * off, back.y + Math.cos(shot.angle) * off + 14, 26, 18, '186,142,92', 0.6, shot.rand, i * 11);
        streak(c, back.x - Math.sin(shot.angle) * off, back.y + Math.cos(shot.angle) * off, x, y, 24, p.ra, 0.45);
        sprite(c, x, y - Math.abs(Math.sin(q * 22 + i)) * 9, 24 + p.tier * 1.5, Math.sin(q * 22 + i) * 0.12, () => bisonHead(c));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.3), 1 - seg(k, 0.65, 1), 100);
      puffs(c, b.x, b.y + 16, 50 + easeOut(k) * 90, 34, '186,142,92', 0.85 * (1 - k), shot.rand, 2);
      puffs(c, b.x, b.y - 10, 30 + easeOut(k) * 50, 24, '220,184,130', 0.6 * (1 - k), shot.rand, 50);
      sprite(c, b.x, b.y - 8, (40 + p.tier * 4 + easeOut(k) * 34) * pop(seg(k, 0, 0.2)), Math.sin(k * 45) * 0.14 * (1 - k), () => {
        c.globalAlpha = 1 - seg(k, 0.45, 0.85);
        bisonHead(c);
        c.globalAlpha = 1;
      });
    },
  },
  {
    name: 'Old Glory Sweep', blurb: 'The colours, at full gallop.', bow: 110,
    aim(shot, p) {
      guide(shot, p, 110);
      sprite(shot.c, shot.a.x, shot.a.y - 8, 34, Math.sin(shot.s * 3) * 0.08, () => flag(shot.c, shot.s));
    },
    fly(shot, k, p) {
      const { c } = shot;
      for (let stripe = -2; stripe <= 2; stripe++) trail(shot, k, 110 + stripe * 9, stripe % 2 ? '255,255,255' : '224,36,54', 10, 0.55);
      for (let i = 0; i < 6 + p.tier; i++) {
        const q = Math.max(0, k - i * 0.05);
        const at = shot.at(q, 110 + Math.sin(i * 2.3) * 30);
        star(c, at.x, at.y, 8 - i * 0.4, '#ffffff', '#22306e', 5, 0.42, q * 9);
      }
      const at = shot.at(k, 110);
      sprite(c, at.x, at.y, 36 + p.tier * 3, Math.sin(k * 9) * 0.3, () => flag(c, shot.s * 2));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 13; i++) {
        const at = (i / 13) * TAU + k * 1.5;
        const r = 20 + easeOut(k) * 84;
        star(c, b.x + Math.cos(at) * r, b.y + Math.sin(at) * r, (11 + (i % 2) * 4) * (1 - k * 0.7), i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#e02436' : '#3a6ae0', '#ffffff', 5, 0.42, k * 6);
      }
      lit(c, () => {
        for (let i = 0; i < 12; i++) {
          const at = (i / 12) * TAU;
          poly(c, [b.x, b.y, b.x + Math.cos(at) * (60 + k * 60), b.y + Math.sin(at) * (60 + k * 60), b.x + Math.cos(at + 0.2) * (60 + k * 60), b.y + Math.sin(at + 0.2) * (60 + k * 60)], `rgba(${RWB[i % 3]},${0.4 * (1 - k)})`);
        }
      });
      sprite(c, b.x, b.y - 6, (44 + p.tier * 3) * pop(seg(k, 0, 0.25)) * (1 - seg(k, 0.75, 1)), 0, () => flag(c, shot.s * 2));
    },
  },
  {
    name: 'Freedom Bell', blurb: 'Let it ring, right on them.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.b.x, shot.b.y - 82, 26, Math.sin(shot.s * 4) * 0.35, () => libertyBell(shot.c));
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      const fall = seg(k, 0.3, 1) ** 2;
      oval(c, b.x, b.y + 24, 20 + k * 36, 7 + k * 9, `rgba(0,0,0,${0.2 + k * 0.3})`);
      for (let i = 1; i <= 3; i++) streak(c, b.x - 44 + i * 22, b.y - 180 + fall * 90, b.x - 44 + i * 22, b.y - 130 + fall * 120, 7, p.ra, fall);
      sprite(c, b.x, b.y - 130 + fall * 122, 44 + p.tier * 4, Math.sin(k * 22) * 0.4 * (1 - fall), () => libertyBell(c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 5; i++) {
        const q = seg(k * 1.6 - i * 0.16, 0, 1);
        if (q <= 0 || q >= 1) continue;
        for (const side of [0, Math.PI]) {
          c.strokeStyle = `rgba(${i % 2 ? p.ra : '255,220,140'},${1 - q})`;
          c.lineWidth = 7 * (1 - q) + 1;
          c.beginPath();
          c.arc(b.x, b.y - 8, 40 + q * 90, side - 0.8, side + 0.8);
          c.stroke();
        }
      }
      puffs(c, b.x, b.y + 22, 40 + easeOut(k) * 70, 22, '200,180,150', 0.6 * (1 - k), shot.rand, 12);
      sprite(c, b.x, b.y - 8, (50 + p.tier * 4) * (1 - seg(k, 0.75, 1)), Math.sin(k * 34) * 0.3 * (1 - k), () => libertyBell(c));
      for (let i = 0; i < 6 + p.tier; i++) {
        const at = (i / (6 + p.tier)) * TAU;
        star(c, b.x + Math.cos(at) * (30 + easeOut(k) * 80), b.y + Math.sin(at) * (30 + easeOut(k) * 80), 9 * (1 - k), '#ffe278', '#8a6400');
      }
    },
  },
  {
    name: 'Rail Splitter', blurb: 'One good swing of a frontier axe.', bow: 60,
    aim(shot, p) {
      guide(shot, p, 60);
      sprite(shot.c, shot.a.x, shot.a.y, 32, -0.8 + Math.sin(shot.s * 3) * 0.12, () => woodAxe(shot.c));
    },
    fly(shot, k, p) {
      const at = shot.at(k, 60);
      trail(shot, k, 60, p.ra, 30, 0.32);
      for (let i = 3; i >= 1; i--) {
        const g = shot.at(Math.max(0, k - i * 0.04), 60);
        shot.c.globalAlpha = 0.38 - i * 0.09;
        sprite(shot.c, g.x, g.y, 42, k * 20 - i * 0.7, () => woodAxe(shot.c));
        shot.c.globalAlpha = 1;
      }
      sprite(shot.c, at.x, at.y, 46 + p.tier * 3, k * 20, () => woodAxe(shot.c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const open = (1 - seg(k, 0.4, 0.9)) * easeOut(seg(k, 0, 0.12));
      lit(c, () => poly(c, [b.x - 6 - 12 * open, b.y - 90, b.x + 8, b.y - 20, b.x + 4 + 14 * open, b.y + 90, b.x - 8, b.y + 20], `rgba(${p.ra},${open})`));
      lines(c, `rgba(255,255,255,${open})`, 4, [b.x - 2, b.y - 88, b.x + 6, b.y - 14, b.x - 4, b.y + 16, b.x + 2, b.y + 88]);
      // Splinters.
      for (let i = 0; i < 18 + p.tier * 2; i++) {
        const side = i % 2 ? 1 : -1;
        const x = b.x + side * easeOut(k) * (24 + shot.rand[i]! * 110);
        const y = b.y - 40 + shot.rand[i + 30]! * 80 - Math.sin(k * Math.PI) * 30 + k * k * 70;
        sprite(c, x, y, 7 + shot.rand[i + 60]! * 9, k * 11 * side + i, () => poly(c, [-50, -8, 44, -18, 50, 6, -30, 18], i % 3 ? '#c8944c' : '#8a5a28', '#3a1e04', 6));
      }
      sprite(c, b.x - 14, b.y - 8, 54, 0.5 + Math.sin(k * 60) * 0.1 * Math.max(0, 1 - k * 2), () => woodAxe(c));
    },
  },
  {
    name: 'Liftoff', blurb: 'Ignition, and straight at them.', bow: 80,
    aim(shot, p) {
      guide(shot, p, 80);
      sprite(shot.c, shot.a.x, shot.a.y, 30, -1.57, () => firework(shot.c, '#e8ecf4'));
      puffs(shot.c, shot.a.x, shot.a.y + 30, 24, 12, '230,230,236', 0.55, shot.rand, Math.floor(shot.s * 8));
    },
    fly(shot, k, p) {
      const q = k * k * (1.6 - 0.6 * k);
      const at = shot.at(q, 80);
      const next = shot.at(Math.min(1, q + 0.02), 80);
      const lean = q < 0.99 ? Math.atan2(next.y - at.y, next.x - at.x) : shot.angle;
      for (let i = 0; i < 12; i++) {
        const g = shot.at(Math.max(0, q - i * 0.05), 80);
        puffs(shot.c, g.x, g.y, 10 + i * 2, 10 + i, '226,224,230', 0.5 - i * 0.035, shot.rand, i * 7);
      }
      const nozzle = { x: at.x - Math.cos(lean) * 30, y: at.y - Math.sin(lean) * 30 };
      stream(shot, nozzle, { x: nozzle.x - Math.cos(lean) * 70, y: nozzle.y - Math.sin(lean) * 70 }, p, 1, 13);
      sprite(shot.c, at.x, at.y, 40 + p.tier * 3, lean, () => firework(shot.c, '#e8ecf4'));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const up = easeOut(seg(k, 0, 0.5));
      stream(shot, b, { x: b.x, y: b.y - 110 * up }, p, 1, 20 * (1 - k), 1 - seg(k, 0.2, 0.7));
      puffs(c, b.x, b.y - 100 * up, 30 + up * 44, 26 + up * 10, '90,70,70', 0.75 * (1 - k), shot.rand, 4);
      puffs(c, b.x, b.y - 100 * up, 24 + up * 30, 20, '255,170,70', 0.8 * (1 - seg(k, 0, 0.6)), shot.rand, 44);
      puffs(c, b.x, b.y + 16, 40 + easeOut(k) * 90, 24, '210,206,200', 0.65 * (1 - k), shot.rand, 74);
      for (let i = 0; i < 8 + p.tier; i++) {
        const at = (i / (8 + p.tier)) * TAU;
        glint(c, b.x + Math.cos(at) * easeOut(k) * 90, b.y - 40 + Math.sin(at) * easeOut(k) * 70, 14 * (1 - k), p.ra);
      }
    },
  },
  {
    name: 'Hat Toss', blurb: 'A ten-gallon hat at forty miles an hour.', bow: -100,
    aim(shot, p) {
      guide(shot, p, -100);
      sprite(shot.c, shot.a.x, shot.a.y - 16 + Math.sin(shot.s * 4) * 4, 32, Math.sin(shot.s * 2) * 0.15, () => stetson(shot.c));
    },
    fly(shot, k, p) {
      const at = shot.at(k, -100);
      trail(shot, k, -100, p.ra, 34, 0.35);
      for (let i = 1; i <= 3; i++) {
        const g = shot.at(Math.max(0, k - i * 0.05), -100);
        shot.c.globalAlpha = 0.35 - i * 0.08;
        oval(shot.c, g.x, g.y, 34, 11, p.a);
        shot.c.globalAlpha = 1;
      }
      sprite(shot.c, at.x, at.y, 40 + p.tier * 3, Math.sin(k * 30) * 0.25, () => stetson(shot.c), Math.cos(k * 20) > -0.2 ? 1 : 0.5);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 6 + p.tier; i++) {
        const at = (i / (6 + p.tier)) * TAU + k * 3;
        star(c, b.x + Math.cos(at) * (24 + easeOut(k) * 80), b.y + Math.sin(at) * (24 + easeOut(k) * 80), 14 * (1 - k), '#ffd23f', '#6a4a00', 5, 0.45, k * 8);
      }
      lit(c, () => {
        c.strokeStyle = `rgba(${p.ra},${1 - k})`;
        c.lineWidth = 5;
        c.beginPath();
        c.ellipse(b.x, b.y + 6, 20 + easeOut(k) * 100, 8 + easeOut(k) * 34, 0, 0, TAU);
        c.stroke();
      });
      disc(c, b.x, b.y, 40 * (1 - k), radial(c, b.x, b.y, 40, [[0, `rgba(${p.rb},0.8)`], [1, `rgba(${p.rb},0)`]]));
      const hop = Math.abs(Math.sin(k * Math.PI * 2.5)) * 60 * (1 - k);
      sprite(c, b.x + k * 30, b.y - 20 - hop, 46 * (1 - seg(k, 0.8, 1)), Math.sin(k * 18) * 0.4 * (1 - k), () => stetson(c));
    },
  },
];
