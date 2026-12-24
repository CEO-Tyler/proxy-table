// The layers an aura is built from: light, something fluid, particles and set pieces. The card face
// covers the middle, so everything here has to read in the margin round it.
import { disc, lines, lit, oval, poly, radial, shine, sprite, star, streak, glint, TAU, type C } from '../art/kit.js';
import * as art from '../art/things.js';
import { TAU as T, edge, frac } from '../frames/common.js';
import type { Rect } from '../types.js';

export interface Air {
  c: CanvasRenderingContext2D;
  r: Rect;
  cx: number;
  cy: number;
  u: number;
  s: number;
  rand: readonly number[];
}

export interface Look {
  /** Bright, second and dark colours, and the first two as r,g,b. */
  a: string;
  b: string;
  d: string;
  ra: string;
  rb: string;
  /** 0 to 8. */
  tier: number;
}

export type Layer = (air: Air, look: Look) => void;

const at = (air: Air, i: number): number => air.rand[((i % 160) + 160) % 160]!;

// ---- light -------------------------------------------------------------------------------------

/** A breathing pool of light in two colours, hugging the card. */
export const bloom: Layer = ({ c, r, cx, cy, s }, { ra, rb, d, tier }) => {
  const breathe = 1 + Math.sin(s * 1.9) * 0.05;
  oval(c, cx, cy, r.width * 0.86 * breathe, r.height * 0.7 * breathe, radial(c, cx, cy, r.height * 0.7, [[0.45, `rgba(${ra},${0.3 + tier * 0.035})`], [0.75, `rgba(${rb},${0.16 + tier * 0.02})`], [1, `rgba(${rb},0)`]]));
  lit(c, () => {
    // Two lamps circling behind, so the light is never the same on both sides.
    for (let i = 0; i < 2; i++) {
      const a = s * (0.7 + i * 0.25) + i * Math.PI;
      shine(c, cx + Math.cos(a) * r.width * 0.5, cy + Math.sin(a) * r.height * 0.45, r.width * 0.45, i ? rb : ra, 0.32);
    }
  });
  void d;
};

// ---- fluid -------------------------------------------------------------------------------------

/** A tongue shape rising from (x, y), leaning with `sway`. */
function tongue(c: C, x: number, y: number, w: number, h: number, sway: number, color: string, alpha: number): void {
  if (h <= 1) return;
  c.beginPath();
  c.moveTo(x - w, y);
  c.bezierCurveTo(x - w * 1.2, y - h * 0.4, x + sway * 0.3 - w * 0.2, y - h * 0.6, x + sway, y - h);
  c.bezierCurveTo(x + sway * 0.6 + w * 0.5, y - h * 0.55, x + w * 1.2, y - h * 0.3, x + w, y);
  c.closePath();
  const fill = c.createLinearGradient(x, y, x, y - h);
  fill.addColorStop(0, `rgba(${color},${alpha})`);
  fill.addColorStop(0.55, `rgba(${color},${alpha * 0.6})`);
  fill.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = fill;
  c.fill();
}

/** Flames licking up from the foot, the sides and the top. */
export const flames: Layer = (air, { ra, rb, tier }) => {
  const { c, r, u, s } = air;
  lit(c, () => {
    const n = 11 + tier;
    for (let pass = 0; pass < 3; pass++) {
      const color = pass === 0 ? rb : pass === 1 ? ra : '255,245,220';
      for (let i = 0; i <= n; i++) {
        const x = r.x - 6 * u + (i / n) * (r.width + 12 * u);
        const flick = 0.65 + 0.35 * Math.sin(s * (7 + (i % 3)) + i * 2.1 + pass);
        const tall = (34 - pass * 9 + tier * 1.6 + at(air, i) * 16) * flick * u;
        tongue(c, x, r.y + 10 * u, (9 - pass * 2) * u, tall, Math.sin(s * 4 + i) * 8 * u, color, 0.55);
        if (i % 3 === 0) tongue(c, x, r.y + r.height + 14 * u, (9 - pass * 2) * u, tall * 0.8, Math.sin(s * 3 + i) * 7 * u, color, 0.5);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const y = r.y + ((i + 0.8) / 7) * r.height;
          const flick = 0.6 + 0.4 * Math.sin(s * 8 + i * 1.7 + side + pass);
          tongue(c, side < 0 ? r.x : r.x + r.width, y, (8 - pass * 2) * u, (30 - pass * 8) * flick * u, side * (16 - pass * 4) * u, color, 0.5);
        }
      }
    }
  });
};

/** Slow clouds rolling round the edge. */
export const mist: Layer = (air, { ra, rb, d }) => {
  const { c, r, u, s } = air;
  for (let i = 0; i < 30; i++) {
    const p = edge(r, i / 30 + s * (i % 2 ? 0.035 : -0.028));
    const k = Math.sin(s * 1.4 + i * 1.3);
    const size = (17 + at(air, i) * 10 + k * 4) * u;
    const x = p.x + p.nx * (5 + k * 7) * u;
    const y = p.y + p.ny * (5 + k * 7) * u;
    disc(c, x, y, size, radial(c, x, y, size, [[0, i % 3 ? `rgba(${rb},0.34)` : `rgba(${ra},0.42)`], [1, `rgba(${rb},0)`]]));
  }
  void d;
};

/** Curtains of northern light swaying behind. */
export const aurora: Layer = ({ c, r, u, s }, { ra, rb }) => {
  lit(c, () => {
    for (let band = 0; band < 3; band++) {
      for (let i = 0; i <= 26; i++) {
        const x = r.x - 26 * u + (i / 26) * (r.width + 52 * u);
        const wave = Math.sin(i * 0.45 + s * 1.3 + band * 2) * 12 * u + Math.sin(i * 0.21 - s * 0.8) * 8 * u;
        const top = r.y - (26 - band * 6) * u + wave;
        const low = r.y + r.height * (0.35 + band * 0.22) + wave;
        const fill = c.createLinearGradient(x, top, x, low);
        const color = band === 1 ? rb : ra;
        fill.addColorStop(0, `rgba(${color},0)`);
        fill.addColorStop(0.25, `rgba(${color},${0.2 + 0.08 * Math.sin(s * 2 + i)})`);
        fill.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = fill;
        c.fillRect(x, top, 4.6 * u, low - top);
      }
    }
  });
};

/** Forked lightning jumping about the frame. */
export const arcs: Layer = (air, { ra, rb, tier }) => {
  const { c, r, u, s } = air;
  const tick = Math.floor(s * 13);
  lit(c, () => {
    for (let i = 0; i < 4 + Math.floor(tier / 2); i++) {
      const start = frac(at(air, tick + i * 17) + i * 0.23);
      const pts: number[] = [];
      for (let j = 0; j <= 9; j++) {
        const p = edge(r, start + j * 0.022);
        const jag = j === 0 || j === 9 ? 0 : (at(air, tick * 3 + i * 9 + j) * 22 - 3) * u;
        pts.push(p.x + p.nx * jag, p.y + p.ny * jag);
      }
      lines(c, `rgba(${i % 2 ? ra : rb},0.45)`, 5.5 * u, pts);
      lines(c, '#ffffff', 1.3 * u, pts);
      shine(c, pts[0]!, pts[1]!, 9 * u, ra, 0.8);
    }
  });
};

/** Rolling water: a swell round the foot and crests that run up the sides. */
export const tide: Layer = ({ c, r, u, s }, { ra, rb }) => {
  for (let layer = 0; layer < 3; layer++) {
    const base = r.y + r.height - (6 - layer * 9) * u;
    c.beginPath();
    c.moveTo(r.x - 28 * u, r.y + r.height + 28 * u);
    for (let i = 0; i <= 24; i++) {
      const x = r.x - 28 * u + (i / 24) * (r.width + 56 * u);
      const lift = Math.abs(i - 12) > 9 ? (Math.abs(i - 12) - 9) * 9 * u : 0;
      c.lineTo(x, base - Math.sin(i * 0.7 + s * (2.2 + layer * 0.5) + layer * 2) * 6 * u - lift);
    }
    c.lineTo(r.x + r.width + 28 * u, r.y + r.height + 28 * u);
    c.closePath();
    c.fillStyle = `rgba(${layer === 1 ? ra : rb},${0.55 - layer * 0.08})`;
    c.fill();
  }
  lit(c, () => {
    for (const side of [0, 1]) {
      for (let i = 0; i < 3; i++) {
        const pts: number[] = [];
        for (let j = 0; j <= 16; j++) {
          const y = r.y + (j / 16) * r.height;
          const w = (9 + i * 7 + Math.sin(j * 0.9 - s * 4 + i * 2) * 5) * u;
          pts.push(side ? r.x + r.width + w : r.x - w, y);
        }
        lines(c, `rgba(${ra},${0.7 - i * 0.18})`, (3 - i * 0.6) * u, pts);
      }
    }
  });
};

/** Ribbons of energy winding up round the card. */
export const ribbons: Layer = ({ c, r, cx, u, s }, { ra, rb, tier }) => {
  lit(c, () => {
    for (let i = 0; i < 3 + (tier >= 6 ? 1 : 0); i++) {
      const pts: number[] = [];
      for (let j = 0; j <= 60; j++) {
        const q = j / 60;
        const a = q * TAU * 2.2 + s * (2 + i * 0.3) + (i * TAU) / 4;
        pts.push(cx + Math.cos(a) * r.width * (0.66 + 0.08 * Math.sin(q * 7 + s)), r.y + r.height + 16 * u - q * (r.height + 36 * u) + Math.sin(a) * 8 * u);
      }
      lines(c, `rgba(${i % 2 ? rb : ra},0.3)`, 8 * u, pts);
      lines(c, `rgba(${i % 2 ? rb : ra},0.85)`, 2.4 * u, pts);
      const head = frac(s * 0.5 + i * 0.3) * 60;
      const k = Math.floor(head);
      shine(c, pts[k * 2]!, pts[k * 2 + 1]!, 11 * u, '255,255,255', 0.9);
    }
  });
};

export const FLOWS = { flames, mist, aurora, arcs, tide, ribbons };

// ---- particles ---------------------------------------------------------------------------------

type Draw = (c: C, size: number, i: number, look: Look, s: number) => void;
export type Motion = 'rise' | 'fall' | 'burst' | 'swarm';

/** `n` things moving one way, each with its own speed, sway and size. */
export function particles(motion: Motion, draw: Draw, size: number, count = 18): Layer {
  return (air, look) => {
    const { c, r, cx, cy, u, s } = air;
    const n = count + look.tier * 2;
    for (let i = 0; i < n; i++) {
      const life = frac(at(air, i) + s * (motion === 'swarm' ? 0.08 : 0.16 + at(air, i + 40) * 0.2));
      let x: number;
      let y: number;
      let turn = 0;
      if (motion === 'rise' || motion === 'fall') {
        const lane = at(air, i + 80);
        // Most keep to the margins, where they can be seen.
        const spread = lane < 0.35 ? -0.24 + lane * 0.7 : lane > 0.65 ? 0.78 + (lane - 0.65) * 1.3 : lane;
        x = r.x + r.width * spread + Math.sin(s * 1.7 + i) * 5 * u;
        const run = r.height + 52 * u;
        y = motion === 'rise' ? r.y + r.height + 24 * u - life * run : r.y - 28 * u + life * run;
        turn = Math.sin(s * 1.5 + i) * 0.7 + (motion === 'fall' ? s * (i % 2 ? 1 : -1) : 0);
      } else if (motion === 'burst') {
        const p = edge(r, at(air, i + 80));
        x = p.x + p.nx * life * 27 * u;
        y = p.y + p.ny * life * 27 * u + life * life * 9 * u;
        turn = life * 5 * (i % 2 ? 1 : -1);
      } else {
        const a = s * (0.5 + at(air, i + 40)) * (i % 2 ? 1 : -1) + i * 1.7;
        x = cx + Math.cos(a) * r.width * (0.56 + at(air, i + 80) * 0.22) + Math.sin(s * 3 + i) * 4 * u;
        y = cy + Math.sin(a * 1.3) * r.height * (0.5 + at(air, i + 60) * 0.12);
        turn = Math.sin(s * 3 + i) * 0.4;
      }
      c.save();
      c.globalAlpha = Math.min(1, Math.sin(life * Math.PI) * 1.8);
      c.translate(x, y);
      c.rotate(turn);
      draw(c, size * (0.6 + at(air, i + 120) * 0.8) * u, i, look, s);
      c.restore();
    }
  };
}

const flat = (c: C, size: number, paint: () => void): void => sprite(c, 0, 0, size, 0, paint);

export const BITS = {
  ember: (c, z, i, { ra }) => {
    shine(c, 0, 0, z * 1.6, ra, 0.8);
    disc(c, 0, 0, z * 0.3, i % 3 ? '#fff0c0' : '#ffffff');
  },
  spark: (c, z, _i, { ra }) => {
    streak(c, 0, z * 1.6, 0, -z * 0.6, z * 0.55, ra, 1);
    disc(c, 0, -z * 0.6, z * 0.25, '#ffffff');
  },
  glitter: (c, z, i, { a, b }, s) => glint(c, 0, 0, z * (0.6 + 0.6 * Math.abs(Math.sin(s * 5 + i))), i % 2 ? hexRgb(a) : hexRgb(b)),
  star: (c, z, i, { a, b }) => star(c, 0, 0, z, i % 2 ? a : b, '#ffffff', 5, 0.45),
  snow: (c, z) => {
    for (let k = 0; k < 3; k++) {
      c.rotate(T / 6);
      lines(c, '#f0fbff', z * 0.16, [-z, 0, z, 0], [z * 0.45, -z * 0.3, z * 0.7, 0, z * 0.45, z * 0.3], [-z * 0.45, -z * 0.3, -z * 0.7, 0, -z * 0.45, z * 0.3]);
    }
  },
  leaf: (c, z, i, { a, b, d }) => {
    poly(c, [-z, 0, -z * 0.3, -z * 0.6, z, 0, -z * 0.3, z * 0.6], i % 2 ? a : b, d, z * 0.12);
    lines(c, d, z * 0.1, [-z, 0, z * 0.8, 0]);
  },
  petal: (c, z, i) => oval(c, 0, 0, z, z * 0.55, i % 3 ? '#ffb8cc' : '#ffffff', '#c85a80', z * 0.08),
  feather: (c, z, i, { a }) => {
    poly(c, [-z, 0, -z * 0.3, -z * 0.45, z * 0.7, -z * 0.3, z, 0, z * 0.5, z * 0.35, -z * 0.4, z * 0.4], i % 3 ? a : '#ffffff', 'rgba(0,0,0,0.6)', z * 0.1);
    lines(c, 'rgba(0,0,0,0.45)', z * 0.09, [-z * 1.3, 0, z * 0.8, 0]);
  },
  confetti: (c, z, i, { a, b }, s) => {
    c.scale(1, Math.sin(s * 8 + i) || 0.1);
    poly(c, [-z * 0.8, -z * 0.4, z * 0.8, -z * 0.4, z * 0.8, z * 0.4, -z * 0.8, z * 0.4], [a, b, '#ffffff'][i % 3]!);
  },
  bubble: (c, z, _i, { ra }) => {
    disc(c, 0, 0, z, `rgba(${ra},0.22)`, '#e8fbff', z * 0.14);
    disc(c, -z * 0.35, -z * 0.35, z * 0.22, '#ffffff');
  },
  shard: (c, z) => flat(c, z * 2.2, () => art.iceShard(c)),
  bat: (c, z, i, { d, a }, s) => {
    const flap = Math.sin(s * 16 + i) * z * 0.5;
    poly(c, [0, 0, -z * 0.8, -flap - z * 0.3, -z * 1.6, -flap, -z, z * 0.3, -z * 0.5, z * 0.1, 0, z * 0.5, z * 0.5, z * 0.1, z, z * 0.3, z * 1.6, -flap, z * 0.8, -flap - z * 0.3], d, a, z * 0.1);
  },
  ash: (c, z, i) => poly(c, [-z * 0.5, -z * 0.2, z * 0.3, -z * 0.5, z * 0.5, z * 0.3, -z * 0.2, z * 0.4], i % 4 ? '#3a3440' : '#ff8a2a'),
  rune: (c, z, i, { a, ra }) => {
    shine(c, 0, 0, z * 1.5, ra, 0.45);
    const cuts = [[-0.5, -0.8, -0.1, 0.8], [0, -0.9, 0, 0.9], [-0.6, 0, 0.6, -0.5], [0.1, -0.8, 0.7, 0.6], [-0.7, 0.6, 0.7, 0.6]];
    for (let k = 0; k < 3; k++) {
      const [x0, y0, x1, y1] = cuts[(i + k * 2) % cuts.length]!;
      lines(c, a, z * 0.26, [x0! * z, y0! * z, x1! * z, y1! * z]);
    }
  },
  soul: (c, z, _i, { ra, rb }) => {
    for (let k = 3; k >= 0; k--) disc(c, Math.sin(k) * z * 0.3, k * z * 0.6, z * (0.8 - k * 0.15), radial(c, Math.sin(k) * z * 0.3, k * z * 0.6, z * (0.8 - k * 0.15) + 0.1, [[0, `rgba(${k ? rb : ra},0.9)`], [1, `rgba(${rb},0)`]]));
  },
  ball: (c, z) => flat(c, z * 2, () => art.basketball(c)),
  coin: (c, z, i, _l, s) => {
    c.scale(Math.abs(Math.sin(s * 3 + i)) * 0.85 + 0.15, 1);
    disc(c, 0, 0, z, radial(c, -z * 0.3, -z * 0.3, z * 1.6, [[0, '#fff0b0'], [1, '#c8901a']]), '#6a4a00', z * 0.14);
    star(c, 0, 0, z * 0.55, '#8a6200');
  },
  note: (c, z, i, { a }) => {
    disc(c, -z * 0.3, z * 0.5, z * 0.38, a, '#10101a', z * 0.1);
    lines(c, a, z * 0.2, [z * 0.05, z * 0.45, z * 0.05, -z * 0.7, z * 0.6, i % 2 ? -z * 0.45 : -z * 0.25]);
  },
  heart: (c, z, _i, { a, d }) => {
    c.beginPath();
    c.moveTo(0, z * 0.8);
    c.bezierCurveTo(-z * 1.3, 0, -z * 0.8, -z, 0, -z * 0.35);
    c.bezierCurveTo(z * 0.8, -z, z * 1.3, 0, 0, z * 0.8);
    c.fillStyle = a;
    c.fill();
    c.strokeStyle = d;
    c.lineWidth = z * 0.12;
    c.stroke();
  },
  firefly: (c, z, i, { ra }, s) => {
    const on = Math.max(0.15, Math.sin(s * 3 + i * 2));
    shine(c, 0, 0, z * 2.2 * on, ra, on);
    disc(c, 0, 0, z * 0.3, '#fbffd0');
  },
} satisfies Record<string, Draw>;

/** "#rrggbb" as r,g,b. */
export function hexRgb(hex: string): string {
  const v = parseInt(hex.slice(1, 7), 16);
  return Number.isFinite(v) ? `${v >> 16},${(v >> 8) & 255},${v & 255}` : '255,255,255';
}

// ---- set pieces --------------------------------------------------------------------------------

/** A great pair of wings behind the card, beating. */
export function wings(kind: 'dragon' | 'feather' | 'light' | 'flame' | 'bone'): Layer {
  return ({ c, r, u, s }, { a, b, d, ra }) => {
    const beat = Math.sin(s * 2.2) * 0.13;
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side < 0 ? r.x + 8 * u : r.x + r.width - 8 * u, r.y + r.height * 0.34);
      c.scale(side * u, u);
      c.rotate(-beat);
      if (kind === 'dragon' || kind === 'bone') {
        const skin = c.createLinearGradient(0, -40, 46, 40);
        skin.addColorStop(0, kind === 'bone' ? 'rgba(20,16,24,0.55)' : b);
        skin.addColorStop(1, kind === 'bone' ? 'rgba(20,16,24,0.2)' : d);
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(12, -44, 38, -52);
        c.quadraticCurveTo(34, -24, 44, -12);
        c.quadraticCurveTo(30, -12, 34, 8);
        c.quadraticCurveTo(22, 2, 24, 24);
        c.quadraticCurveTo(14, 14, 10, 34);
        c.quadraticCurveTo(6, 18, 0, 20);
        c.closePath();
        c.fillStyle = skin;
        c.fill();
        const bone = kind === 'bone' ? '#ece4d0' : a;
        lines(c, bone, 3, [0, 4, 14, -30, 38, -52]);
        lines(c, bone, 1.8, [14, -30, 44, -12], [12, -22, 34, 8], [10, -14, 24, 24], [6, -6, 10, 34]);
        for (const [x, y] of [[38, -52], [44, -12], [34, 8], [24, 24]] as const) disc(c, x, y, 2, bone);
      } else {
        lit(c, () => {
          for (let row = 0; row < 3; row++) {
            for (let i = 0; i < 8; i++) {
              const spread = -1.15 + i * 0.29 + beat * (i * 0.25);
              const long = (kind === 'flame' ? 46 + Math.sin(s * 9 + i * 2) * 8 : 48) * (1 - row * 0.24) * (1 - Math.abs(i - 2) * 0.055);
              const x = Math.cos(spread) * long;
              const y = Math.sin(spread) * long;
              const fill = c.createLinearGradient(0, 0, x, y);
              fill.addColorStop(0, `rgba(${ra},${kind === 'light' ? 0.5 : 0.8})`);
              fill.addColorStop(1, `rgba(${ra},0)`);
              poly(c, [0, 0, x * 0.55 - y * 0.13, y * 0.55 + x * 0.13, x, y, x * 0.6 + y * 0.09, y * 0.6 - x * 0.09], kind === 'feather' && row === 2 ? 'rgba(255,255,255,0.55)' : fill);
              lines(c, row === 2 ? 'rgba(255,255,255,0.8)' : a, 0.7, [0, 0, x * 0.86, y * 0.86]);
            }
          }
        });
      }
      c.restore();
    }
  };
}

/** Things circling the card in a tilted ring. */
export function orbit(draw: (c: C, i: number, look: Look, s: number) => void, size: number, n = 4, speed = 0.75): Layer {
  return ({ c, r, cx, cy, u, s }, look) => {
    const count = n + (look.tier >= 6 ? 1 : 0) + (look.tier >= 8 ? 1 : 0);
    c.strokeStyle = `rgba(${look.ra},0.3)`;
    c.lineWidth = 1.2 * u;
    c.beginPath();
    c.ellipse(cx, cy, r.width * 0.72, r.height * 0.36, -0.28, 0, T);
    c.stroke();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * T + s * speed;
      const x = cx + Math.cos(a) * r.width * 0.72 * Math.cos(-0.28) - Math.sin(a) * r.height * 0.36 * Math.sin(-0.28);
      const y = cy + Math.cos(a) * r.width * 0.72 * Math.sin(-0.28) + Math.sin(a) * r.height * 0.36 * Math.cos(-0.28);
      const near = 1 + Math.sin(a) * 0.18;
      for (let k = 3; k >= 1; k--) {
        const t = a - k * 0.12;
        shine(c, cx + Math.cos(t) * r.width * 0.72 * Math.cos(-0.28) - Math.sin(t) * r.height * 0.36 * Math.sin(-0.28), cy + Math.cos(t) * r.width * 0.72 * Math.sin(-0.28) + Math.sin(t) * r.height * 0.36 * Math.cos(-0.28), size * u * 0.5, look.ra, 0.5 - k * 0.13);
      }
      sprite(c, x, y, size * u * near * 1.4, 0, () => draw(c, i, look, s));
    }
  };
}

/** A circle turning on the floor under the card. */
export function floor(kind: 'runes' | 'court' | 'stars' | 'gear'): Layer {
  return ({ c, r, cx, u, s }, { a, b, ra, d }) => {
    c.save();
    c.translate(cx, r.y + r.height + 3 * u);
    c.scale(1, 0.3);
    disc(c, 0, 0, 82 * u, radial(c, 0, 0, 82 * u, [[0, `rgba(${ra},0.55)`], [0.75, `rgba(${ra},0.2)`], [1, `rgba(${ra},0)`]]));
    if (kind === 'court') {
      disc(c, 0, 0, 70 * u, 'rgba(176,108,46,0.85)', '#ffffff', 2.4 * u);
      for (let i = -5; i <= 5; i++) lines(c, 'rgba(70,34,6,0.5)', u, [i * 12 * u, -60 * u, i * 12 * u, 60 * u]);
      c.strokeStyle = a;
      c.lineWidth = 3 * u;
      for (const k of [22, 52]) {
        c.beginPath();
        c.arc(0, 0, k * u, 0, T);
        c.stroke();
      }
      lines(c, '#ffffff', 2 * u, [-70 * u, 0, 70 * u, 0]);
    } else {
      c.rotate(s * 0.5);
      c.strokeStyle = a;
      for (const [k, w] of [[74, 3], [62, 1.4], [40, 2]] as const) {
        c.lineWidth = w * u;
        c.beginPath();
        c.arc(0, 0, k * u, 0, T);
        c.stroke();
      }
      const n = kind === 'stars' ? 13 : 12;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * T;
        const x = Math.cos(t) * 68 * u;
        const y = Math.sin(t) * 68 * u;
        if (kind === 'stars') star(c, x, y, 7 * u, '#ffffff', b);
        else if (kind === 'gear') poly(c, [Math.cos(t - 0.1) * 74 * u, Math.sin(t - 0.1) * 74 * u, Math.cos(t - 0.07) * 88 * u, Math.sin(t - 0.07) * 88 * u, Math.cos(t + 0.07) * 88 * u, Math.sin(t + 0.07) * 88 * u, Math.cos(t + 0.1) * 74 * u, Math.sin(t + 0.1) * 74 * u], b, d, u);
        else lines(c, b, 2 * u, [x - 4 * u, y - 5 * u, x + 3 * u, y + 5 * u, x + 4 * u, y - 4 * u, x - 3 * u, y + 1 * u]);
      }
      const pts: number[] = [];
      for (let i = 0; i <= 5; i++) pts.push(Math.cos((i * 2 * T) / 5) * 40 * u, Math.sin((i * 2 * T) / 5) * 40 * u);
      lines(c, `rgba(${ra},0.9)`, 1.6 * u, pts);
    }
    c.restore();
  };
}

/** Something hung above the card, crowning it. */
export function crest(draw: (c: C, look: Look, s: number) => void, size: number): Layer {
  return ({ c, r, cx, u, s }, look) => {
    const y = r.y - 16 * u + Math.sin(s * 2) * 2 * u;
    lit(c, () => {
      for (let i = 0; i < 11; i++) {
        const t = -Math.PI + (i / 10) * Math.PI + Math.sin(s + i) * 0.04;
        poly(c, [cx, y, cx + Math.cos(t - 0.07) * 56 * u, y + Math.sin(t - 0.07) * 34 * u, cx + Math.cos(t + 0.07) * 56 * u, y + Math.sin(t + 0.07) * 34 * u], `rgba(${look.ra},${0.2 + 0.1 * Math.sin(s * 3 + i)})`);
      }
    });
    shine(c, cx, y, size * u, look.ra, 0.6);
    sprite(c, cx, y, size * u * 1.3, 0, () => draw(c, look, s));
  };
}

/** Rays of light turning behind the card. */
export const rays: Layer = ({ c, r, cx, cy, s }, { ra, rb }) => {
  lit(c, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * T + s * (i % 2 ? 0.22 : -0.14);
      const long = r.height * (0.66 + 0.14 * Math.sin(s * 2 + i * 1.9));
      poly(c, [cx, cy, cx + Math.cos(a - 0.07) * long, cy + Math.sin(a - 0.07) * long, cx + Math.cos(a + 0.07) * long, cy + Math.sin(a + 0.07) * long], radial(c, cx, cy, long + 0.1, [[0, `rgba(${i % 2 ? ra : rb},0.75)`], [1, `rgba(${i % 2 ? ra : rb},0)`]]) as unknown as string);
    }
  });
};

/** Rings of force travelling out from the edge. */
export const pulse: Layer = ({ c, r, u, s }, { ra, rb }) => {
  lit(c, () => {
    for (let i = 0; i < 3; i++) {
      const k = frac(i / 3 + s * 0.55);
      c.strokeStyle = `rgba(${i % 2 ? rb : ra},${(1 - k) * 0.95})`;
      c.lineWidth = (5 - 4 * k) * u;
      const out = k * 27 * u;
      const x = r.x - out;
      const y = r.y - out;
      const w = r.width + out * 2;
      const h = r.height + out * 2;
      const round = 8 * u + out;
      c.beginPath();
      c.moveTo(x + round, y);
      c.arcTo(x + w, y, x + w, y + h, round);
      c.arcTo(x + w, y + h, x, y + h, round);
      c.arcTo(x, y + h, x, y, round);
      c.arcTo(x, y, x + w, y, round);
      c.closePath();
      c.stroke();
    }
  });
};

/** The very best shed every colour. */
export const prism: Layer = ({ c, r, u, s }) => {
  lit(c, () => {
    for (let i = 0; i < 40; i++) {
      const p = edge(r, i / 40 + s * 0.03);
      const out = (10 + Math.sin(s * 4 + i * 1.3) * 7) * u;
      c.strokeStyle = `hsla(${(i * 9 + s * 80) % 360},95%,66%,0.6)`;
      c.lineWidth = 3 * u;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x + p.nx * out, p.y + p.ny * out);
      c.stroke();
    }
  });
};
