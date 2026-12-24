// Auras live under the card and spill round it. A border and an aura can be worn together.
import { rng } from '../fx.js';
import { TAU, addBox, edge, frac } from '../frames/common.js';
import { dot, poly, sparkle, text } from '../frames/kit.js';
import type { AuraCosmetic, Rarity, Rect } from '../types.js';

export interface Air {
  c: CanvasRenderingContext2D;
  r: Rect;
  cx: number;
  cy: number;
  u: number;
  s: number;
  rand: readonly number[];
}

export function aura(id: string, name: string, rarity: Rarity, blurb: string, paint: (air: Air) => void): AuraCosmetic {
  return {
    kind: 'aura',
    id: `aura-${id}`,
    name,
    rarity,
    blurb,
    create(r) {
      const random = rng(id.length * 53 + id.charCodeAt(0));
      const rand = Array.from({ length: 160 }, () => random());
      return {
        draw(c, _over, t) {
          c.save();
          c.lineCap = 'round';
          c.lineJoin = 'round';
          paint({ c, r, cx: r.x + r.width / 2, cy: r.y + r.height / 2, u: r.width / 100, s: t / 1000, rand });
          c.restore();
        },
      };
    },
  };
}

const glowBox = ({ c, r, u }: Air, color: string, reach: number, strength: number): void => {
  c.fillStyle = color;
  for (let i = 6; i >= 1; i--) {
    c.globalAlpha = strength * (1 - i / 7);
    c.beginPath();
    addBox(c, r, (reach * i * u) / 6, ((reach * i) / 6 + 6) * u);
    c.fill();
  }
  c.globalAlpha = 1;
};
/** `n` motes that leave the edge and travel `reach` out, or upward when `lift` is set. */
const motes = ({ r, u, s, rand }: Air, n: number, speed: number, reach: number, lift: number, draw: (x: number, y: number, life: number, i: number) => void): void => {
  for (let i = 0; i < n; i++) {
    const life = frac(rand[i]! + s * speed * (0.6 + rand[i + 40]! * 0.8));
    const p = edge(r, rand[i + 80]!);
    draw(p.x + p.nx * life * reach * u, p.y + p.ny * life * reach * u - life * lift * u, life, i);
  }
};

const soft = (id: string, name: string, color: string, speed: number): AuraCosmetic =>
  aura(id, name, 'common', 'A calm coloured glow that breathes.', (a) => glowBox(a, color, 22 + Math.sin(a.s * speed) * 5, 0.32));

const ember = aura('powered-up', 'Powered Up', 'legendary', 'Golden fighting spirit roars up off the card.', (a) => {
  const { c, r, u, s } = a;
  c.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = ['#ff9d0055', '#ffd00066', '#fff6a077'][layer]!;
    c.beginPath();
    c.moveTo(r.x - (24 - layer * 7) * u, r.y + r.height + 8 * u);
    for (let i = 0; i <= 14; i++) {
      const x = r.x - (18 - layer * 6) * u + (i / 14) * (r.width + (36 - layer * 12) * u);
      const tall = i % 2 ? 26 - layer * 7 + Math.abs(Math.sin(s * 11 + i * 2 + layer)) * 14 : 4;
      c.lineTo(x, r.y - tall * u);
    }
    c.lineTo(r.x + r.width + (24 - layer * 7) * u, r.y + r.height + 8 * u);
    c.fill();
  }
});

const mvp = aura('mvp-halo', 'MVP Ring', 'epic', 'A ring of stars orbits your card.', (a) => {
  const { c, cx, cy, r, s, u } = a;
  glowBox(a, '#ffcf3d', 14, 0.25);
  for (let i = 0; i < 9; i++) {
    const t = s * 1.2 + (i * TAU) / 9;
    sparkle(c, cx + Math.cos(t) * r.width * 0.72, cy + Math.sin(t) * r.height * 0.6, (7 + Math.sin(t) * 3) * u, '#ffe47a');
  }
});

const orbit = aura('planetary', 'Planetary', 'epic', 'Moons on tilted orbits.', ({ c, cx, cy, r, u, s }) => {
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(cx, cy);
    c.rotate(i * 1.05);
    c.strokeStyle = '#8fb4ff55';
    c.lineWidth = u;
    c.beginPath();
    c.ellipse(0, 0, r.width * 0.78, r.width * 0.34, 0, 0, TAU);
    c.stroke();
    const t = s * (1.4 + i * 0.4);
    dot(c, Math.cos(t) * r.width * 0.78, Math.sin(t) * r.width * 0.34, (5 - i) * u, ['#ffd27a', '#7ae0ff', '#ff8fd0'][i]!);
    c.restore();
  }
});

const speaker = aura('sound-system', 'Sound System', 'rare', 'Thumping rings, like you parked on the court.', ({ c, r, u, s }) => {
  for (let i = 0; i < 4; i++) {
    const k = frac(s * 1.6 + i / 4);
    c.strokeStyle = `hsl(${280 + i * 30} 90% 65%)`;
    c.globalAlpha = (1 - k) * 0.9;
    c.lineWidth = 4 * u * (1 - k) + u;
    c.beginPath();
    addBox(c, r, k * 26 * u, (6 + k * 26) * u);
    c.stroke();
  }
});

const speedLines = aura('ahead-of-the-game', 'Fast Lane', 'common', 'Wind streaks whip past.', ({ c, r, u, s, rand }) => {
  c.strokeStyle = '#bfe6ff';
  for (let i = 0; i < 18; i++) {
    const k = frac(rand[i]! + s * (0.8 + rand[i + 18]!));
    const y = r.y + rand[i + 36]! * r.height;
    const x = r.x + r.width + 28 * u - k * (r.width + 56 * u);
    c.globalAlpha = Math.sin(k * Math.PI) * 0.8;
    c.lineWidth = (1 + rand[i + 54]! * 2) * u;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 20 * u, y);
    c.stroke();
  }
});

const bubbles = aura('fizz', 'Fizz', 'common', 'Soda bubbles rising all round.', (a) => {
  a.c.strokeStyle = '#bdf1ff';
  a.c.lineWidth = a.u;
  motes(a, 40, 0.3, 14, 22, (x, y, life, i) => {
    a.c.globalAlpha = 1 - life;
    a.c.beginPath();
    a.c.arc(x, y, (1.4 + (i % 4)) * a.u, 0, TAU);
    a.c.stroke();
  });
});

const hearts = aura('crowd-favorite', 'Crowd Favorite', 'rare', 'Hearts stream off your card.', (a) => {
  glowBox(a, '#ff4d8d', 12, 0.22);
  motes(a, 22, 0.35, 18, 24, (x, y, life) => {
    a.c.globalAlpha = 1 - life;
    text(a.c, '♥', x, y, (8 + life * 8) * a.u, '#ff6fa3');
  });
});

const music = aura('anthem', 'Walk-Up Music', 'rare', 'Your theme song, visibly.', (a) => {
  motes(a, 18, 0.28, 24, 18, (x, y, life, i) => {
    a.c.globalAlpha = Math.sin(life * Math.PI);
    text(a.c, i % 2 ? '♪' : '♫', x + Math.sin(life * 9 + i) * 4 * a.u, y, 13 * a.u, `hsl(${i * 40} 90% 72%)`);
  });
});

const money = aura('big-contract', 'Big Contract', 'epic', 'Bills flutter off a max deal.', (a) => {
  const { c, u, s } = a;
  motes(a, 26, 0.24, 24, -10, (x, y, life, i) => {
    c.save();
    c.translate(x, y + life * 14 * u);
    c.rotate(Math.sin(s * 4 + i) * 0.8);
    c.globalAlpha = 1 - life;
    poly(c, u, [-7, -4, 7, -4, 7, 4, -7, 4], '#3fae5f', '#d8f5df', 0.8);
    text(c, '$', 0, 0, 7 * u, '#eafff0');
    c.restore();
  });
});

const snowfall = aura('cold-blooded', 'Cold Blooded', 'rare', 'Ice in the veins, snow on the card.', (a) => {
  const { c, r, u, s, rand } = a;
  glowBox(a, '#7fd4ff', 16, 0.28);
  for (let i = 0; i < 40; i++) {
    const k = frac(rand[i]! + s * (0.1 + rand[i + 40]! * 0.14));
    sparkle(c, r.x - 24 * u + rand[i + 80]! * (r.width + 48 * u) + Math.sin(s + i) * 5 * u, r.y - 26 * u + k * (r.height + 50 * u), (2 + rand[i + 120]! * 3.4) * u, '#eafaff');
  }
});

const sunrays = aura('chosen-one', 'Chosen One', 'legendary', 'Light pours out from behind you.', ({ c, cx, cy, r, s }) => {
  c.translate(cx, cy);
  c.rotate(s * 0.25);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    c.rotate(TAU / 14);
    c.fillStyle = i % 2 ? '#ffe9a044' : '#ffd05a66';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(r.height * 0.82, -r.width * 0.09);
    c.lineTo(r.height * 0.82, r.width * 0.09);
    c.fill();
  }
});

const shadow = aura('dark-arts', 'Dark Arts', 'epic', 'Living shadow coils behind the card.', (a) => {
  const { c, r, u, s } = a;
  for (let i = 0; i < 26; i++) {
    const p = edge(r, i / 26 + s * 0.02);
    const k = Math.sin(s * 2 + i * 1.7);
    dot(c, p.x + p.nx * (6 + k * 6) * u, p.y + p.ny * (6 + k * 6) * u, (11 + k * 4) * u, 'rgba(50,10,80,0.5)');
  }
  motes(a, 12, 0.3, 22, 8, (x, y, life) => dot(c, x, y, 2.4 * u * (1 - life), '#c48bff'));
});

const rainbowPulse = aura('spectrum', 'Spectrum', 'epic', 'Every colour, all the time.', (a) => {
  const { c, r, u, s } = a;
  c.lineWidth = 7 * u;
  for (let i = 0; i < 48; i++) {
    const p = edge(r, i / 48, -10 * u);
    c.strokeStyle = `hsla(${(i * 7.5 + s * 90) % 360} 95% 60% / 0.55)`;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(p.x + p.nx * (6 + Math.sin(s * 4 + i) * 5) * u, p.y + p.ny * (6 + Math.sin(s * 4 + i) * 5) * u);
    c.stroke();
  }
});

const butterflies = aura('flutter', 'Flutter', 'rare', 'Butterflies circle and settle.', ({ c, cx, cy, r, u, s }) => {
  for (let i = 0; i < 7; i++) {
    const t = s * (0.5 + (i % 3) * 0.2) + i * 0.9;
    c.save();
    c.translate(cx + Math.cos(t) * r.width * 0.68, cy + Math.sin(t * 1.3) * r.height * 0.55);
    c.scale(Math.abs(Math.sin(s * 9 + i)) * 0.8 + 0.2, 1);
    for (const side of [-1, 1]) {
      dot(c, side * 5 * u, -2 * u, 5 * u, `hsl(${i * 51} 85% 66%)`);
      dot(c, side * 4 * u, 4 * u, 3 * u, `hsl(${i * 51} 85% 52%)`);
    }
    c.restore();
  }
});

const fireflies = aura('fireflies', 'Summer Night', 'common', 'Lazy fireflies blinking around you.', ({ c, cx, cy, r, u, s, rand }) => {
  for (let i = 0; i < 20; i++) {
    const x = cx + (rand[i]! - 0.5) * r.width * 1.5 + Math.sin(s * 0.7 + i) * 8 * u;
    const y = cy + (rand[i + 20]! - 0.5) * r.height * 1.35 + Math.cos(s * 0.5 + i * 2) * 8 * u;
    const on = Math.max(0, Math.sin(s * 2 + rand[i + 40]! * TAU));
    dot(c, x, y, 5 * u * on, 'rgba(220,255,100,0.3)');
    dot(c, x, y, 1.6 * u, `rgba(240,255,150,${0.3 + on * 0.7})`);
  }
});

const gridFloor = aura('vapor', 'Vapor Floor', 'rare', 'A neon floor slides under the card.', ({ c, r, cx, u, s }) => {
  const top = r.y + r.height * 0.7;
  c.strokeStyle = '#ff4fd8';
  c.lineWidth = u;
  c.beginPath();
  for (let i = -5; i <= 5; i++) {
    c.moveTo(cx + i * 9 * u, top);
    c.lineTo(cx + i * 17 * u, r.y + r.height + 28 * u);
  }
  for (let i = 0; i < 6; i++) {
    const k = frac(i / 6 + s * 0.4);
    const y = top + k * k * (r.y + r.height + 28 * u - top);
    c.moveTo(r.x - 28 * u, y);
    c.lineTo(r.x + r.width + 28 * u, y);
  }
  c.stroke();
});

const sparks = aura('forge', 'Forge Sparks', 'common', 'Hot sparks spit off the edges.', (a) => {
  a.c.lineWidth = 1.4 * a.u;
  motes(a, 34, 0.7, 24, -14, (x, y, life) => {
    a.c.strokeStyle = `rgba(255,${200 - life * 150},60,${1 - life})`;
    a.c.beginPath();
    a.c.moveTo(x, y);
    a.c.lineTo(x + Math.sin(x) * 4 * a.u, y - 5 * a.u);
    a.c.stroke();
  });
});

const zzz = aura('load-management', 'Load Management', 'common', 'Resting. Do not disturb.', ({ c, r, u, s }) => {
  for (let i = 0; i < 4; i++) {
    const k = frac(s * 0.3 + i / 4);
    c.globalAlpha = Math.sin(k * Math.PI);
    text(c, 'Z', r.x + r.width - 4 * u + k * 28 * u + Math.sin(k * 8) * 4 * u, r.y + 8 * u - k * 34 * u, (7 + k * 13) * u, '#d8e4ff');
  }
});

const clovers = aura('lucky-charm', 'Lucky Charm', 'rare', 'Four-leaf clovers for the bank shot.', (a) => {
  glowBox(a, '#3ddc6a', 12, 0.22);
  motes(a, 16, 0.22, 26, 6, (x, y, life, i) => {
    a.c.globalAlpha = 1 - life;
    a.c.save();
    a.c.translate(x, y);
    a.c.rotate(a.s + i);
    for (let k = 0; k < 4; k++) dot(a.c, Math.cos((k * TAU) / 4) * 3 * a.u, Math.sin((k * TAU) / 4) * 3 * a.u, 3 * a.u, '#57e07c');
    a.c.restore();
  });
});

export const BASE_AURAS: readonly AuraCosmetic[] = [
  ember, mvp, sunrays, orbit, money, shadow, rainbowPulse,
  speaker, hearts, music, snowfall, butterflies, gridFloor, clovers,
  speedLines, bubbles, fireflies, sparks, zzz,
  soft('glow-gold', 'Gold Glow', '#ffc83d', 2),
  soft('glow-crimson', 'Crimson Glow', '#ff2e4d', 2.6),
  soft('glow-azure', 'Azure Glow', '#2fa8ff', 1.6),
  soft('glow-emerald', 'Emerald Glow', '#2fe58a', 1.8),
  soft('glow-violet', 'Violet Glow', '#9d5cff', 2.2),
  soft('glow-ice', 'White Glow', '#eef6ff', 1.3),
];
