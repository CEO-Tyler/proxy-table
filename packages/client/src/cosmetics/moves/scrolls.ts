// Attacks of the northern holds.
import { arrowShaft, cheeseWheel, dragonHead, dwemerGear, ebonyBlade, mammothClub, nordAxe, soulGem, sweetroll, wolfHead } from '../art/things.js';
import { disc, lines, lit, oval, poly, radial, shine, sprite, star, streak, TAU, glint } from '../art/kit.js';
import { easeOut } from '../fx.js';
import { cracks, guide, pop, puffs, seg, stream, trail, type Move } from './kit.js';

/** A carved letter of an old tongue: wedges cut with a claw. */
function rune(c: CanvasRenderingContext2D, x: number, y: number, size: number, n: number, color: string): void {
  const s = size / 10;
  const cuts = [[-8, -8, -2, 8], [0, -9, 0, 9], [-7, 0, 7, -5], [2, -8, 9, 7], [-8, 7, 8, 7], [-3, -3, 6, 2]];
  for (let i = 0; i < 3; i++) {
    const [x0, y0, x1, y1] = cuts[(n * 5 + i * 7) % cuts.length]!;
    poly(c, [x + x0! * s, y + y0! * s, x + x1! * s + 2.2 * s, y + y1! * s, x + x1! * s - 1.4 * s, y + y1! * s], color);
  }
}

export const SCROLLS: readonly Move[] = [
  {
    name: 'Dragon Breath', blurb: 'A great head rears up and breathes.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.a.x, shot.a.y, 34, shot.angle, () => dragonHead(shot.c, 0.15 + Math.sin(shot.s * 4) * 0.1, p.b, p.d, p.a), Math.cos(shot.angle) < 0 ? -1 : 1);
    },
    fly(shot, k, p) {
      const head = shot.at(easeOut(k) * 0.28);
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      shine(shot.c, head.x, head.y, 80, p.ra, 0.5);
      stream(shot, { x: head.x + Math.cos(shot.angle) * 30, y: head.y + Math.sin(shot.angle) * 30 }, shot.b, p, seg(k, 0.2, 1), 26 + p.tier * 2);
      sprite(shot.c, head.x, head.y, 46 + p.tier * 3, shot.angle, () => dragonHead(shot.c, seg(k, 0, 0.4), p.b, p.d, p.a), flip);
    },
    hit(shot, k, p) {
      const head = shot.at(0.28);
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      const fade = 1 - seg(k, 0.45, 0.75);
      if (fade > 0) {
        stream(shot, head, shot.b, p, 1, 26 + p.tier * 2, fade);
        sprite(shot.c, head.x, head.y, (46 + p.tier * 3) * (0.6 + fade * 0.4), shot.angle, () => dragonHead(shot.c, fade, p.b, p.d, p.a), flip);
      }
      for (let i = 0; i < 14; i++) {
        const x = shot.b.x + (shot.rand[i]! - 0.5) * 100;
        const y = shot.b.y + (shot.rand[i + 14]! - 0.5) * 60 - k * 70 * shot.rand[i + 28]!;
        stream(shot, { x, y: y + 16 }, { x, y: y - 26 * (1 - k) }, p, 1, 9 * (1 - k), (1 - k) * 0.6);
      }
      puffs(shot.c, shot.b.x, shot.b.y - k * 40, 50, 26, '30,22,20', 0.5 * seg(k, 0.3, 0.6) * (1 - k), shot.rand, 7, 30);
    },
  },
  {
    name: 'Thu’um', blurb: 'A word of power rolls across the table.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      for (let i = 0; i < 3; i++) rune(shot.c, shot.a.x + (i - 1) * 24, shot.a.y - 40 - Math.sin(shot.s * 3 + i) * 4, 9, i + 2, p.a);
    },
    fly(shot, k, p) {
      const { c } = shot;
      for (let i = 0; i < 7; i++) {
        const q = k * 1.25 - i * 0.09;
        if (q <= 0 || q > 1) continue;
        const at = shot.at(q);
        const r = 18 + q * (52 + p.tier * 4);
        c.save();
        c.translate(at.x, at.y);
        c.rotate(shot.angle);
        lit(c, () => {
          for (const [w, color] of [[16, `rgba(${p.ra},0.22)`], [7, `rgba(${p.rb},0.6)`], [2, 'rgba(255,255,255,0.9)']] as const) {
            c.strokeStyle = color;
            c.lineWidth = w * (1 - i / 9);
            c.beginPath();
            c.ellipse(0, 0, r * 0.34, r, 0, -1.45, 1.45);
            c.stroke();
          }
        });
        c.restore();
      }
      for (let i = 0; i < 3; i++) {
        const q = Math.min(1, k * 1.15 - i * 0.14);
        if (q <= 0) continue;
        const at = shot.at(q);
        shine(c, at.x, at.y, 36, p.ra, 0.7);
        rune(c, at.x, at.y, 17 + p.tier, i * 3 + 1, '#ffffff');
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      // Everything there is thrown the way the shout was going.
      for (let i = 0; i < 22; i++) {
        const spread = (shot.rand[i]! - 0.5) * 2.2;
        const far = easeOut(k) * (40 + shot.rand[i + 22]! * 140);
        const at = shot.angle + spread;
        streak(c, b.x + Math.cos(at) * far * 0.5, b.y + Math.sin(at) * far * 0.5, b.x + Math.cos(at) * far, b.y + Math.sin(at) * far, 7 * (1 - k), i % 2 ? p.ra : p.rb, 1 - k);
      }
      for (let i = 0; i < 6; i++) {
        const at = (i / 6) * TAU + k;
        c.globalAlpha = Math.max(0, 1 - k * 1.2);
        rune(c, b.x + Math.cos(at) * (20 + easeOut(k) * 70), b.y + Math.sin(at) * (20 + easeOut(k) * 70), 13, i, p.a);
        c.globalAlpha = 1;
      }
    },
  },
  {
    name: 'Arrow Volley', blurb: 'Loosed from a long bow. Mind your knees.', bow: 46,
    aim(shot, p) {
      guide(shot, p, 46);
      sprite(shot.c, shot.a.x, shot.a.y, 24, shot.angle, () => arrowShaft(shot.c, p.b));
    },
    fly(shot, k, p) {
      const n = 3 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.45 - i * (0.45 / n), 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = 46 + (i - (n - 1) / 2) * 26;
        const at = shot.at(q, bow);
        const next = shot.at(Math.min(1, q + 0.02), bow);
        trail(shot, q, bow, p.ra, 6, 0.22);
        sprite(shot.c, at.x, at.y, 30, Math.atan2(next.y - at.y, next.x - at.x), () => arrowShaft(shot.c, p.b));
        if (p.tier >= 4) shine(shot.c, at.x, at.y, 20, p.ra, 0.8);
      }
    },
    hit(shot, k, p) {
      const n = 3 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const x = shot.b.x + (i - (n - 1) / 2) * 17;
        const y = shot.b.y + (i % 2 ? 9 : -9);
        const tremble = Math.sin(k * 60 + i) * 0.18 * Math.max(0, 1 - k * 2.5);
        const lean = shot.angle + (shot.rand[i]! - 0.5) * 0.5 + tremble;
        sprite(shot.c, x - Math.cos(lean) * 18, y - Math.sin(lean) * 18, 28, lean, () => arrowShaft(shot.c, p.b));
        glint(shot.c, x, y, 26 * (1 - seg(k, 0, 0.35)), p.ra);
      }
      puffs(shot.c, shot.b.x, shot.b.y + 14, 40, 14, '150,130,100', 0.5 * (1 - k), shot.rand, 3);
    },
  },
  {
    name: 'Daedric Cleave', blurb: 'A black blade tears the air open.', bow: 30,
    aim(shot, p) {
      guide(shot, p, 30);
      shine(shot.c, shot.a.x, shot.a.y, 46, p.ra, 0.4);
      sprite(shot.c, shot.a.x, shot.a.y - 6, 40, -1.2 + Math.sin(shot.s * 3) * 0.08, () => ebonyBlade(shot.c, p.a));
    },
    fly(shot, k, p) {
      const at = shot.at(easeOut(k), 30);
      for (let i = 4; i >= 1; i--) {
        const q = Math.max(0, easeOut(k) - i * 0.06);
        const g = shot.at(q, 30);
        shot.c.globalAlpha = 0.45 - i * 0.09;
        sprite(shot.c, g.x, g.y - seg(k, 0.5, 1) * 50, 56, -1.9, () => ebonyBlade(shot.c, p.a));
        shot.c.globalAlpha = 1;
      }
      shine(shot.c, at.x, at.y - seg(k, 0.5, 1) * 50, 70, p.ra, 0.55);
      sprite(shot.c, at.x, at.y - seg(k, 0.5, 1) * 50, 56 + p.tier * 3, -1.9 - seg(k, 0.6, 1) * 0.4, () => ebonyBlade(shot.c, p.a));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const swing = easeOut(seg(k, 0, 0.14));
      cracks(shot, p.d, p.ra, seg(k, 0.1, 0.4), 1 - seg(k, 0.6, 1), 90 + p.tier * 6);
      // The cut hangs in the air, bright, then closes.
      const open = (1 - seg(k, 0.35, 0.9)) * swing;
      for (let i = 0; i < 1 + (p.tier >= 4 ? 1 : 0) + (p.tier >= 7 ? 1 : 0); i++) {
        c.save();
        c.translate(b.x, b.y);
        c.rotate(0.75 - i * 1.3);
        const len = (100 + p.tier * 8) * (0.4 + swing * 0.6) * (1 - i * 0.18);
        lit(c, () => {
          poly(c, [-len, 0, 0, -16 * open, len, 0, 0, 16 * open], `rgba(${p.ra},0.85)`);
          poly(c, [-len * 0.9, 0, 0, -6 * open, len * 0.9, 0, 0, 6 * open], 'rgba(255,255,255,0.95)');
        });
        c.restore();
      }
      if (k < 0.55) sprite(c, b.x + 44 * swing - 22, b.y - 34 + 62 * swing, 56, -1.9 + swing * 2.9, () => ebonyBlade(c, p.a));
      puffs(c, b.x, b.y - k * 50, 60, 20, '20,8,14', 0.55 * (1 - k), shot.rand, 11, 50);
    },
  },
  {
    name: 'War Axe', blurb: 'Thrown end over end, the way of the mead hall.', bow: 70,
    aim(shot, p) {
      guide(shot, p, 70);
      sprite(shot.c, shot.a.x, shot.a.y, 34, -0.7 + Math.sin(shot.s * 2.5) * 0.15, () => nordAxe(shot.c));
    },
    fly(shot, k, p) {
      const at = shot.at(k, 70);
      trail(shot, k, 70, p.ra, 26, 0.3);
      for (let i = 3; i >= 1; i--) {
        const g = shot.at(Math.max(0, k - i * 0.04), 70);
        shot.c.globalAlpha = 0.4 - i * 0.1;
        sprite(shot.c, g.x, g.y, 40, k * 22 - i * 0.7, () => nordAxe(shot.c));
        shot.c.globalAlpha = 1;
      }
      sprite(shot.c, at.x, at.y, 44 + p.tier * 3, k * 22, () => nordAxe(shot.c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.3), 1 - seg(k, 0.55, 1), 70 + p.tier * 5);
      // It bites and quivers, and frost spreads from the bite.
      const shake = Math.sin(k * 70) * 0.12 * Math.max(0, 1 - k * 2);
      for (let i = 0; i < 8 + p.tier; i++) {
        const at = (i / (8 + p.tier)) * TAU;
        const h = easeOut(seg(k, 0.05, 0.3)) * (20 + shot.rand[i]! * 30) * (1 - seg(k, 0.7, 1));
        const x = b.x + Math.cos(at) * 30;
        const y = b.y + Math.sin(at) * 22;
        poly(c, [x + Math.cos(at + 1.57) * 6, y + Math.sin(at + 1.57) * 6, x + Math.cos(at) * h, y + Math.sin(at) * h, x + Math.cos(at - 1.57) * 6, y + Math.sin(at - 1.57) * 6], `rgba(${p.ra},0.75)`, '#ffffff', 1);
      }
      sprite(c, b.x - 12, b.y - 6, 52, 0.55 + shake, () => nordAxe(c));
    },
  },
  {
    name: 'Soul Trap', blurb: 'What it strikes is drawn into the gem.', bow: -60,
    aim(shot, p) {
      guide(shot, p, -60);
      shine(shot.c, shot.a.x, shot.a.y, 36, p.ra, 0.6);
      sprite(shot.c, shot.a.x, shot.a.y + Math.sin(shot.s * 3) * 5, 24, Math.sin(shot.s * 2) * 0.2, () => soulGem(shot.c, p.a));
    },
    fly(shot, k, p) {
      const at = shot.at(k, -60);
      trail(shot, k, -60, p.ra, 20, 0.5);
      for (let i = 0; i < 3; i++) {
        const q = Math.max(0, k - 0.05);
        const g = shot.at(q, -60);
        const spin = k * 26 + (i * TAU) / 3;
        disc(shot.c, g.x + Math.cos(spin) * 22, g.y + Math.sin(spin) * 22, 4, p.b);
      }
      shine(shot.c, at.x, at.y, 40, p.ra, 0.9);
      sprite(shot.c, at.x, at.y, 22 + p.tier * 2, k * 8, () => soulGem(shot.c, p.a));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const gemY = b.y - 70 * easeOut(seg(k, 0, 0.3));
      lit(c, () => {
        for (let i = 0; i < 9; i++) {
          const q = (i / 9 + k * 2.4) % 1;
          if (k > 0.75) break;
          const at = i * 2.4 + q * 5;
          const r = 60 * (1 - q);
          const x = b.x + Math.cos(at) * r;
          const y = b.y + Math.sin(at) * r * 0.5 + (gemY - b.y) * q;
          streak(c, b.x + Math.cos(at - 0.5) * r * 1.2, b.y + Math.sin(at - 0.5) * r * 0.6 + (gemY - b.y) * q * 0.7, x, y, 9 * (1 - q) + 2, i % 2 ? p.ra : p.rb, 0.9);
        }
      });
      const full = seg(k, 0.1, 0.75);
      shine(c, b.x, gemY, 30 + full * 60, p.ra, 0.4 + full * 0.6);
      if (k < 0.82) sprite(c, b.x, gemY, 24 + full * 22, Math.sin(k * 40) * 0.15 * full, () => soulGem(c, p.a));
      else {
        for (let i = 0; i < 12; i++) {
          const at = (i / 12) * TAU;
          const r = seg(k, 0.82, 1) * 110;
          poly(c, [b.x + Math.cos(at) * r, gemY + Math.sin(at) * r, b.x + Math.cos(at + 0.2) * (r + 18), gemY + Math.sin(at + 0.2) * (r + 18), b.x + Math.cos(at - 0.1) * (r + 9), gemY + Math.sin(at - 0.1) * (r + 9)], p.a, '#fff', 1);
        }
      }
    },
  },
  {
    name: 'Giant’s Club', blurb: 'Down it comes, and up you go.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.b.x, shot.b.y - 90 - Math.sin(shot.s * 3) * 8, 26, 1.2, () => mammothClub(shot.c));
      shot.c.fillStyle = 'rgba(0,0,0,0.3)';
      oval(shot.c, shot.b.x, shot.b.y + 16, 30, 9, shot.c.fillStyle);
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      oval(c, b.x, b.y + 16, 20 + k * 50, 8 + k * 14, `rgba(0,0,0,${0.2 + k * 0.35})`);
      const raise = 1 - seg(k, 0.7, 1) ** 2;
      sprite(c, b.x - 40 * raise, b.y - 40 - 110 * raise, 60 + p.tier * 5 + k * 24, 1.35 - raise * 1.7, () => mammothClub(c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.25), 1 - seg(k, 0.65, 1), 120 + p.tier * 6);
      puffs(c, b.x, b.y + 12, 40 + easeOut(k) * 90, 30, '150,120,90', 0.75 * (1 - k), shot.rand, 2);
      for (let i = 0; i < 12 + p.tier * 2; i++) {
        const dir = shot.rand[i]! * 2 - 1;
        const x = b.x + dir * (20 + k * 110);
        const y = b.y + 10 - Math.sin(Math.min(1, k * 1.3) * Math.PI) * (30 + shot.rand[i + 30]! * 90);
        sprite(c, x, y, 7 + shot.rand[i + 60]! * 7, k * 9 * dir, () => poly(c, [-40, -20, 10, -44, 44, -6, 24, 36, -30, 30], '#7a6a5a', '#221a12', 7));
      }
      sprite(c, b.x, b.y - 34 - easeOut(seg(k, 0.35, 0.8)) * 60, 82 + p.tier * 5, 1.35 - seg(k, 0.35, 0.8) * 0.8, () => mammothClub(c));
    },
  },
  {
    name: 'Wolf Pack', blurb: 'Pale hunters leap the table.', bow: 80,
    aim(shot, p) {
      guide(shot, p, 80);
      sprite(shot.c, shot.a.x, shot.a.y - 4, 28, 0, () => wolfHead(shot.c, p.a, p.d), Math.cos(shot.angle) < 0 ? -1 : 1);
    },
    fly(shot, k, p) {
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      const n = 3 + (p.tier >= 5 ? 2 : 0);
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.35 - i * (0.35 / n), 0, 1);
        if (q <= 0) continue;
        const bow = (i % 2 ? -1 : 1) * (50 + i * 16);
        const at = shot.at(q, bow);
        const next = shot.at(Math.min(1, q + 0.03), bow);
        trail(shot, q, bow, p.ra, 22, 0.28);
        shine(shot.c, at.x, at.y, 30, p.ra, 0.55);
        const lean = Math.atan2(next.y - at.y, next.x - at.x);
        sprite(shot.c, at.x, at.y - Math.abs(Math.sin(q * 16)) * 7, 30, flip < 0 ? lean + Math.PI : lean, () => wolfHead(shot.c, p.a, p.d), flip);
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      // Jaws shut from above and below.
      const shut = easeOut(seg(k, 0, 0.16));
      const gap = (1 - shut) * 60 + 4;
      const fade = 1 - seg(k, 0.4, 0.7);
      if (fade > 0) {
        c.globalAlpha = fade;
        for (const side of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const x = b.x - 40 + i * 16;
            const long = i === 1 || i === 4 ? 36 : 22;
            poly(c, [x - 7, b.y + side * (gap + 30), x, b.y + side * gap - side * (long - 30) * 0.4, x + 7, b.y + side * (gap + 30)], '#f4f0e4', p.a, 2);
          }
        }
        c.globalAlpha = 1;
      }
      for (let i = 0; i < 3; i++) {
        const q = seg(k, 0.15 + i * 0.08, 0.3 + i * 0.08);
        if (q > 0) lines(c, `rgba(${p.ra},${1 - seg(k, 0.5, 1)})`, 6, [b.x - 40 + i * 22, b.y - 36, b.x - 40 + i * 22 + 34 * q, b.y - 36 + 76 * q]);
      }
    },
  },
  {
    name: 'Sweetroll Toss', blurb: 'Someone is going to want that back.', bow: -90,
    aim(shot, p) {
      guide(shot, p, -90);
      sprite(shot.c, shot.a.x, shot.a.y + Math.sin(shot.s * 4) * 5, 26, Math.sin(shot.s * 2) * 0.15, () => sweetroll(shot.c));
    },
    fly(shot, k, p) {
      const at = shot.at(k, -90);
      trail(shot, k, -90, p.ra, 16, 0.3);
      for (let i = 0; i < 5 + p.tier; i++) {
        const g = shot.at(Math.max(0, k - 0.05 - i * 0.03), -90);
        disc(shot.c, g.x + Math.sin(i * 5 + k * 9) * 10, g.y + Math.cos(i * 3) * 10 + i * 2, 3, i % 2 ? '#fff6e8' : '#e8b468');
      }
      sprite(shot.c, at.x, at.y, 34 + p.tier * 3, k * 11, () => sweetroll(shot.c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const splat = easeOut(seg(k, 0, 0.18));
      const fade = 1 - seg(k, 0.6, 1);
      // Icing, everywhere.
      for (let i = 0; i < 16; i++) {
        const at = (i / 16) * TAU;
        const r = splat * (24 + shot.rand[i]! * 46);
        disc(c, b.x + Math.cos(at) * r, b.y + Math.sin(at) * r + k * 20, (6 + shot.rand[i + 16]! * 10) * fade, '#fdf6ea', '#c8b080', 1);
      }
      disc(c, b.x, b.y + k * 14, 30 * splat * fade, '#fffaf0', '#c8b080', 1.5);
      for (let i = 0; i < 7; i++) sprite(c, b.x + (shot.rand[i]! - 0.5) * 140 * k, b.y - Math.sin(k * Math.PI) * 60 * shot.rand[i + 9]! + k * 20, 9, k * 10 + i, () => cheeseWheel(c));
      if (p.tier >= 4) star(c, b.x, b.y - 46, 16 * pop(seg(k, 0.2, 0.45)) * fade, p.a, '#fff');
    },
  },
  {
    name: 'Dwemer Barrage', blurb: 'Brass gears, spun up and let go.', bow: 40,
    aim(shot, p) {
      guide(shot, p, 40);
      sprite(shot.c, shot.a.x, shot.a.y, 30, 0, () => dwemerGear(shot.c, shot.s * 3));
    },
    fly(shot, k, p) {
      for (let i = 0; i < 3 + Math.floor(p.tier / 2); i++) {
        const q = seg(k * 1.5 - i * 0.1, 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = 40 * (i % 2 ? -1 : 1) * (1 + i * 0.4);
        const at = shot.at(q, bow);
        puffs(shot.c, shot.at(Math.max(0, q - 0.1), bow).x, shot.at(Math.max(0, q - 0.1), bow).y, 10, 9, '220,230,230', 0.35, shot.rand, i * 9);
        shine(shot.c, at.x, at.y, 24, p.ra, 0.5);
        sprite(shot.c, at.x, at.y, 22 + (i % 2) * 8, 0, () => dwemerGear(shot.c, q * 30));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 3 + Math.floor(p.tier / 2); i++) {
        const at = i * 2.2;
        const r = 14 + i * 7;
        sprite(c, b.x + Math.cos(at) * r, b.y + Math.sin(at) * r, (24 + (i % 2) * 8) * (1 - seg(k, 0.65, 1)), 0, () => dwemerGear(c, (1 - k) ** 2 * 30 * (i % 2 ? -1 : 1)));
        for (let j = 0; j < 4; j++) streak(c, b.x, b.y, b.x + Math.cos(at + j + k * 9) * (30 + k * 60), b.y + Math.sin(at + j + k * 9) * (30 + k * 60), 3, '255,200,90', 1 - k);
      }
      puffs(c, b.x, b.y - easeOut(k) * 50, 40, 22, '230,240,240', 0.55 * seg(k, 0.1, 0.3) * (1 - k), shot.rand, 31, 40);
      shine(c, b.x, b.y, 50, p.ra, (1 - k) * 0.6);
      disc(c, b.x, b.y, 6 * (1 - k), radial(c, b.x, b.y, 6, [[0, '#ffffff'], [1, p.a]]));
    },
  },
];
