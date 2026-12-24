// Attack lines: sports and silliness.
import { line, path, stroke, TAU, type Shot } from './kit.js';
import { dot, poly, sparkle, text } from '../frames/kit.js';

/** Draws with the origin at `x, y`, turned to `angle`. */
const at = (c: CanvasRenderingContext2D, x: number, y: number, angle: number, draw: () => void): void => {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  draw();
  c.restore();
};
const ring = (c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width: number): void => {
  c.strokeStyle = color;
  c.lineWidth = Math.max(0.5, width);
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.stroke();
};
/** Pieces thrown out from the target. */
const burst = ({ b, rand }: Shot, k: number, n: number, reach: number, draw: (x: number, y: number, i: number, a: number) => void): void => {
  for (let i = 0; i < n; i++) {
    const a = rand[i]! * TAU;
    const d = (1 - (1 - k) ** 3) * reach * (0.4 + rand[i + 50]! * 0.6);
    draw(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d + k * k * 40, i, a);
  }
};
const basketball = (c: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void => {
  at(c, x, y, turn, () => {
    dot(c, 0, 0, r, '#f07c22');
    ring(c, 0, 0, r, '#3a1c05', 1.6);
    c.beginPath();
    c.moveTo(-r, 0);
    c.lineTo(r, 0);
    c.moveTo(0, -r);
    c.lineTo(0, r);
    c.stroke();
  });
};

const alleyOop = line({
  id: 'alley-oop',
  name: 'Alley-Oop',
  rarity: 'epic',
  blurb: 'A dotted shot arc, then the rock comes down hard.',
  aim: (z) => {
    path(z, 0, 1, -110);
    stroke(z.c, '#ffb45e', 4, [2, 12], -z.s * 40);
    ring(z.c, z.b.x, z.b.y, 22 + Math.sin(z.s * 5) * 3, '#ff6a1a', 4);
  },
  fly: (z, k) => {
    const p = z.at(k, -110);
    basketball(z.c, p.x, p.y, 15, k * 12);
  },
  hit: (z, k) => {
    ring(z.c, z.b.x, z.b.y, k * 90, '#ffd23f', 8 * (1 - k));
    basketball(z.c, z.b.x + k * 60, z.b.y - Math.abs(Math.sin(k * 8)) * 50 * (1 - k), 15, k * 9);
    text(z.c, 'SWISH', z.b.x, z.b.y - 40 - k * 20, 22, '#fff');
  },
});

const laserEyes = line({
  id: 'laser-eyes',
  name: 'Laser Eyes',
  rarity: 'legendary',
  blurb: 'Two red beams, straight out of the meme.',
  aim: (z) => {
    for (const side of [-1, 1]) {
      path(z, 0, 1, 0, (q) => side * 12 * (1 - q));
      stroke(z.c, '#ff2b2b55', 3, [10, 8], -z.s * 60);
    }
    dot(z.c, z.a.x, z.a.y, 7 + Math.sin(z.s * 8) * 3, '#ff5050');
  },
  fly: (z, k) => {
    z.c.shadowColor = '#f00';
    z.c.shadowBlur = 18;
    for (const side of [-1, 1]) {
      path(z, 0, Math.min(1, k * 1.6), 0, (q) => side * 12 * (1 - q));
      stroke(z.c, '#ff1e1e', 9);
      stroke(z.c, '#fff', 3);
    }
  },
  hit: (z, k) => {
    z.c.shadowColor = '#f00';
    z.c.shadowBlur = 18;
    dot(z.c, z.b.x, z.b.y, 34 * (1 - k), '#ff6b5e');
    burst(z, k, 30, 110, (x, y) => dot(z.c, x, y, 3 * (1 - k), '#ffb199'));
    if (k < 0.3) {
      path(z, k * 3, 1, 0);
      stroke(z.c, '#ff1e1e', 8 * (1 - k * 3));
    }
  },
});

const boomerang = line({
  id: 'boomerang',
  name: 'Boomerang',
  rarity: 'common',
  blurb: 'Whips out, clonks them, comes home.',
  aim: (z) => {
    for (const bow of [-90, 90]) {
      path(z, 0, 1, bow);
      stroke(z.c, '#e8c58a88', 3, [8, 10], -z.s * 30);
    }
    at(z.c, z.a.x, z.a.y, z.s * 4, () => poly(z.c, 1, [-18, 10, 0, -14, 18, 10, 12, 13, 0, -2, -12, 13], '#c8863c', '#5a3510', 2));
  },
  fly: (z, k) => {
    const p = z.at(k, -90);
    at(z.c, p.x, p.y, k * 26, () => poly(z.c, 1.3, [-18, 10, 0, -14, 18, 10, 12, 13, 0, -2, -12, 13], '#c8863c', '#5a3510', 2));
  },
  hit: (z, k) => {
    for (let i = 0; i < 4; i++) sparkle(z.c, z.b.x + Math.cos(i * 1.57 + k * 6) * 34, z.b.y - 20 + Math.sin(i * 1.57 + k * 6) * 10, 9, '#ffe14a');
    const p = z.at(1 - k, 90);
    at(z.c, p.x, p.y, k * 26, () => poly(z.c, 1.3, [-18, 10, 0, -14, 18, 10, 12, 13, 0, -2, -12, 13], '#c8863c', '#5a3510', 2));
  },
});

const rocket = line({
  id: 'rocket',
  name: 'Rocket Delivery',
  rarity: 'epic',
  blurb: 'A cartoon rocket with your name on it.',
  aim: (z) => {
    path(z, 0, 1, 60);
    stroke(z.c, '#ff5a5a99', 3, [14, 10], -z.s * 50);
    ring(z.c, z.b.x, z.b.y, 24, '#ff3b30', 3);
    ring(z.c, z.b.x, z.b.y, 11, '#ff3b30', 3);
  },
  fly: (z, k) => {
    const q = k * k;
    for (let i = 1; i < 12; i++) {
      const p = z.at(Math.max(0, q - i * 0.03), 60);
      dot(z.c, p.x, p.y, 3 + i, `rgba(220,220,230,${0.5 - i / 26})`);
    }
    const p = z.at(q, 60);
    const n = z.at(Math.min(1, q + 0.02), 60);
    at(z.c, p.x, p.y, Math.atan2(n.y - p.y, n.x - p.x), () => {
      poly(z.c, 1, [-18, -9, 6, -9, 22, 0, 6, 9, -18, 9], '#eef1f7', '#333', 2);
      poly(z.c, 1, [-18, -9, -28, -16, -8, -9], '#e0243a');
      poly(z.c, 1, [-18, 9, -28, 16, -8, 9], '#e0243a');
      poly(z.c, 1, [-20, -5, -36 - Math.sin(z.s * 40) * 8, 0, -20, 5], '#ffb020');
      dot(z.c, 4, 0, 4, '#3aa0ff');
    });
  },
  hit: (z, k) => {
    for (let i = 0; i < 9; i++) dot(z.c, z.b.x + Math.cos(i * 0.7) * k * 55, z.b.y + Math.sin(i * 0.7) * k * 55, 30 * (1 - k), ['#fff3b0', '#ffb020', '#e0243a'][i % 3]!);
    ring(z.c, z.b.x, z.b.y, k * 110, '#fff', 6 * (1 - k));
  },
});

const pie = line({
  id: 'pie',
  name: 'Pie to the Face',
  rarity: 'rare',
  blurb: 'Cream. Everywhere.',
  aim: (z) => {
    path(z, 0, 1, -70);
    stroke(z.c, '#fff3d699', 3, [4, 10], -z.s * 30);
    dot(z.c, z.a.x, z.a.y - 6 + Math.sin(z.s * 6) * 3, 14, '#fff8e8');
  },
  fly: (z, k) => {
    const p = z.at(k, -70);
    at(z.c, p.x, p.y, -0.4 + k * 1.6, () => {
      poly(z.c, 1, [-20, 4, 20, 4, 14, 14, -14, 14], '#c8863c', '#6b4210', 2);
      for (let i = -2; i <= 2; i++) dot(z.c, i * 8, 0, 9, '#fff8e8');
      dot(z.c, 0, -10, 5, '#e0243a');
    });
  },
  hit: (z, k) => {
    dot(z.c, z.b.x, z.b.y + k * 20, 34, '#fff8e8');
    burst(z, k, 22, 80, (x, y, i) => dot(z.c, x, y, 5 + (i % 4) * 2, '#fff3d6'));
    for (let i = -2; i <= 2; i++) dot(z.c, z.b.x + i * 13, z.b.y + 24 + k * (20 + Math.abs(i) * 14), 6, '#fff8e8');
  },
});

const paperPlane = line({
  id: 'paper-plane',
  name: 'Note Passed',
  rarity: 'common',
  blurb: 'A looping paper plane. Deadly in the right hands.',
  aim: (z) => {
    path(z, 0, 1, 0, (q) => Math.sin(q * 12 - z.s * 4) * 14 * Math.sin(q * Math.PI));
    stroke(z.c, '#ffffff99', 2, [7, 8]);
  },
  fly: (z, k) => {
    const wob = (q: number) => Math.sin(q * 12) * 30 * Math.sin(q * Math.PI);
    path(z, Math.max(0, k - 0.35), k, 0, wob);
    stroke(z.c, '#ffffffaa', 2);
    const p = z.at(k);
    at(z.c, p.x - Math.sin(z.angle) * wob(k), p.y + Math.cos(z.angle) * wob(k), z.angle + Math.cos(k * 12) * 0.7, () => {
      poly(z.c, 1, [22, 0, -18, -14, -8, 0], '#fff', '#667', 1);
      poly(z.c, 1, [22, 0, -18, 12, -8, 0], '#cfd6e6', '#667', 1);
    });
  },
  hit: (z, k) => {
    burst(z, k, 14, 70, (x, y, i) => at(z.c, x, y, i + k * 6, () => poly(z.c, 1, [-6, -4, 6, -2, 0, 6], '#fff')));
    text(z.c, 'u up?', z.b.x, z.b.y - 34, 17, '#fff');
  },
});

const bananas = line({
  id: 'bananas',
  name: 'Banana Barrage',
  rarity: 'rare',
  blurb: 'Five bananas. No further questions.',
  aim: (z) => {
    for (let i = 0; i < 6; i++) {
      const p = z.at((i / 6 + z.s * 0.25) % 1, 40);
      text(z.c, '🍌', p.x, p.y, 16, '#ffe135');
    }
  },
  fly: (z, k) => {
    for (let i = 0; i < 5; i++) {
      const q = Math.min(1, Math.max(0, k * 1.5 - i * 0.1));
      const p = z.at(q, (i - 2) * 55);
      at(z.c, p.x, p.y, q * 14 + i, () => text(z.c, '🍌', 0, 0, 28, '#ffe135'));
    }
  },
  hit: (z, k) => {
    burst(z, k, 12, 100, (x, y, i, a) => at(z.c, x, y, a + k * 9, () => text(z.c, '🍌', 0, 0, 24 * (1 - k * 0.5), i % 2 ? '#ffe135' : '#d9b400')));
    text(z.c, 'SLIP!', z.b.x, z.b.y - 36, 22, '#ffe135');
  },
});

const hammer = line({
  id: 'ban-hammer',
  name: 'Ban Hammer',
  rarity: 'legendary',
  blurb: 'Judgement, delivered with a mallet the size of a door.',
  aim: (z) => {
    path(z, 0, 1, 0);
    stroke(z.c, '#b76bff99', 6, [2, 14], -z.s * 40);
    z.c.fillStyle = `rgba(183,107,255,${0.25 + Math.sin(z.s * 6) * 0.1})`;
    z.c.beginPath();
    z.c.ellipse(z.b.x, z.b.y + 30, 40, 14, 0, 0, TAU);
    z.c.fill();
  },
  fly: (z, k) => {
    at(z.c, z.b.x + 70, z.b.y + 20, -0.2 + Math.PI / 3 - k * k * 2, () => {
      poly(z.c, 1, [-6, 0, 6, 0, 6, -90, -6, -90], '#8a5a2b', '#3a2208', 2);
      poly(z.c, 1, [-40, -122, 40, -122, 40, -80, -40, -80], '#a8b0bf', '#262b35', 3);
      text(z.c, 'BAN', 0, -101, 22, '#e0243a');
    });
  },
  hit: (z, k) => {
    ring(z.c, z.b.x, z.b.y, k * 130, '#b76bff', 10 * (1 - k));
    text(z.c, 'BANNED', z.b.x, z.b.y, 34, '#ff3b52');
    burst(z, k, 20, 120, (x, y) => poly(z.c, 1, [x, y - 5, x + 5, y, x, y + 5, x - 5, y], '#d9b8ff'));
  },
});

const hearts = line({
  id: 'cupid',
  name: 'Cupid’s Shot',
  rarity: 'rare',
  blurb: 'An arrow of love with a trail of little hearts.',
  aim: (z) => {
    for (let i = 0; i < 9; i++) {
      const q = (i / 9 + z.s * 0.2) % 1;
      const p = z.at(q, -40);
      text(z.c, '♥', p.x, p.y, 10 + q * 10, '#ff5d8f');
    }
  },
  fly: (z, k) => {
    for (let i = 1; i < 8; i++) {
      const p = z.at(Math.max(0, k - i * 0.05), -40);
      text(z.c, '♥', p.x, p.y + Math.sin(i * 2) * 8, 20 - i * 2, '#ff9ab8');
    }
    const p = z.at(k, -40);
    const n = z.at(Math.min(1, k + 0.02), -40);
    at(z.c, p.x, p.y, Math.atan2(n.y - p.y, n.x - p.x), () => {
      poly(z.c, 1, [-30, -1.5, 8, -1.5, 8, 1.5, -30, 1.5], '#fff');
      text(z.c, '♥', 14, 0, 24, '#ff2d6f');
    });
  },
  hit: (z, k) => {
    text(z.c, '♥', z.b.x, z.b.y, 30 + Math.sin(k * 20) * 8 + k * 50, '#ff2d6f');
    burst(z, k, 18, 100, (x, y) => text(z.c, '♥', x, y - k * 60, 14, '#ff9ab8'));
  },
});

export const SILLY = [alleyOop, laserEyes, boomerang, rocket, pie, paperPlane, bananas, hammer, hearts];
