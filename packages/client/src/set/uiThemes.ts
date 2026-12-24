// The UI themes: each rewrites the app's colours and paints a backdrop, from crayon scribbles to a
// moving scene. All are dark, because parts of the app assume light text.
import { panelTexture, textureOf, type Emblem, type Material } from '../store/content/themeSkin.js';
import type { Rarity } from '../cosmetics/types.js';
import { R } from './icon.js';
import { QUALITY } from './names.js';
import { SLOTS_OF_ONE_TYPE, type SetTheme, type Slot } from './spec.js';

export interface Theme {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  flavour: SetTheme;
  tokens: Record<string, string>;
  /** A CSS background painted behind the whole app. */
  backdrop: string;
}

const hsl = (h: number, s: number, l: number): string => `hsl(${h} ${s}% ${l}%)`;

/** Hue of the surfaces, saturation, and the two accents; ten a theme. */
type Paint = readonly [number, number, string, string];
const PAINTS: Record<SetTheme, readonly Paint[]> = {
  hoops: [[26, 45, '#ff8a2a', '#f5d27a'], [213, 60, '#3fa9ff', '#ff6a3d'], [270, 50, '#ffc93c', '#b77bff'], [355, 35, '#ff3b47', '#ffffff'], [145, 45, '#3ddc84', '#e8d9a0'], [232, 30, '#8f9bff', '#56d4ff'], [42, 40, '#ffd35a', '#fff0b8'], [220, 8, '#f5f5f5', '#ffb020'], [320, 45, '#ff66c4', '#56d4ff'], [190, 50, '#2ee6d6', '#ffd23f']],
  scrolls: [[30, 30, '#d8b45a', '#8fc0e8'], [215, 30, '#e8c15a', '#c8102e'], [200, 50, '#7ad0ff', '#e8f4ff'], [20, 35, '#ffb04a', '#8fc77a'], [35, 45, '#c9a227', '#7a9a8a'], [205, 40, '#a8e0ff', '#a86cff'], [100, 25, '#a5d65a', '#ffd45e'], [180, 45, '#5ee7d0', '#c9a227'], [340, 30, '#ff6a5a', '#ffd27a'], [260, 35, '#c8b0ff', '#ffd23f']],
  usa: [[220, 55, '#ff4a5a', '#ffffff'], [240, 35, '#ffd23f', '#ff7a2a'], [18, 45, '#ff8a4a', '#8fd0ff'], [8, 30, '#f2d9a8', '#4a9dff'], [205, 45, '#a8e8ff', '#ffffff'], [130, 30, '#8fe06a', '#ffcf3d'], [222, 40, '#e8c15a', '#c41e32'], [285, 40, '#c07bff', '#3ddc84'], [330, 40, '#ff3db8', '#ffd23f'], [225, 30, '#f4f6ff', '#e3233b']],
  magic: [[215, 35, '#8fd0ff', '#f8e7a0'], [285, 40, '#c07bff', '#4fd66a'], [205, 60, '#3fa9ff', '#7affe0'], [8, 45, '#ff5a3a', '#ffb04a'], [125, 35, '#4fd66a', '#c8f08a'], [45, 30, '#f8e7a0', '#ffffff'], [160, 20, '#a8ff6a', '#d8d0c0'], [175, 45, '#2ee6d6', '#ff8a4a'], [255, 45, '#ff6ad0', '#ffd35a'], [250, 50, '#9d8bff', '#5ee7ff']],
};
const LOOKS: Record<SetTheme, { materials: readonly Material[]; emblems: readonly Emblem[]; font: string }> = {
  hoops: { materials: ['planks', 'leather', 'mesh', 'asphalt', 'stripes'], emblems: ['ball', 'crown', 'flame', 'star', 'ball'], font: "'Bahnschrift', 'Arial Narrow', system-ui, sans-serif" },
  scrolls: { materials: ['stone', 'knotwork', 'scales', 'ice', 'parchment'], emblems: ['dragon', 'helm', 'peak', 'moon', 'gear'], font: "Georgia, 'Times New Roman', serif" },
  usa: { materials: ['stripes', 'stars', 'planks', 'metal', 'parchment'], emblems: ['eagle', 'bell', 'star', 'peak', 'flame'], font: "'Bahnschrift', 'Arial Narrow', system-ui, sans-serif" },
  magic: { materials: ['arcane', 'parchment', 'waves', 'leaves', 'circuit'], emblems: ['crystal', 'skull', 'moon', 'leaf', 'flame'], font: "Georgia, 'Times New Roman', serif" },
};
/** Little shapes in a -10..10 box that each theme scatters about. */
const SHAPES: Record<SetTheme, readonly string[]> = {
  hoops: ['M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M-9 0H9M0 -9V9', 'M-8 -10H8L5 8H-5zM-5 8V10H5V8'],
  scrolls: ['M0 -10L4 -2L10 0L3 2L0 10L-3 2L-10 0L-4 -2z', 'M-8 6C-8 -10 8 -10 8 6L3 2H-3zM-8 -2L-10 -10M8 -2L10 -10'],
  usa: ['M0 -10L2.9 -3.2L10 -3L4.4 2L6.2 9L0 5L-6.2 9L-4.4 2L-10 -3L-2.9 -3.2z', 'M-6 -8H6L8 6H-8zM0 6V10'],
  magic: ['M0 -10L7 0L0 10L-7 0z', 'M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M0 -9L8 5H-8z'],
};

const url = (w: number, h: number, body: string): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}")`;
const soft = (color: string, percent: number): string => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

/** The scattered shapes, placed the same way every time for one seed. */
function scatter(shape: string, count: number, w: number, h: number, seed: number, style: string, size: number): string {
  return Array.from({ length: count }, (_, i) => `<path d="${shape}" transform="translate(${Math.round(R(seed + i) * w)} ${Math.round(R(seed + i + 90) * h)}) rotate(${Math.round(R(seed + i + 180) * 360)}) scale(${(size * (0.6 + R(seed + i + 270))).toFixed(2)})" ${style}/>`).join('');
}

function backdrop(slot: Slot, i: number, accent: string, second: string): string {
  const theme = slot.theme.id;
  const shapes = SHAPES[theme];
  const shape = shapes[i % 2]!;
  const other = shapes[(i + 1) % 2]!;
  const look = LOOKS[theme];
  const style = { material: look.materials[i % 5]!, emblem: look.emblems[(i + slot.tier) % 5]! };
  const seed = i * 23 + slot.tier * 57 + theme.length;
  const stroke = (color: string, width: number, opacity: number): string => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"`;
  switch (slot.tier) {
    case 0: {
      const wobble = `<filter id="w"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed % 40}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="14"/></filter>`;
      const scribbles = Array.from({ length: 7 }, (_, n) => `M${20 + ((n * 97 + seed) % 300)} ${30 + ((n * 61 + seed) % 260)}q20 -26 34 0t34 0t30 -6`).join('');
      return url(380, 340, `${wobble}<g filter="url(#w)">${scatter(shape, 6, 380, 340, seed, stroke(accent, 1.6, 0.55), 2.4)}${scatter(other, 4, 380, 340, seed + 7, stroke(second, 1.6, 0.5), 2)}<path d="${scribbles}" ${stroke(second, 4, 0.25)}/></g>`);
    }
    case 1: {
      const rules = Array.from({ length: 12 }, (_, n) => `M0 ${n * 30 + 15}H360`).join('');
      return `${url(360, 360, `${scatter(shape, 7, 360, 360, seed, stroke('#cfe0ff', 1, 0.4), 1.8)}${scatter(other, 5, 360, 360, seed + 3, stroke(accent, 0.8, 0.5), 1.4)}<path d="${rules}" ${stroke('#6a8ac8', 1, 0.3)}/><path d="M34 0V360" ${stroke('#e2707a', 1.4, 0.35)}/>`)}`;
    }
    case 2:
      return `${textureOf(style, accent, second)}, radial-gradient(ellipse at 15% 0%, ${soft(accent, 24)}, transparent 55%), radial-gradient(ellipse at 90% 100%, ${soft(second, 22)}, transparent 55%)`;
    case 3: {
      const px = 8;
      const blocks = Array.from({ length: 90 }, (_, n) => `<rect x="${Math.floor(R(seed + n) * 50) * px}" y="${Math.floor(R(seed + n + 99) * 34) * px}" width="${px}" height="${px}" fill="${n % 3 ? accent : second}" opacity="${n % 5 ? 0.35 : 0.8}"/>`).join('');
      const hills = Array.from({ length: 50 }, (_, n) => `<rect x="${n * px}" y="${270 - Math.floor(R(seed + n + 5) * 9) * px}" width="${px}" height="200" fill="${accent}" opacity="0.14"/>`).join('');
      return `${url(400, 340, `<g shape-rendering="crispEdges">${blocks}${hills}</g>`)}, repeating-linear-gradient(0deg, ${soft(accent, 6)} 0 2px, transparent 2px 6px), linear-gradient(${soft(second, 18)}, transparent 70%)`;
    }
    case 4:
      return `${textureOf(style, accent, second)}, repeating-conic-gradient(from ${i * 11}deg at 50% -12%, ${soft(accent, 13)} 0deg 5deg, transparent 5deg 15deg), radial-gradient(ellipse at 12% 8%, ${soft(accent, 40)}, transparent 45%), radial-gradient(ellipse at 90% 92%, ${soft(second, 40)}, transparent 48%), radial-gradient(ellipse at 50% 45%, transparent 50%, rgb(0 0 0 / 55%))`;
    default: {
      // Moving: turning rays, a pulsing horizon, shapes and sparks rising.
      const rays = Array.from({ length: 18 }, (_, n) => `<path d="M800 120L760 1300L840 1300z" fill="${n % 2 ? accent : second}" opacity="0.1" transform="rotate(${n * 20} 800 120)"/>`).join('');
      const turning = `<g>${rays}<animateTransform attributeName="transform" type="rotate" from="0 800 120" to="360 800 120" dur="80s" repeatCount="indefinite"/></g>`;
      const rising = Array.from({ length: 34 }, (_, n) => {
        const x = Math.round(R(seed + n) * 1600);
        const time = (9 + R(seed + n + 40) * 14).toFixed(1);
        return `<g transform="translate(${x} 1000)"><path d="${n % 2 ? shape : other}" fill="${n % 3 ? accent : second}" opacity="0.55" transform="scale(${(0.6 + R(seed + n + 70) * 2.2).toFixed(2)})"/><animateTransform attributeName="transform" type="translate" from="${x} 960" to="${x + Math.round((R(seed + n + 9) - 0.5) * 240)} -60" dur="${time}s" begin="-${(R(seed + n + 11) * 20).toFixed(1)}s" repeatCount="indefinite"/></g>`;
      }).join('');
      const land = Array.from({ length: 26 }, (_, n) => {
        const h = 60 + R(seed + n + 30) * 190;
        const x = n * 64;
        return theme === 'scrolls' ? `M${x - 60} 900L${x + 32} ${900 - h}L${x + 124} 900z` : theme === 'magic' ? `M${x} 900L${x + 16} ${900 - h}L${x + 30} ${860 - h}L${x + 44} ${900 - h}L${x + 60} 900z` : `M${x} 900V${900 - h}H${x + 52}V900z`;
      }).join('');
      const horizon = `<radialGradient id="h" cx="50%" cy="100%" r="65%"><stop offset="0" stop-color="${accent}" stop-opacity="0.75"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient><rect width="1600" height="900" fill="url(#h)"><animate attributeName="opacity" values="0.55;1;0.55" dur="5s" repeatCount="indefinite"/></rect>`;
      return `${url(1600, 900, `${turning}${horizon}<path d="${land}" fill="#000000" opacity="0.62"/><path d="${land}" fill="none" stroke="${second}" stroke-width="2" opacity="0.5"/>${rising}`).replace('")', '")')} center / cover no-repeat, ${textureOf(style, accent, second)}, radial-gradient(ellipse at 50% 0%, ${soft(second, 36)}, transparent 55%)`;
    }
  }
}

const ADJECTIVES: readonly (readonly string[])[] = [['Crayon', 'Scribbled', 'Finger-Painted'], ['Notebook', 'Sketched'], ['Studio'], ['Arcade'], ['Golden'], ['Living']];

export const THEMES: readonly Theme[] = SLOTS_OF_ONE_TYPE.map((slot) => {
  const i = slot.n % 10;
  const [h, s, accent, second] = PAINTS[slot.theme.id][(i + slot.tier * 3 + Math.floor(slot.n / 10)) % 10]!;
  const look = LOOKS[slot.theme.id];
  const words = ADJECTIVES[slot.tier]!;
  const l = 7;
  const radius = [16, 4, 8, 0, 10, 14][slot.tier]!;
  const style = { material: look.materials[i % 5]!, emblem: look.emblems[i % 5]! };
  const font = slot.tier === 0 ? "'Comic Sans MS', 'Comic Neue', cursive" : slot.tier === 1 ? "'Segoe Print', 'Comic Sans MS', cursive" : slot.tier === 3 ? "'Cascadia Code', Consolas, monospace" : look.font;
  return {
    id: `theme-${slot.theme.id}-${slot.tier}-${slot.n}`,
    name: `${words[Math.floor(slot.n / 10) % words.length]} ${slot.theme.places[i]}`,
    rarity: slot.rarity,
    blurb: QUALITY[slot.tier]!,
    flavour: slot.theme.id,
    backdrop: backdrop(slot, slot.n, accent, second),
    tokens: {
      '--pt-bg': hsl(h, s, l),
      '--pt-felt': hsl(h, s, l + 3),
      '--pt-surface': hsl(h, s, l + 6),
      '--pt-surface-2': hsl(h, s, l + 11),
      '--pt-surface-3': hsl(h, s, l + 16),
      '--pt-border': slot.tier >= 4 ? soft(accent, 55) : hsl(h, s, l + 24),
      '--pt-text': hsl(h, Math.min(s, 40), 94),
      '--pt-text-dim': hsl(h, Math.min(s, 28), 70),
      '--pt-accent': accent,
      '--pt-accent-2': second,
      '--pt-accent-ink': hsl(h, s, 6),
      '--pt-radius': `${radius}px`,
      '--pt-radius-sm': `${Math.round(radius * 0.65)}px`,
      '--pt-font': font,
      '--pt-texture': panelTexture(style, accent, second),
    },
  };
});
