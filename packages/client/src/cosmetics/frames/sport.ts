// Borders for ballers and show-offs.
import { border, around, rail, sweep, poly, dot, sparkle, text, edge, frac, TAU } from './kit.js';

export const hardwood = border('hardwood', 'Home Court', 'common', 'Maple planks, a painted key line and a ball that laps the floor.', (p) => {
  const { c, r, u, s } = p;
  rail(p, 2, 8, '#b9742f');
  around(p, 34, 2, (i) => poly(c, u, [-3, -3.6, 3, -3.6, 3, 3.6, -3, 3.6], i % 2 ? '#d29350' : '#a86522'));
  rail(p, -2.4, 1.2, '#fff');
  rail(p, 6.4, 1.2, '#c23');
  const b = edge(r, s * 0.14, -2 * u);
  dot(c, b.x, b.y, 7 * u, '#f07c22');
  c.strokeStyle = '#3a1c05';
  c.lineWidth = 0.9 * u;
  c.beginPath();
  c.arc(b.x, b.y, 7 * u, 0, TAU);
  c.moveTo(b.x - 7 * u, b.y);
  c.lineTo(b.x + 7 * u, b.y);
  c.moveTo(b.x, b.y - 7 * u);
  c.lineTo(b.x, b.y + 7 * u);
  c.stroke();
});

export const netting = border('netting', 'Nothing But Net', 'rare', 'An orange rim on top and a swishing net down the sides.', (p) => {
  const { c, r, u, s } = p;
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 0.9 * u;
  c.beginPath();
  for (const side of [0, 1]) {
    const x0 = side ? r.x + r.width : r.x;
    const dir = side ? 1 : -1;
    for (let i = 0; i < 12; i++) {
      const y = r.y + (r.height * i) / 12;
      const sway = Math.sin(s * 3 - i * 0.6) * 2 * u;
      c.moveTo(x0, y);
      c.lineTo(x0 + dir * (9 * u) + sway, y + r.height / 24);
      c.lineTo(x0, y + r.height / 12);
    }
  }
  c.stroke();
  rail(p, 1, 2.5, '#fff');
  poly(c, 1, [r.x - 7 * u, r.y - 3 * u, r.x + r.width + 7 * u, r.y - 3 * u, r.x + r.width + 7 * u, r.y + 2 * u, r.x - 7 * u, r.y + 2 * u], '#ff6a1a', '#7a2500', u);
});

export const trophy = border('trophy', 'Champion Gold', 'legendary', 'Laurels climb both sides to a crown of banner stars.', (p) => {
  const { c, r, u, s } = p;
  const gold = sweep(p, ['#fff2b8', '#d9a32b', '#fff2b8', '#8a5c10']);
  rail(p, 2, 4, gold);
  for (const side of [-1, 1]) {
    const x = side < 0 ? r.x - 4 * u : r.x + r.width + 4 * u;
    for (let i = 0; i < 11; i++) {
      const y = r.y + r.height - i * r.height * 0.085;
      c.save();
      c.translate(x + side * Math.sin(i * 0.3) * 6 * u, y);
      c.rotate(side * (0.9 + Math.sin(s * 2 + i) * 0.08));
      poly(c, u, [0, 0, 4, -6, 0, -13, -4, -6], gold, '#6b450a', 0.5);
      c.restore();
    }
  }
  for (let i = -2; i <= 2; i++) sparkle(c, r.x + r.width / 2 + i * 13 * u, r.y - (10 - Math.abs(i) * 3) * u, (6 + Math.sin(s * 4 + i)) * u, '#ffe680');
});

export const jersey = border('jersey', 'Retired Jersey', 'rare', 'Mesh stripes, stitched numbers and arena lights.', (p) => {
  const { c, u, s } = p;
  rail(p, 2, 8, '#1746a2');
  rail(p, 4.6, 1.6, '#f26a1b');
  rail(p, -0.6, 1.6, '#f26a1b');
  rail(p, 2, 1, 'rgba(255,255,255,0.8)', [3, 3]);
  around(p, 8, 10, (i) => dot(c, 0, 0, 2 * u, Math.sin(s * 5 + i * 2) > 0.4 ? '#fff' : '#ffffff33'));
});

export const scoreboard = border('scoreboard', 'Jumbotron', 'epic', 'A running LED ticker that will not stop hyping you.', (p) => {
  const { c, r, u, s } = p;
  rail(p, 3, 10, '#0a0c12');
  around(p, 60, 3, (i) => dot(c, 0, 0, 1.3 * u, (i + Math.floor(s * 12)) % 5 < 2 ? '#ffb31a' : '#3a2a08'));
  const words = ['BUCKETS', 'CLUTCH', 'SPLASH', 'MVP'];
  text(c, words[Math.floor(s / 1.4) % words.length]!, r.x + r.width / 2, r.y - 8 * u, 11 * u, '#ff4d4d');
});

export const bling = border('bling', 'Iced Out', 'legendary', 'A fat gold chain and diamonds that will blind the other side.', (p) => {
  const { c, u, s } = p;
  around(p, 42, 3, (i) => {
    c.strokeStyle = i % 2 ? '#ffd24a' : '#b9820f';
    c.lineWidth = 2.6 * u;
    c.beginPath();
    c.ellipse(0, 0, (i % 2 ? 5.4 : 2.2) * u, (i % 2 ? 3 : 4) * u, 0, 0, TAU);
    c.stroke();
  }, s * 0.02);
  around(p, 9, 3, (i) => {
    poly(c, u, [-4, -1, -2, -4, 2, -4, 4, -1, 0, 5], '#dff6ff', '#5fb6d9', 0.6);
    const f = Math.max(0, Math.sin(s * 3 + i * 1.9)) ** 8;
    sparkle(c, 2 * u, -2 * u, 11 * u * f, '#fff');
  });
});

export const sneaker = border('sneaker', 'Fresh Laces', 'common', 'Criss-crossed laces on a clean white sole.', (p) => {
  const { c, r, u, s } = p;
  rail(p, 2, 7, '#f4f4f6');
  rail(p, 6, 1.4, '#d7263d');
  c.strokeStyle = '#111';
  c.lineWidth = 1.6 * u;
  c.beginPath();
  for (let i = 0; i < 13; i++) {
    const y = r.y + (i * r.height) / 13;
    const h = r.height / 13;
    for (const x of [r.x - 5 * u, r.x + r.width - 1 * u]) {
      c.moveTo(x, y);
      c.lineTo(x + 6 * u, y + h);
      c.moveTo(x + 6 * u, y);
      c.lineTo(x, y + h);
    }
  }
  c.stroke();
  const k = frac(s * 0.3);
  sparkle(c, r.x + r.width * k, r.y - 2 * u, 7 * u * Math.sin(k * Math.PI), '#fff');
});

export const confetti = border('confetti', 'Parade Day', 'epic', 'Ticker tape never stops falling around you.', (p) => {
  const { c, r, u, s, rand } = p;
  rail(p, 1.5, 2.5, sweep(p, ['#ff4d6d', '#ffd23f', '#3bceac', '#4361ee']));
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? r.x - 14 * u : r.x + r.width + 1 * u;
    const y = r.y - 14 * u + frac(rand[i]! + s * (0.15 + rand[i + 46]! * 0.2)) * (r.height + 24 * u);
    c.save();
    c.translate(side + rand[i + 92]! * 13 * u + Math.sin(s * 3 + i) * 2 * u, y);
    c.rotate(s * 4 + i);
    poly(c, u, [-2.4, -1.2, 2.4, -1.2, 2.4, 1.2, -2.4, 1.2], `hsl(${(i * 47) % 360} 90% 60%)`);
    c.restore();
  }
});

export const SPORT = [hardwood, netting, trophy, jersey, scoreboard, bling, sneaker, confetti];
