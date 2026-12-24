// Entrances: the arena, the party and the big moment.
import { splash, part, out, pop, TAU, type Splash } from './kit.js';
import { dot, poly, sparkle, text } from '../frames/kit.js';

const ring = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, width: number, color: string, flat = 0.45): void => {
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.5, width);
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, rx * flat), 0, 0, TAU);
  c.stroke();
};
const floor = ({ r, p }: Splash): number => r.y + r.height - 6 * p;
const banner = (c: CanvasRenderingContext2D, word: string, x: number, y: number, size: number, color: string): void => {
  c.strokeStyle = '#0b0b12';
  c.lineWidth = size * 0.22;
  c.font = `900 ${Math.max(4, size).toFixed(1)}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeText(word, x, y);
  c.fillStyle = color;
  c.fillText(word, x, y);
};

export const posterize = splash('slam-dunk', 'Poster Dunk', 'legendary', 'A ball slams through a rim above your card and the floor cracks.', 2400, (fx) => {
  const { u, o, r, cx, p, s, k, rand } = fx;
  const y = r.y - 14 * p;
  const fall = part(s, 0.1, 0.5);
  ring(o, cx, y, 34 * p, 4 * p, '#ff6a1a', 0.3);
  o.strokeStyle = '#ffffffcc';
  o.lineWidth = p;
  o.beginPath();
  for (let i = -3; i <= 3; i++) {
    const sway = Math.sin(s * 18 - i) * 5 * p * part(s, 0.4, 0.7) * (1 - part(s, 0.7, 1.4));
    o.moveTo(cx + i * 10 * p, y + 4 * p);
    o.lineTo(cx + i * 6 * p + sway, y + 34 * p);
  }
  o.stroke();
  const by = y - 90 * p * (1 - fall * fall) + part(s, 0.5, 1) * 70 * p;
  dot(o, cx, by, 17 * p, '#f07c22');
  ring(o, cx, by, 17 * p, p, '#3a1c05', 1);
  const hit = part(s, 0.45, 1.5);
  if (hit > 0) {
    ring(u, cx, floor(fx), 150 * p * out(hit), 6 * p * (1 - hit), '#ffcf7a');
    u.strokeStyle = '#2a1607';
    u.lineWidth = 2 * p;
    u.beginPath();
    for (let i = 0; i < 9; i++) {
      let x = cx;
      let yy = floor(fx);
      u.moveTo(x, yy);
      for (let j = 1; j <= 3; j++) {
        x += Math.cos((i / 9) * TAU + rand[i * j]! - 0.5) * 30 * p * out(part(s, 0.45, 0.7));
        yy += Math.sin((i / 9) * TAU + rand[i + j]! - 0.5) * 16 * p * out(part(s, 0.45, 0.7));
        u.lineTo(x, yy);
      }
    }
    u.stroke();
    banner(o, 'BOOM!', cx, r.y + r.height + 24 * p, 30 * p * pop(part(s, 0.5, 0.9)) * (1 - part(k, 0.85, 1)) + 1, '#ffd23f');
  }
});

export const buzzer = splash('buzzer-beater', 'Buzzer Beater', 'epic', 'The clock hits zero, the shot drops, the horn goes off.', 2600, ({ u, o, r, cx, cy, p, s, rand }) => {
  const left = Math.max(0, 0.9 - s);
  banner(o, left.toFixed(1), cx, r.y - 22 * p, 28 * p, left > 0 ? '#ff4040' : '#ffd23f');
  const q = part(s, 0, 0.9);
  const bx = cx - 150 * p * (1 - q);
  const by = r.y - 20 * p - Math.sin(q * Math.PI) * 110 * p + q * 40 * p;
  if (s < 1) dot(o, bx, by, 11 * p, '#f07c22');
  const boom = part(s, 0.9, 2.2);
  if (boom > 0) {
    for (let i = 0; i < 70; i++) {
      const a = rand[i]! * TAU;
      const d = out(boom) * (40 + rand[i + 70]! * 120) * p;
      o.save();
      o.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8 + boom * boom * 60 * p);
      o.rotate(a + s * 6);
      poly(o, p, [-4, -2, 4, -2, 4, 2, -4, 2], `hsl(${rand[i + 30]! * 360} 90% 60%)`);
      o.restore();
    }
    for (let i = 0; i < 3; i++) ring(u, cx, cy, out(part(boom, i * 0.15, 1)) * 170 * p, 4 * p, '#ffd23f', 0.9);
  }
});

export const spotlight = splash('spotlight', 'Starting Five', 'rare', 'House lights drop and two spotlights find you.', 2800, ({ u, r, cx, p, s }) => {
  u.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    const aim = cx + side * Math.max(0, 1 - s * 1.2) * 130 * p;
    const g = u.createLinearGradient(0, r.y - 110 * p, 0, r.y + r.height);
    g.addColorStop(0, 'rgba(255,250,220,0.55)');
    g.addColorStop(1, 'rgba(255,250,220,0.06)');
    u.fillStyle = g;
    u.beginPath();
    u.moveTo(cx + side * 90 * p, r.y - 110 * p);
    u.lineTo(aim - 70 * p, r.y + r.height);
    u.lineTo(aim + 70 * p, r.y + r.height);
    u.fill();
    ring(u, aim, r.y + r.height, 70 * p, 3 * p, '#fff6c8', 0.28);
  }
});

export const fireworks = splash('fireworks', 'Championship Night', 'epic', 'Five shells burst over the card.', 3000, ({ o, cx, r, p, s, rand }) => {
  o.globalCompositeOperation = 'lighter';
  for (let n = 0; n < 5; n++) {
    const local = s - n * 0.3;
    if (local <= 0) continue;
    const x = cx + (rand[n]! - 0.5) * 180 * p;
    const y = r.y - 10 * p - rand[n + 5]! * 70 * p;
    const hue = rand[n + 10]! * 360;
    if (local < 0.35) {
      const q = out(local / 0.35);
      sparkle(o, x, r.y + r.height + (y - r.y - r.height) * q, 7 * p, '#fff');
      continue;
    }
    const q = out(part(local, 0.35, 1.5));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      const d = q * (34 + (i % 2) * 16) * p;
      o.strokeStyle = `hsla(${hue} 95% 65% / ${1 - q})`;
      o.lineWidth = 2 * p;
      o.beginPath();
      o.moveTo(x + Math.cos(a) * d * 0.7, y + Math.sin(a) * d * 0.7 + q * q * 20 * p);
      o.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d + q * q * 24 * p);
      o.stroke();
    }
  }
});

export const meteor = splash('meteor', 'Meteor Drop', 'legendary', 'A burning rock beats your card to the table.', 2500, (fx) => {
  const { u, o, cx, p, s, rand } = fx;
  const q = part(s, 0, 0.35);
  if (q < 1) {
    const x = cx + 180 * p * (1 - q);
    const y = floor(fx) - 260 * p * (1 - q);
    for (let i = 8; i >= 0; i--) dot(o, x + i * 11 * p, y - i * 15 * p, (20 - i * 2) * p, `hsla(${18 + i * 4} 100% ${62 - i * 3}% / ${1 - i / 10})`);
    return;
  }
  const b = part(s, 0.35, 2);
  const g = u.createRadialGradient(cx, floor(fx), 0, cx, floor(fx), 110 * p);
  g.addColorStop(0, `rgba(255,150,40,${1 - b})`);
  g.addColorStop(0.5, `rgba(90,30,10,${0.8 * (1 - b)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  u.fillStyle = g;
  u.fillRect(cx - 110 * p, floor(fx) - 110 * p, 220 * p, 220 * p);
  for (let i = 0; i < 24; i++) {
    const a = Math.PI + rand[i]! * Math.PI;
    const d = out(b) * (50 + rand[i + 24]! * 100) * p;
    dot(o, cx + Math.cos(a) * d, floor(fx) + Math.sin(a) * d + b * b * 90 * p, (2 + rand[i + 48]! * 5) * p, i % 3 ? '#5b4034' : '#ff8a2a');
  }
  ring(u, cx, floor(fx), out(b) * 170 * p, 7 * p * (1 - b), '#ffb15c');
});

export const tornado = splash('twister', 'Twister', 'rare', 'A funnel spins the card into place.', 2400, (fx) => {
  const { u, o, cx, p, s, k } = fx;
  for (let i = 0; i < 14; i++) {
    const y = floor(fx) - i * 12 * p;
    const rx = (18 + i * 5) * p * out(part(k, 0, 0.3)) * (1 - part(k, 0.75, 1) * 0.6);
    const x = cx + Math.sin(s * 9 + i * 0.6) * i * p;
    for (const [c, from] of [[u, Math.PI], [o, 0]] as const) {
      c.strokeStyle = `rgba(210,222,235,${0.75 - i * 0.03})`;
      c.lineWidth = 3 * p;
      c.beginPath();
      c.ellipse(x, y, Math.max(0, rx), Math.max(0, rx * 0.25), 0, from + ((s * 11 + i) % 1), from + 2.4 + ((s * 11 + i) % 1));
      c.stroke();
    }
  }
});

export const inkSplat = splash('ink-splat', 'Splat!', 'common', 'A fat paint blot, comic style.', 2300, ({ u, o, cx, cy, p, s, rand }) => {
  const g = pop(part(s, 0, 0.35));
  const hue = Math.floor(rand[0]! * 360);
  u.fillStyle = `hsl(${hue} 85% 55%)`;
  u.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const d = (68 + (i % 2 ? rand[i]! * 46 : 0)) * p * g;
    if (i === 0) u.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    else u.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
  }
  u.fill();
  for (let i = 0; i < 18; i++) {
    const a = rand[i + 50]! * TAU;
    const d = (90 + rand[i + 70]! * 60) * p * g;
    dot(u, cx + Math.cos(a) * d, cy + Math.sin(a) * d, (3 + rand[i + 90]! * 9) * p * g, `hsl(${hue} 85% 55%)`);
  }
  banner(o, 'SPLAT', cx, cy - 92 * p, 26 * p * g + 1, '#fff');
});

export const comic = splash('kapow', 'KAPOW', 'common', 'A comic-book starburst and halftone dots.', 2000, ({ u, o, cx, cy, p, s }) => {
  const g = pop(part(s, 0, 0.3));
  for (const [size, color] of [[118, '#111'], [110, '#ffdd00'], [82, '#ff3b30']] as const) {
    u.fillStyle = color;
    u.beginPath();
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU + s * 0.3;
      const d = (i % 2 ? size * 0.68 : size) * p * g;
      if (i === 0) u.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
      else u.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    }
    u.fill();
  }
  banner(o, 'KAPOW!', cx, cy + 82 * p, 28 * p * g + 1, '#fff');
});

export const coins = splash('coin-shower', 'Money Shower', 'epic', 'Gold coins rain down and bounce.', 2800, (fx) => {
  const { u, o, cx, p, s, rand } = fx;
  for (let i = 0; i < 40; i++) {
    const local = s - rand[i]! * 1.1;
    if (local <= 0) continue;
    const x = cx + (rand[i + 40]! - 0.5) * 230 * p;
    const drop = 220 * p;
    let y = floor(fx) - drop + local * local * 600 * p;
    if (y > floor(fx)) y = floor(fx) - Math.abs(Math.sin((local - 0.6) * 9)) * 34 * p * Math.max(0, 1.4 - local);
    const c = rand[i + 80]! > 0.5 ? o : u;
    const wide = Math.abs(Math.cos(local * 9 + i)) * 8 * p + p;
    c.fillStyle = '#ffd23f';
    c.strokeStyle = '#8a5c00';
    c.lineWidth = p;
    c.beginPath();
    c.ellipse(x, y, wide, 8 * p, 0, 0, TAU);
    c.fill();
    c.stroke();
  }
});

export const hearts = splash('love-bomb', 'Love Bomb', 'common', 'A swarm of hearts floats up.', 2600, ({ o, u, cx, cy, p, s, rand }) => {
  for (let i = 0; i < 26; i++) {
    const local = part(s, rand[i]! * 0.8, rand[i]! * 0.8 + 1.6);
    if (local <= 0 || local >= 1) continue;
    const x = cx + (rand[i + 26]! - 0.5) * 170 * p + Math.sin(s * 4 + i) * 8 * p;
    const y = cy + 60 * p - local * 170 * p;
    text(i % 2 ? o : u, '♥', x, y, (14 + rand[i + 52]! * 22) * p * pop(part(local, 0, 0.3)), i % 3 ? '#ff4d7d' : '#ff9ab5');
  }
});

export const matrixIn = splash('digitize', 'Digitize', 'epic', 'The card is rebuilt out of green data.', 2200, ({ u, o, r, p, s, k, rand }) => {
  for (let i = 0; i < 90; i++) {
    const q = out(part(s, rand[i]! * 0.5, rand[i]! * 0.5 + 0.7));
    const tx = r.x + rand[i + 90]! * r.width;
    const ty = r.y + rand[i + 100]! * r.height;
    const x = tx + (rand[i + 30]! - 0.5) * 260 * p * (1 - q);
    const y = ty - (90 + rand[i + 60]! * 160) * p * (1 - q);
    const c = q < 1 ? o : u;
    c.fillStyle = q < 1 ? '#39ff6e' : '#0f7a34';
    c.fillRect(x - 3 * p, y - 3 * p, 6 * p * (1 - k), 6 * p * (1 - k));
  }
  o.strokeStyle = '#baffd0';
  o.lineWidth = 2 * p;
  const scan = r.y + part(s, 0.7, 1.4) * r.height;
  if (s > 0.7 && s < 1.4) {
    o.beginPath();
    o.moveTo(r.x - 20 * p, scan);
    o.lineTo(r.x + r.width + 20 * p, scan);
    o.stroke();
  }
});

export const sunburst = splash('glory', 'Morning Glory', 'rare', 'Golden rays fan out from behind the card.', 2600, ({ u, cx, cy, p, s, k }) => {
  u.translate(cx, cy);
  u.rotate(s * 0.5);
  const len = 190 * p * out(part(k, 0, 0.35));
  for (let i = 0; i < 18; i++) {
    u.rotate(TAU / 18);
    const g = u.createLinearGradient(0, 0, len + 1, 0);
    g.addColorStop(0, 'rgba(255,225,120,0.85)');
    g.addColorStop(1, 'rgba(255,190,60,0)');
    u.fillStyle = g;
    u.beginPath();
    u.moveTo(0, 0);
    u.lineTo(len, -13 * p);
    u.lineTo(len, 13 * p);
    u.fill();
  }
});

export const bubbles = splash('bubble-up', 'Bubble Bath', 'common', 'Soap bubbles swell and pop.', 2600, ({ o, cx, r, p, s, rand }) => {
  for (let i = 0; i < 26; i++) {
    const q = part(s, rand[i]! * 1.1, rand[i]! * 1.1 + 1.2);
    if (q <= 0 || q >= 1) continue;
    const x = cx + (rand[i + 26]! - 0.5) * 180 * p;
    const y = r.y + r.height - q * (80 + rand[i + 52]! * 120) * p;
    const size = (5 + rand[i + 78]! * 13) * p;
    if (q > 0.88) {
      for (let j = 0; j < 6; j++) dot(o, x + Math.cos(j) * size * 1.4, y + Math.sin(j) * size * 1.4, 1.6 * p, '#dff8ff');
      continue;
    }
    ring(o, x, y, size, 1.4 * p, `hsl(${(i * 31) % 360} 80% 80%)`, 1);
    dot(o, x - size * 0.35, y - size * 0.35, size * 0.18, '#fff');
  }
});

export const leaves = splash('autumn-gust', 'Autumn Gust', 'common', 'A swirl of leaves circles the landing.', 2600, ({ u, o, cx, cy, p, s, rand }) => {
  for (let i = 0; i < 34; i++) {
    const a = rand[i]! * TAU + s * (2.4 + rand[i + 34]!);
    const d = (50 + rand[i + 68]! * 80) * p * out(part(s, 0, 0.7)) * (1 + part(s, 1.6, 2.6));
    const c = Math.sin(a) > 0 ? o : u;
    c.save();
    c.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.4 + (rand[i + 9]! - 0.5) * 100 * p);
    c.rotate(a * 2);
    poly(c, p, [0, -8, 5, -2, 4, 4, 0, 8, -4, 4, -5, -2], ['#d9480f', '#f59f00', '#a61e4d', '#c2410c'][i % 4]!);
    c.restore();
  }
});

export const warp = splash('hyperspace', 'Hyperspace Jump', 'epic', 'Star streaks collapse into your card.', 2200, ({ u, o, cx, cy, p, s, rand }) => {
  const q = out(part(s, 0, 0.8));
  u.lineWidth = 2 * p;
  for (let i = 0; i < 80; i++) {
    const a = rand[i]! * TAU;
    const far = (60 + rand[i + 80]! * 220) * p * (1 - q) + 40 * p;
    u.strokeStyle = i % 4 ? '#bcd4ff' : '#7a8cff';
    u.beginPath();
    u.moveTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
    u.lineTo(cx + Math.cos(a) * far * (1.1 + (1 - q) * 0.7), cy + Math.sin(a) * far * (1.1 + (1 - q) * 0.7));
    u.stroke();
  }
  const flash = part(s, 0.75, 1.5);
  if (flash > 0) ring(o, cx, cy, out(flash) * 140 * p, 9 * p * (1 - flash), '#dfe9ff', 1);
});

export const goldenStamp = splash('certified-stamp', 'Big Stamp', 'rare', 'A giant stamp smacks down: certified.', 2200, ({ u, o, cx, cy, p, s }) => {
  const q = part(s, 0, 0.25);
  o.save();
  o.translate(cx, cy);
  o.rotate(-0.25);
  o.scale(3 - 2 * q * q, 3 - 2 * q * q);
  o.strokeStyle = '#e0243a';
  o.lineWidth = 5 * p;
  o.strokeRect(-70 * p, -20 * p, 140 * p, 40 * p);
  banner(o, 'CERTIFIED', 0, p, 22 * p, '#ff3b52');
  o.restore();
  const hit = part(s, 0.25, 1);
  if (hit > 0) ring(u, cx, cy, out(hit) * 150 * p, 8 * p * (1 - hit), '#ff6b7d', 0.8);
});

export const crownDrop = splash('coronation', 'Coronation', 'legendary', 'A crown descends and settles over your card.', 3000, ({ u, o, r, cx, p, s, rand }) => {
  const y = r.y - 30 * p - 120 * p * (1 - out(part(s, 0, 1.2)));
  poly(o, 1, [cx - 34 * p, y + 18 * p, cx - 40 * p, y - 18 * p, cx - 18 * p, y - 2 * p, cx, y - 28 * p, cx + 18 * p, y - 2 * p, cx + 40 * p, y - 18 * p, cx + 34 * p, y + 18 * p], '#ffd23f', '#7a5200', 2 * p);
  for (const dx of [-18, 0, 18]) dot(o, cx + dx * p, y + 8 * p, 4.5 * p, dx ? '#2a7fff' : '#e0143c');
  for (let i = 0; i < 30; i++) {
    const tw = Math.max(0, Math.sin(s * 5 + rand[i]! * TAU));
    sparkle(o, cx + (rand[i + 30]! - 0.5) * 190 * p, r.y - 40 * p + rand[i + 60]! * 200 * p, 9 * p * tw * part(s, 0.8, 1.4), '#fff3bd');
  }
  ring(u, cx, r.y + r.height, out(part(s, 1.1, 2.4)) * 130 * p, 5 * p, '#ffe47a');
});

export const quake = splash('stomp', 'Big Man Stomp', 'rare', 'The floor jumps and chunks fly.', 2000, (fx) => {
  const { u, o, cx, p, s, rand } = fx;
  const q = out(part(s, 0, 1.1));
  for (let i = 0; i < 3; i++) ring(u, cx, floor(fx), out(part(s, i * 0.14, 1 + i * 0.14)) * 160 * p, 6 * p * (1 - q), '#c9b9a0');
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const x = cx + side * (40 + q * (30 + rand[i]! * 90)) * p;
    const y = floor(fx) - Math.sin(q * Math.PI) * (20 + rand[i + 22]! * 70) * p;
    o.save();
    o.translate(x, y);
    o.rotate(s * 7 * side);
    poly(o, p * (0.6 + rand[i + 44]!), [-7, -3, 2, -7, 8, 1, 0, 7], i % 2 ? '#8d7d66' : '#b7a68b', '#4a3f30', p);
    o.restore();
  }
});

export const rainbow = splash('rainbow-road', 'Double Rainbow', 'rare', 'A rainbow arcs over the card. All the way.', 2600, ({ u, o, r, cx, p, s }) => {
  const sweepTo = Math.PI + Math.PI * out(part(s, 0, 0.9));
  u.lineWidth = 7 * p;
  for (const [base, flip] of [[92, 0], [140, 1]] as const) {
    for (let i = 0; i < 6; i++) {
      u.strokeStyle = `hsl(${(flip ? 5 - i : i) * 52} 90% 62%)`;
      u.beginPath();
      u.arc(cx, r.y + r.height * 0.75, (base - i * 6.5) * p, Math.PI, sweepTo);
      u.stroke();
    }
  }
  for (let i = 0; i < 2; i++) sparkle(o, cx + (i ? 90 : -90) * p, r.y + r.height * 0.75, 18 * p * Math.abs(Math.sin(s * 5 + i)), '#fff');
});

export const MORE_GROUND = [posterize, buzzer, spotlight, fireworks, meteor, tornado, inkSplat, comic, coins, hearts, matrixIn, sunburst, bubbles, leaves, warp, goldenStamp, crownDrop, quake, rainbow];
