// Attacks from the hardwood.
import { basketball, dunkArm, foamFinger, hoop, ref, shotClock, sneaker, trophy } from '../art/things.js';
import { disc, lines, lit, oval, poly, shine, sprite, star, streak, TAU, glint, linear } from '../art/kit.js';
import { easeOut } from '../fx.js';
import { cracks, guide, pop, puffs, seg, stream, trail, type Move } from './kit.js';

const word = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, edge: string): void => {
  if (size <= 1) return;
  c.font = `900 ${Math.round(size)}px Impact, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = size * 0.18;
  c.strokeStyle = edge;
  c.strokeText(text, x, y);
  c.fillStyle = fill;
  c.fillText(text, x, y);
};

/** A patch of floor with the key painted on it. */
function court(c: CanvasRenderingContext2D, x: number, y: number, size: number, line: string, alpha: number): void {
  if (size <= 4 || alpha <= 0) return;
  c.save();
  c.translate(x, y + 14);
  c.scale(1, 0.55);
  c.globalAlpha = alpha;
  poly(c, [-size, -size, size, -size, size, size, -size, size], linear(c, -size, 0, size, 0, [[0, '#a8672c'], [0.5, '#d89c56'], [1, '#a8672c']]), line, 4);
  for (let i = -size + 12; i < size; i += 13) lines(c, 'rgba(80,38,8,0.45)', 1.5, [i, -size, i, size]);
  poly(c, [-size * 0.36, -size, size * 0.36, -size, size * 0.36, size * 0.2, -size * 0.36, size * 0.2], 'rgba(0,0,0,0.12)', line, 3);
  c.strokeStyle = line;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, size * 0.2, size * 0.36, 0, Math.PI);
  c.stroke();
  c.beginPath();
  c.arc(0, -size, size * 0.86, 0.12, Math.PI - 0.12);
  c.stroke();
  c.restore();
}

function confetti(c: CanvasRenderingContext2D, x: number, y: number, k: number, rand: readonly number[], n: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const px = x + (rand[i % 120]! - 0.5) * 220 * easeOut(k);
    const py = y - 70 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * rand[(i + 30) % 120]! + k * k * 110;
    sprite(c, px, py, 6, k * 14 + i, () => poly(c, [-40, -18, 40, -18, 40, 18, -40, 18], colors[i % colors.length]!), Math.sin(k * 20 + i) || 0.1);
  }
}

export const HOOPS: readonly Move[] = [
  {
    name: 'Buzzer Beater', blurb: 'Up as the clock dies. Nothing but net.', bow: 0,
    aim(shot, p) {
      guide(shot, p, -110);
      sprite(shot.c, shot.a.x, shot.a.y - Math.abs(Math.sin(shot.s * 6)) * 14, 20, shot.s * 3, () => basketball(shot.c));
      sprite(shot.c, shot.b.x, shot.b.y - 14, 36, 0, () => hoop(shot.c));
    },
    fly(shot, k, p) {
      const { c, a, b } = shot;
      sprite(c, b.x, b.y - 14, 40 + p.tier * 2, 0, () => hoop(c));
      sprite(c, b.x, b.y - 92, 30, 0, () => shotClock(c, k < 0.99 ? (0.9 * (1 - k)).toFixed(1) : '0.0'));
      const lift = Math.sin(k * Math.PI) * Math.min(170, shot.len * 0.55) + k * 34;
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k - lift;
      for (let i = 1; i < 6; i++) {
        const q = Math.max(0, k - i * 0.035);
        disc(c, a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q - (Math.sin(q * Math.PI) * Math.min(170, shot.len * 0.55) + q * 34), 15 - i * 2.2, `rgba(${p.ra},${0.45 - i * 0.07})`);
      }
      if (p.tier >= 4) shine(c, x, y, 42, p.ra, 0.8);
      sprite(c, x, y, 21 + p.tier, -k * 14, () => basketball(c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const drop = easeOut(seg(k, 0, 0.3));
      const swish = Math.sin(seg(k, 0.04, 0.45) * Math.PI);
      const y = b.y - 34 + drop * 62 + Math.sin(seg(k, 0.3, 0.8) * Math.PI) * -18;
      sprite(c, b.x, y, 21 + p.tier, k * 6, () => basketball(c));
      sprite(c, b.x, b.y - 14, (40 + p.tier * 2) * (1 + swish * 0.06), 0, () => hoop(c, swish));
      sprite(c, b.x, b.y - 92, 30 * (1 + 0.15 * Math.sin(k * 30) * (1 - k)), 0, () => shotClock(c, '0.0'));
      shine(c, b.x, b.y - 92, 50, '255,59,42', 0.8 * (1 - seg(k, 0.2, 0.7)));
      word(c, p.tier >= 6 ? 'GAME!' : 'SWISH', b.x, b.y + 62, (22 + p.tier * 2) * pop(seg(k, 0.08, 0.3)), '#ffffff', p.d);
      if (p.tier >= 3) confetti(c, b.x, b.y - 30, seg(k, 0.1, 1), shot.rand, 14 + p.tier * 5, [p.a, p.b, '#ffffff']);
    },
  },
  {
    name: 'Poster Dunk', blurb: 'Right on top of somebody.', bow: -120,
    aim(shot, p) {
      guide(shot, p, -120);
      sprite(shot.c, shot.a.x, shot.a.y, 32, -0.3 + Math.sin(shot.s * 4) * 0.1, () => dunkArm(shot.c, p.b, p.a));
      sprite(shot.c, shot.b.x, shot.b.y - 6, 38, 0, () => hoop(shot.c));
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      sprite(c, b.x, b.y - 6, 46, 0, () => hoop(c));
      const at = shot.at(easeOut(k), -120);
      const rise = Math.sin(seg(k, 0.3, 1) * Math.PI) * 70;
      trail(shot, easeOut(k), -120, p.ra, 34, 0.4);
      const flip = Math.cos(shot.angle) < 0 ? -1 : 1;
      sprite(c, at.x - 16 * flip, at.y - rise - 14, 46 + p.tier * 3 + k * 16, flip * (-0.9 + seg(k, 0.6, 1) * 1.3), () => dunkArm(c, p.b, p.a), flip);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const bend = Math.sin(seg(k, 0, 0.5) * Math.PI * 3) * (1 - seg(k, 0, 0.5)) * 0.22;
      cracks(shot, p.d, p.ra, seg(k, 0.05, 0.35), 1 - seg(k, 0.6, 1), 80 + p.tier * 8);
      // The glass goes.
      for (let i = 0; i < 18 + p.tier * 3; i++) {
        const at = shot.rand[i]! * TAU;
        const r = easeOut(k) * (40 + shot.rand[i + 40]! * 120);
        const x = b.x + Math.cos(at) * r;
        const y = b.y - 30 + Math.sin(at) * r + k * k * 90;
        sprite(c, x, y, 5 + shot.rand[i + 80]! * 9, k * 12 + i, () => poly(c, [-46, 24, 8, -48, 40, 36], `rgba(220,245,255,${0.85 * (1 - k)})`, '#ffffff', 6));
      }
      sprite(c, b.x, b.y - 6, 50, bend, () => hoop(c, Math.sin(seg(k, 0, 0.3) * Math.PI)));
      const hang = 1 - seg(k, 0.45, 0.7);
      if (hang > 0) {
        c.globalAlpha = hang;
        sprite(c, b.x - 18, b.y - 24 + k * 30, 58 + p.tier * 3, 0.42 + bend, () => dunkArm(c, p.b, p.a));
        c.globalAlpha = 1;
      }
      sprite(c, b.x + k * 16, b.y - 6 + easeOut(seg(k, 0, 0.3)) * 46 - Math.sin(seg(k, 0.3, 0.75) * Math.PI) * 28, 20, k * 10, () => basketball(c));
      word(c, p.tier >= 6 ? 'POSTERIZED' : 'BOOM!', b.x, b.y + 74, (p.tier >= 6 ? 20 : 30) * pop(seg(k, 0.1, 0.32)) * (1 - seg(k, 0.8, 1)), p.a, p.d);
    },
  },
  {
    name: 'Heat Check', blurb: 'They are on fire.', bow: 56,
    aim(shot, p) {
      guide(shot, p, 56);
      stream(shot, { x: shot.a.x, y: shot.a.y + 8 }, { x: shot.a.x, y: shot.a.y - 44 }, p, 1, 12, 0.8);
      sprite(shot.c, shot.a.x, shot.a.y, 21, shot.s * 4, () => basketball(shot.c));
    },
    fly(shot, k, p) {
      const at = shot.at(k, 56);
      const back = shot.at(Math.max(0, k - 0.42), 56);
      stream(shot, at, back, p, 1, 24 + p.tier * 2);
      trail(shot, k, 56, p.rb, 30, 0.5);
      shine(shot.c, at.x, at.y, 54, p.ra, 0.85);
      sprite(shot.c, at.x, at.y, 26 + p.tier * 2, k * 24, () => basketball(shot.c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      puffs(c, b.x, b.y - k * 70, 46, 30, '30,18,12', 0.6 * seg(k, 0.15, 0.4) * (1 - k), shot.rand, 17, 50);
      for (let i = 0; i < 12 + p.tier; i++) {
        const at = (i / (12 + p.tier)) * TAU;
        const r = easeOut(k) * 84;
        const from = { x: b.x + Math.cos(at) * r * 0.5, y: b.y + Math.sin(at) * r * 0.5 };
        stream(shot, from, { x: b.x + Math.cos(at) * (r + 26), y: b.y + Math.sin(at) * (r + 26) - 30 * k }, p, 1, 11 * (1 - k), (1 - k) * 0.8);
      }
      const bounceY = b.y - Math.abs(Math.sin(k * Math.PI * 2.2)) * 80 * (1 - k);
      sprite(c, b.x + k * 50, bounceY, 24, k * 18, () => basketball(c));
      word(c, 'HEAT CHECK', b.x, b.y - 62, 22 * pop(seg(k, 0.12, 0.34)) * (1 - seg(k, 0.75, 1)), '#fff0c0', p.d);
    },
  },
  {
    name: 'Full Court Barrage', blurb: 'The whole rack, one after another.', bow: 60,
    aim(shot, p) {
      guide(shot, p, 60);
      for (let i = 0; i < 3; i++) sprite(shot.c, shot.a.x + (i - 1) * 24, shot.a.y - Math.abs(Math.sin(shot.s * 7 + i * 1.1)) * 16, 13, shot.s * 4 + i, () => basketball(shot.c));
    },
    fly(shot, k, p) {
      const n = 4 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const q = seg(k * 1.6 - i * (0.6 / n), 0, 1);
        if (q <= 0 || q >= 1) continue;
        const bow = ((i % 3) - 1) * (80 + i * 6);
        const at = shot.at(q, bow);
        trail(shot, q, bow, i % 2 ? p.ra : p.rb, 14, 0.25);
        sprite(shot.c, at.x, at.y, 17, q * 14 + i, () => basketball(shot.c));
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      court(c, b.x, b.y, 64 * pop(seg(k, 0, 0.2)), '#ffffff', 1 - seg(k, 0.7, 1));
      const n = 4 + Math.floor(p.tier / 2);
      for (let i = 0; i < n; i++) {
        const local = seg(k * 1.5 - i * 0.07, 0, 1);
        const x = b.x + (i - (n - 1) / 2) * 24 * easeOut(local);
        const y = b.y - Math.abs(Math.sin(local * Math.PI * 2.5)) * 70 * (1 - local);
        if (k < 0.85) sprite(c, x, y, 17 * (1 - seg(k, 0.65, 0.85)), local * 12, () => basketball(c));
      }
    },
  },
  {
    name: 'Ankle Breaker', blurb: 'Left, right, and they are on the floor.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.a.x - 16, shot.a.y + 12, 20, -0.15, () => sneaker(shot.c, p.a, p.b));
      sprite(shot.c, shot.a.x + 18 + Math.sin(shot.s * 8) * 12, shot.a.y - 6, 13, shot.s * 6, () => basketball(shot.c));
    },
    fly(shot, k, p) {
      const { c } = shot;
      const zig = (q: number): { x: number; y: number } => {
        const at = shot.at(q);
        const d = Math.asin(Math.sin(q * Math.PI * 4)) * 34;
        return { x: at.x - Math.sin(shot.angle) * d, y: at.y + Math.cos(shot.angle) * d };
      };
      lit(c, () => {
        for (let i = 12; i >= 1; i--) {
          const q = Math.max(0, k - i * 0.03);
          const r = Math.max(0, k - (i - 1) * 0.03);
          streak(c, zig(q).x, zig(q).y, zig(r).x, zig(r).y, 22 * (1 - i / 13), p.ra, 1 - i / 13);
        }
      });
      for (let i = 1; i <= 4; i++) {
        const q = i / 5;
        if (k > q) {
          const at = zig(q);
          sprite(c, at.x, at.y + 20, 22, shot.angle + (i % 2 ? 0.5 : -0.5), () => sneaker(c, p.a, p.b));
        }
      }
      const at = zig(k);
      sprite(c, at.x, at.y, 22 + p.tier, k * 20, () => basketball(c));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      court(c, b.x, b.y, 60 * pop(seg(k, 0, 0.2)), p.a, (1 - seg(k, 0.7, 1)) * 0.9);
      // Legs gone: skid marks and seeing stars.
      for (let i = 0; i < 4; i++) lines(c, `rgba(20,14,10,${0.8 * (1 - k)})`, 5, [b.x - 50 + i * 26, b.y + 30, b.x - 30 + i * 26 + 20 * easeOut(k), b.y + 4 - (i % 2) * 20]);
      for (let i = 0; i < 5 + Math.floor(p.tier / 2); i++) {
        const at = (i / 5) * TAU + k * 9;
        star(c, b.x + Math.cos(at) * 34, b.y - 40 + Math.sin(at) * 10, 8 * (1 - seg(k, 0.75, 1)), '#ffd23f', '#5a3a00');
      }
      sprite(c, b.x - 40 * easeOut(k), b.y + 8 - Math.sin(k * Math.PI) * 40, 24, -k * 8, () => sneaker(c, p.a, p.b));
      sprite(c, b.x + 40 * easeOut(k), b.y + 8 - Math.sin(k * Math.PI) * 30, 24, k * 8, () => sneaker(c, p.a, p.b), -1);
      word(c, 'ANKLES!', b.x, b.y - 70, 24 * pop(seg(k, 0.12, 0.34)) * (1 - seg(k, 0.75, 1)), '#ffffff', p.d);
    },
  },
  {
    name: 'Sneaker Stomp', blurb: 'Fresh pair, straight down.', bow: -50,
    aim(shot, p) {
      guide(shot, p, -50);
      sprite(shot.c, shot.b.x, shot.b.y - 80 - Math.abs(Math.sin(shot.s * 4)) * 14, 28, 0.1, () => sneaker(shot.c, p.a, p.b));
    },
    fly(shot, k, p) {
      const { c, b } = shot;
      oval(c, b.x, b.y + 22, 22 + k * 46, 8 + k * 12, `rgba(0,0,0,${0.2 + k * 0.35})`);
      const fall = seg(k, 0.35, 1) ** 2;
      const size = 50 + p.tier * 5 + k * 22;
      const y = b.y - 150 + fall * 138;
      for (let i = 1; i <= 4; i++) streak(c, b.x - 40 + i * 16, y - 130 * fall, b.x - 40 + i * 16, y - 20, 6, p.ra, fall * 0.8);
      sprite(c, b.x, y, size, -0.25 + fall * 0.25, () => sneaker(c, p.a, p.b));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      cracks(shot, p.d, p.ra, seg(k, 0, 0.3), 1 - seg(k, 0.65, 1), 100 + p.tier * 7);
      puffs(c, b.x, b.y + 18, 40 + easeOut(k) * 80, 24, '214,180,130', 0.75 * (1 - k), shot.rand, 23);
      const squash = 1 + Math.sin(seg(k, 0, 0.2) * Math.PI) * 0.18;
      const lift = easeOut(seg(k, 0.4, 0.85)) * 90;
      c.save();
      c.translate(b.x, b.y - 12 - lift);
      c.scale(squash, 2 - squash);
      sprite(c, 0, 0, 72 + p.tier * 5, -lift * 0.004, () => sneaker(c, p.a, p.b));
      c.restore();
      word(c, 'STOMP', b.x, b.y + 66, 26 * pop(seg(k, 0.06, 0.28)) * (1 - seg(k, 0.7, 1)), p.a, p.d);
    },
  },
  {
    name: 'Technical Foul', blurb: 'The official has seen enough.', bow: 30,
    aim(shot, p) {
      guide(shot, p, 30);
      sprite(shot.c, shot.a.x, shot.a.y, 30, Math.sin(shot.s * 9) * 0.1, () => ref(shot.c));
    },
    fly(shot, k, p) {
      const { c } = shot;
      sprite(c, shot.a.x, shot.a.y, 36, Math.sin(k * 60) * 0.2, () => ref(c));
      for (let i = 0; i < 6 + Math.floor(p.tier / 2); i++) {
        const q = k * 1.3 - i * 0.08;
        if (q <= 0 || q > 1) continue;
        const at = shot.at(q, 30);
        c.strokeStyle = `rgba(${i % 2 ? p.ra : '255,255,255'},${1 - i * 0.1})`;
        c.lineWidth = 5;
        c.beginPath();
        c.arc(at.x, at.y, 10 + q * 30, shot.angle - 1.1, shot.angle + 1.1);
        c.stroke();
      }
      const at = shot.at(k, 30);
      sprite(c, at.x, at.y, 24, Math.sin(k * 18) * 0.4, () => poly(c, [-30, -44, 30, -44, 30, 44, -30, 44], '#ffd23f', '#6a4a00', 6));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const slam = pop(seg(k, 0, 0.2));
      sprite(c, b.x, b.y - 8, 52 * slam * (1 - seg(k, 0.75, 1)), -0.12 + Math.sin(k * 40) * 0.08 * (1 - k), () => {
        poly(c, [-30, -44, 30, -44, 30, 44, -30, 44], linear(c, -30, -44, 30, 44, [[0, '#fff2a0'], [0.5, '#ffd23f'], [1, '#d89400']]), '#5a3a00', 4);
        poly(c, [-22, -36, -8, -36, -22, -10], 'rgba(255,255,255,0.55)');
      });
      word(c, 'T', b.x, b.y - 8, 46 * slam * (1 - seg(k, 0.75, 1)), '#1a1000', 'rgba(0,0,0,0)');
      sprite(c, b.x - 60 + k * 10, b.y - 54, 22, -0.4 + Math.sin(k * 70) * 0.2, () => ref(c));
      for (let i = 0; i < 8; i++) {
        const at = -2.6 + i * 0.32;
        streak(c, b.x - 50, b.y - 50, b.x - 50 + Math.cos(at) * (30 + easeOut(k) * 60), b.y - 50 + Math.sin(at) * (30 + easeOut(k) * 60), 5, p.ra, 1 - k);
      }
      word(c, 'TWEEEET!', b.x, b.y + 66, 22 * pop(seg(k, 0.08, 0.3)) * (1 - seg(k, 0.75, 1)), '#ffffff', p.d);
    },
  },
  {
    name: 'Foam Finger Jab', blurb: 'The loudest fan in the building.', bow: 0,
    aim(shot, p) {
      guide(shot, p, 0);
      sprite(shot.c, shot.a.x, shot.a.y, 34, shot.angle + Math.sin(shot.s * 7) * 0.2, () => foamFinger(shot.c, p.a));
    },
    fly(shot, k, p) {
      const wind = k < 0.35 ? -Math.sin((k / 0.35) * Math.PI) * 0.12 : easeOut(seg(k, 0.35, 1));
      const at = shot.at(wind);
      trail(shot, Math.max(0, wind), 0, p.ra, 44, 0.35);
      sprite(shot.c, at.x, at.y, 46 + p.tier * 4 + seg(k, 0.35, 1) * 20, shot.angle, () => foamFinger(shot.c, p.a), Math.cos(shot.angle) < 0 ? -1 : 1);
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const jab = 1 - Math.abs(Math.sin(k * Math.PI * 4)) * (1 - k) * 0.35;
      const at = shot.at(Math.min(1, jab));
      sprite(c, at.x, at.y, (66 + p.tier * 4) * (1 - seg(k, 0.7, 1)), shot.angle + Math.sin(k * 30) * 0.15 * (1 - k), () => foamFinger(c, p.a), Math.cos(shot.angle) < 0 ? -1 : 1);
      confetti(c, b.x, b.y, k, shot.rand, 18 + p.tier * 5, [p.a, p.b, '#ffffff']);
      word(c, 'LET’S GO!', b.x, b.y - 64, 22 * pop(seg(k, 0.1, 0.32)) * (1 - seg(k, 0.75, 1)), '#ffffff', p.d);
    },
  },
  {
    name: 'Championship Smash', blurb: 'The hardware, swung with feeling.', bow: -100,
    aim(shot, p) {
      guide(shot, p, -100);
      shine(shot.c, shot.a.x, shot.a.y, 40, '255,210,63', 0.5);
      sprite(shot.c, shot.a.x, shot.a.y + Math.sin(shot.s * 3) * 4, 28, Math.sin(shot.s * 2) * 0.1, () => trophy(shot.c));
      glint(shot.c, shot.a.x - 10, shot.a.y - 14, 12 * Math.max(0, Math.sin(shot.s * 4)));
    },
    fly(shot, k, p) {
      const at = shot.at(k, -100);
      trail(shot, k, -100, '255,210,63', 30, 0.4);
      shine(shot.c, at.x, at.y, 46, '255,230,140', 0.8);
      sprite(shot.c, at.x, at.y, 34 + p.tier * 3 + k * 10, k * 9, () => trophy(shot.c));
      for (let i = 0; i < 4 + p.tier; i++) {
        const g = shot.at(Math.max(0, k - i * 0.04), -100);
        glint(shot.c, g.x + (shot.rand[i]! - 0.5) * 30, g.y + (shot.rand[i + 9]! - 0.5) * 30, 9, '255,240,170');
      }
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      for (let i = 0; i < 16; i++) {
        const at = (i / 16) * TAU + k;
        streak(c, b.x, b.y, b.x + Math.cos(at) * (50 + easeOut(k) * 70), b.y + Math.sin(at) * (50 + easeOut(k) * 70), 16, '255,210,63', (1 - k) * 0.6);
      }
      confetti(c, b.x, b.y - 20, k, shot.rand, 30 + p.tier * 6, ['#ffd23f', p.a, p.b, '#ffffff']);
      sprite(c, b.x, b.y - 10 - easeOut(seg(k, 0.15, 0.5)) * 34, (48 + p.tier * 3) * pop(seg(k, 0, 0.25)) * (1 - seg(k, 0.8, 1)), Math.sin(k * 20) * 0.12 * (1 - k), () => trophy(c));
      glint(c, b.x - 18, b.y - 62, 30 * Math.sin(seg(k, 0.3, 0.7) * Math.PI));
      word(c, 'CHAMPIONS', b.x, b.y + 62, 20 * pop(seg(k, 0.15, 0.4)) * (1 - seg(k, 0.8, 1)), '#fff2b0', p.d);
    },
  },
  {
    name: 'Shot Clock Bomb', blurb: 'Time is up.', bow: 90,
    aim(shot, p) {
      guide(shot, p, 90);
      sprite(shot.c, shot.a.x, shot.a.y, 30, Math.sin(shot.s * 5) * 0.08, () => shotClock(shot.c, String(24 - (Math.floor(shot.s * 3) % 24))));
    },
    fly(shot, k, p) {
      const at = shot.at(k, 90);
      trail(shot, k, 90, '255,59,42', 22, 0.35);
      shine(shot.c, at.x, at.y, 40, '255,59,42', 0.4 + 0.4 * Math.abs(Math.sin(k * 30)));
      sprite(shot.c, at.x, at.y, 34 + p.tier * 2, k * 7, () => shotClock(shot.c, String(Math.max(1, Math.ceil(5 * (1 - k))))));
    },
    hit(shot, k, p) {
      const { c, b } = shot;
      const boom = seg(k, 0.16, 1);
      if (k < 0.2) sprite(c, b.x + Math.sin(k * 300) * 4, b.y, 44 + k * 80, 0, () => shotClock(c, '0'));
      else {
        stream(shot, b, { x: b.x, y: b.y - 90 * (1 - boom * 0.4) }, p, 1, 26 * (1 - boom), 1 - boom);
        puffs(c, b.x, b.y - boom * 60, 40 + boom * 60, 30, '40,30,34', 0.7 * (1 - boom), shot.rand, 41, 40);
        for (let i = 0; i < 10; i++) {
          const at = (i / 10) * TAU;
          word(c, String(i), b.x + Math.cos(at) * easeOut(boom) * 100, b.y + Math.sin(at) * easeOut(boom) * 80 + boom * boom * 50, 22 * (1 - boom), '#ff3b2a', '#1a0404');
        }
        word(c, '0.0', b.x, b.y, 44 * pop(seg(boom, 0, 0.3)) * (1 - seg(k, 0.75, 1)), '#ff5a46', '#1a0404');
      }
    },
  },
];
