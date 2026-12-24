// Borders from screens: arcades, neon signs and old computers.
import { border, around, rail, sweep, poly, dot, sparkle, text, edge, frac, strokeBox, TAU } from './kit.js';

export const neonSign = border('neon-sign', 'Neon Motel', 'rare', 'Pink and cyan tubes that buzz and flicker.', (p) => {
  const { c, r, u, s } = p;
  const flicker = Math.sin(s * 37) > -0.95 ? 1 : 0.35;
  for (const [out, color] of [[2, '#ff3db8'], [8, '#2ee6ff']] as const) {
    c.globalAlpha = out === 8 ? flicker : 1;
    c.shadowColor = color;
    c.shadowBlur = 9 * u;
    rail(p, out, 2, color);
    rail(p, out, 0.6, '#fff');
  }
  c.globalAlpha = 1;
  text(c, 'OPEN', r.x + r.width / 2, r.y + r.height + 14 * u, 9 * u, '#ff9ad8');
});

export const pixel = border('pixel', '8-Bit Hero', 'rare', 'Chunky blocks, a heart meter and a coin that spins.', (p) => {
  const { c, r, u, s } = p;
  around(p, 52, 3, (i) => poly(c, u, [-3, -3, 3, -3, 3, 3, -3, 3], ['#2b2d6e', '#4a4fc4', '#7b83ff'][(i + Math.floor(s * 6)) % 3]!));
  for (let h = 0; h < 3; h++) {
    const x = r.x + 6 * u + h * 11 * u;
    const y = r.y - 14 * u;
    const full = h < 2 || Math.sin(s * 4) > 0;
    for (const [dx, dy, w] of [[0, 0, 3], [5, 0, 3], [-1, 2, 10], [1, 4, 6], [3, 6, 2]] as const) {
      c.fillStyle = full ? '#ff3b5c' : '#57202c';
      c.fillRect(x + dx * u, y + dy * u, w * u, 2 * u);
    }
  }
  const wide = Math.abs(Math.cos(s * 4)) * 4 * u + u;
  c.fillStyle = '#ffd23f';
  c.fillRect(r.x + r.width - 8 * u - wide / 2, r.y - 15 * u, wide, 10 * u);
});

export const synthwave = border('synthwave', 'Sunset Drive', 'epic', 'A striped sun and a grid that races toward you.', (p, under) => {
  const { c, r, u, s } = p;
  const cx = r.x + r.width / 2;
  const sun = under.createLinearGradient(0, r.y - 28 * u, 0, r.y + 10 * u);
  sun.addColorStop(0, '#ffe45e');
  sun.addColorStop(1, '#ff2d95');
  under.fillStyle = sun;
  under.beginPath();
  under.arc(cx, r.y, 27 * u, Math.PI, TAU);
  under.fill();
  under.strokeStyle = '#ff5fd2';
  under.lineWidth = 0.8 * u;
  under.beginPath();
  for (let i = -6; i <= 6; i++) {
    under.moveTo(cx + i * 7 * u, r.y + r.height - 4 * u);
    under.lineTo(cx + i * 16 * u, r.y + r.height + 26 * u);
  }
  for (let i = 0; i < 5; i++) {
    const k = frac(i / 5 + s * 0.3);
    const y = r.y + r.height + k * k * 26 * u;
    under.moveTo(r.x - 26 * u, y);
    under.lineTo(r.x + r.width + 26 * u, y);
  }
  under.stroke();
  rail(p, 2, 3, sweep(p, ['#ff2d95', '#7a2dff', '#2de2ff']));
  c.fillStyle = '#1a0b2e';
  for (let i = 0; i < 3; i++) c.fillRect(cx - 24 * u, r.y - (8 + i * 6) * u, 48 * u, (1 + i * 0.3) * u);
});

export const terminal = border('terminal', 'Root Access', 'epic', 'Green code rains down the edges.', (p) => {
  const { c, r, u, s, rand } = p;
  rail(p, 1.5, 3, '#063d17');
  rail(p, 1.5, 0.8, '#31ff6f', [6, 3]);
  for (let col = 0; col < 8; col++) {
    const x = col < 4 ? r.x - (2 + col * 5) * u : r.x + r.width + (2 + (col - 4) * 5) * u;
    const head = frac(rand[col]! + s * (0.18 + rand[col + 8]! * 0.3)) * (r.height + 30 * u);
    for (let i = 0; i < 8; i++) {
      const y = r.y - 10 * u + head - i * 6 * u;
      if (y < r.y - 12 * u || y > r.y + r.height + 12 * u) continue;
      text(c, String.fromCharCode(0x30a0 + Math.floor(rand[(col * 8 + i + Math.floor(s * 6)) % 160]! * 90)), x, y, 5.5 * u, i === 0 ? '#eaffef' : `rgba(49,255,111,${1 - i / 8})`);
    }
  }
});

export const glitch = border('glitch', 'Corrupted File', 'legendary', 'The frame tears into red and cyan and snaps back.', (p) => {
  const { c, r, u, s, rand } = p;
  const step = Math.floor(s * 9);
  const bad = rand[step % 160]! > 0.6;
  const jolt = (bad ? 5 : 1) * u;
  c.globalCompositeOperation = 'lighter';
  for (const [dx, color] of [[-jolt, '#ff0044'], [jolt, '#00e5ff'], [0, '#ffffff88']] as const) {
    c.save();
    c.translate(dx, 0);
    rail(p, 2, 2.4, color);
    c.restore();
  }
  if (bad) {
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? '#00e5ffaa' : '#ff0044aa';
      c.fillRect(r.x - 12 * u + rand[(step + i) % 160]! * r.width, r.y + rand[(step + i + 9) % 160]! * r.height, 24 * u, 2 * u);
    }
  }
  text(c, 'ERR_TOO_GOOD', r.x + r.width / 2, r.y - 9 * u, 7 * u, bad ? '#ff0044' : '#00e5ff');
});

export const hud = border('hud', 'Lock-On HUD', 'rare', 'A fighter pilot’s brackets, ticks and sweeping readout.', (p) => {
  const { c, r, u, s } = p;
  const grow = (4 + Math.sin(s * 3) * 2) * u;
  c.strokeStyle = '#7dffcf';
  c.lineWidth = 2 * u;
  c.beginPath();
  for (const [x, y, dx, dy] of [[r.x, r.y, -1, -1], [r.x + r.width, r.y, 1, -1], [r.x, r.y + r.height, -1, 1], [r.x + r.width, r.y + r.height, 1, 1]] as const) {
    const px = x + dx * grow;
    const py = y + dy * grow;
    c.moveTo(px - dx * 18 * u, py);
    c.lineTo(px, py);
    c.lineTo(px, py - dy * 18 * u);
  }
  c.stroke();
  around(p, 40, 2, (i) => c.fillRect(-0.3 * u, 0, 0.6 * u, (i % 5 ? 2 : 5) * u));
  c.fillStyle = '#7dffcf';
  const b = edge(r, s * 0.25, -4 * u);
  dot(c, b.x, b.y, 2.4 * u, '#fff');
  text(c, `TGT ${String(Math.floor(frac(s * 0.37) * 9999)).padStart(4, '0')}`, r.x + r.width / 2, r.y + r.height + 12 * u, 6 * u, '#7dffcf');
});

export const marquee = border('marquee', 'Broadway Bulbs', 'common', 'Chasing light bulbs. You are the headliner.', (p) => {
  const { c, u, s } = p;
  rail(p, 4, 9, '#8d0f23');
  around(p, 30, 4, (i) => {
    const on = (i + Math.floor(s * 5)) % 3 === 0;
    if (on) dot(c, 0, 0, 5 * u, '#ffdd5533');
    dot(c, 0, 0, 2.4 * u, on ? '#fff3b0' : '#8a6a2a');
  });
});

export const equalizer = border('equalizer', 'Bass Boost', 'epic', 'Bars jump to a beat only you can hear.', (p) => {
  const { c, u, s } = p;
  rail(p, 1, 2, '#101426');
  around(p, 48, 2, (i) => {
    const level = (3 + Math.abs(Math.sin(s * 6 + i * 0.9) * Math.cos(s * 2.3 + i * 0.4)) * 15) * u;
    c.fillStyle = `hsl(${(i * 7.5 + s * 40) % 360} 95% 60%)`;
    c.fillRect(-1.6 * u, 0, 3.2 * u, level);
  });
});

export const radar = border('radar', 'Sonar Ping', 'common', 'Quiet rings ripple out, and a sweep circles the edge.', (p) => {
  const { c, r, u, s } = p;
  rail(p, 1.5, 2, '#0fd39a');
  for (let i = 0; i < 3; i++) {
    const k = frac(s * 0.45 + i / 3);
    c.globalAlpha = 1 - k;
    strokeBox(c, r, (2 + k * 22) * u, 8 * u);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 14; i++) {
    const b = edge(r, s * 0.22 - i * 0.012, -1.5 * u);
    sparkle(c, b.x, b.y, (6 - i * 0.4) * u, `rgba(190,255,230,${1 - i / 14})`);
  }
});

export const ARCADE = [neonSign, pixel, synthwave, terminal, glitch, hud, marquee, equalizer, radar];
