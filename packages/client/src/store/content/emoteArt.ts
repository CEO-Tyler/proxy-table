// The parts the match emotes are drawn from: shaded shapes, faces, hands, clothes and props.
// Everything sits in a 120 x 120 box with the face centred on (60, 58).

export const INK = '#171019';

const n = (v: number): number => Math.round(v * 10) / 10;

// ---- shapes ------------------------------------------------------------------------------------
export const path = (d: string, fill = 'none', stroke = INK, width = 2.6, extra = ''): string => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
export const soft = (d: string, fill: string, opacity = 1): string => `<path d="${d}" fill="${fill}" stroke="none" opacity="${opacity}"/>`;
export const circle = (x: number, y: number, r: number, fill: string, stroke = INK, width = 2.6): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, stroke = INK, width = 2.6, turn = 0): string => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"${turn ? ` transform="rotate(${turn} ${n(x)} ${n(y)})"` : ''}/>`;
export const group = (cls: string, inner: string): string => `<g class="${cls}">${inner}</g>`;
export const place = (x: number, y: number, scale: number, turn: number, inner: string): string => `<g transform="translate(${n(x)} ${n(y)}) rotate(${turn}) scale(${scale})">${inner}</g>`;
export const mirror = (inner: string): string => `<g transform="matrix(-1 0 0 1 120 0)">${inner}</g>`;
export const word = (value: string, x: number, y: number, size: number, fill: string): string =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" font-family="Arial Black, Impact, sans-serif" text-anchor="middle" fill="${fill}" stroke="${INK}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${value}</text>`;
export const star = (x: number, y: number, r: number, fill: string, stroke = INK, width = 2, points = 5, inner = 0.45): string => {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const far = i % 2 ? r * inner : r;
    d += `${i ? 'L' : 'M'}${n(x + Math.cos(a) * far)} ${n(y + Math.sin(a) * far)}`;
  }
  return path(`${d}z`, fill, stroke, width);
};
export const heart = (x: number, y: number, r: number, fill = '#ff3b6b'): string => path(`M${x} ${y + r}C${x - r * 1.7} ${y - r * 0.2} ${x - r * 0.8} ${y - r * 1.3} ${x} ${y - r * 0.4}C${x + r * 0.8} ${y - r * 1.3} ${x + r * 1.7} ${y - r * 0.2} ${x} ${y + r}z`, fill, INK, 2);

// ---- shading -----------------------------------------------------------------------------------
const channel = (hex: string, i: number): number => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
/** `hex` moved toward white (amount > 0) or black (amount < 0). */
export function tone(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const k = Math.abs(amount);
  return `#${[0, 1, 2].map((i) => Math.round(channel(hex, i) * (1 - k) + target * k).toString(16).padStart(2, '0')).join('')}`;
}

/** One drawing's gradients. Ids carry the emote's own name so two on a page never share. */
export class Paints {
  private defs: string[] = [];
  private made = new Map<string, string>();
  constructor(private readonly key: string) {}
  /** A ball of colour: lit from the upper left, darker at the rim. */
  ball(hex: string): string {
    return this.add(`b${hex}`, (id) => `<radialGradient id="${id}" cx="0.36" cy="0.3" r="0.85"><stop offset="0" stop-color="${tone(hex, 0.38)}"/><stop offset="0.45" stop-color="${hex}"/><stop offset="1" stop-color="${tone(hex, -0.38)}"/></radialGradient>`);
  }
  /** A top-to-bottom fall of light. */
  fall(hex: string): string {
    return this.add(`f${hex}`, (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tone(hex, 0.28)}"/><stop offset="0.5" stop-color="${hex}"/><stop offset="1" stop-color="${tone(hex, -0.42)}"/></linearGradient>`);
  }
  /** Polished metal. */
  metal(hex: string): string {
    return this.add(`m${hex}`, (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${tone(hex, 0.6)}"/><stop offset="0.35" stop-color="${hex}"/><stop offset="0.55" stop-color="${tone(hex, -0.35)}"/><stop offset="0.75" stop-color="${tone(hex, 0.3)}"/><stop offset="1" stop-color="${tone(hex, -0.45)}"/></linearGradient>`);
  }
  private add(key: string, make: (id: string) => string): string {
    let id = this.made.get(key);
    if (!id) {
      id = `${this.key}-${this.made.size}`;
      this.made.set(key, id);
      this.defs.push(make(id));
    }
    return `url(#${id})`;
  }
  toString(): string {
    return `<defs>${this.defs.join('')}</defs>`;
  }
}

// ---- heads -------------------------------------------------------------------------------------
export const HEADS = {
  round: 'M60 22C86 22 96 40 95 60C94 84 78 98 60 98C42 98 26 84 25 60C24 40 34 22 60 22z',
  wide: 'M60 28C92 28 106 44 104 66C102 88 82 96 60 96C38 96 18 88 16 66C14 44 28 28 60 28z',
  tall: 'M60 14C82 14 90 34 90 58C90 86 76 104 60 104C44 104 30 86 30 58C30 34 38 14 60 14z',
  jaw: 'M60 22C84 22 94 36 93 56L90 80L76 100H44L30 80L27 56C26 36 36 22 60 22z',
  chin: 'M60 20C84 20 94 38 92 58C90 76 74 96 60 108C46 96 30 76 28 58C26 38 36 20 60 20z',
  soft: 'M60 24C84 24 94 40 94 58C106 82 88 100 60 100C32 100 14 82 26 58C26 40 36 24 60 24z',
} as const;

/** A head: shaded fill, a shadow down one side, a gleam and the ink line. */
export function head(p: Paints, shape: keyof typeof HEADS, skin: string): string {
  return path(HEADS[shape], p.ball(skin), INK, 3) + soft('M82 34C96 54 92 82 68 95C82 80 88 58 82 34z', tone(skin, -0.45), 0.35) + soft('M38 36C44 28 54 26 62 28C52 30 44 36 40 46C36 46 35 40 38 36z', '#ffffff', 0.45);
}
export const nose = (skin: string, big = 1): string => path(`M${60 - 4 * big} ${70}q${4 * big} ${5 * big} ${8 * big} 0`, 'none', tone(skin, -0.5), 2.4) + soft(`M58 ${64}q2 -3 4 0q-2 3 -4 0z`, '#ffffff', 0.35);
export const blush = (): string => oval(36, 72, 7, 4, '#ff5a7a', 'none', 0).replace('fill=', 'opacity="0.4" fill=') + oval(84, 72, 7, 4, '#ff5a7a', 'none', 0).replace('fill=', 'opacity="0.4" fill=');
export const freckles = (skin: string): string => [[36, 70], [42, 73], [37, 76], [84, 70], [78, 73], [83, 76]].map(([x, y]) => circle(x!, y!, 1.2, tone(skin, -0.35), 'none', 0)).join('');
export const humanEars = (p: Paints, skin: string): string => [27, 93].map((x) => oval(x, 62, 7, 10, p.ball(skin)) + path(`M${x - 2} 58q5 2 1 9`, 'none', tone(skin, -0.4), 2)).join('');

// ---- eyes and brows ----------------------------------------------------------------------------
const LEFT = 45;
const RIGHT = 75;
const Y = 58;
/** A full eye: white, iris, pupil and two glints, with a lid line over it. */
function orb(x: number, iris: string, r = 9, pupil = 3.2, lid = 0): string {
  return oval(x, Y, r, r * 1.1, '#ffffff', INK, 2.4) + circle(x + (x < 60 ? 1 : -1), Y + 1.2, r * 0.6, iris, 'none', 0) + circle(x + (x < 60 ? 1 : -1), Y + 1.6, pupil, INK, 'none', 0) + circle(x - 1.6, Y - 2.6, r * 0.24, '#ffffff', 'none', 0) + circle(x + 2.6, Y + 3.4, r * 0.11, '#ffffff', 'none', 0) + (lid ? path(`M${x - r} ${Y - r * 1.1 + lid}H${x + r}`, 'none', INK, 3.4) : '');
}
const lidded = (x: number, iris: string, skin: string): string => orb(x, iris) + path(`M${x - 10} ${Y - 1}C${x - 9} ${Y - 15} ${x + 9} ${Y - 15} ${x + 10} ${Y - 1}z`, tone(skin, -0.08), INK, 2.4);

export type EyeStyle = 'open' | 'happy' | 'shut' | 'wide' | 'tired' | 'wink' | 'heart' | 'star' | 'dead' | 'glow' | 'slit' | 'squint' | 'cry' | 'side' | 'beady' | 'spiral';
export function eyes(style: EyeStyle, skin: string, iris: string): string {
  const both = (f: (x: number) => string): string => f(LEFT) + f(RIGHT);
  switch (style) {
    case 'open': return group('e-blink', both((x) => orb(x, iris)));
    case 'happy': return both((x) => path(`M${x - 9} ${Y + 4}Q${x} ${Y - 11} ${x + 9} ${Y + 4}`, 'none', INK, 4.6));
    case 'shut': return both((x) => path(`M${x - 9} ${Y}Q${x} ${Y + 7} ${x + 9} ${Y}`, 'none', INK, 4) + path(`M${x - 6} ${Y + 4}l-2 4M${x + 6} ${Y + 4}l2 4`, 'none', INK, 2.2));
    case 'wide': return group('e-pop', both((x) => circle(x, Y - 1, 12, '#ffffff') + circle(x, Y - 1, 3.4, INK, 'none', 0) + circle(x - 3.6, Y - 5, 2, '#ffffff', 'none', 0)));
    case 'tired': return both((x) => lidded(x, iris, skin) + path(`M${x - 7} ${Y + 13}q7 3 14 0`, 'none', tone(skin, -0.42), 2));
    case 'wink': return group('e-blink', orb(LEFT, iris)) + path(`M${RIGHT - 9} ${Y + 2}Q${RIGHT} ${Y - 8} ${RIGHT + 9} ${Y + 2}`, 'none', INK, 4.6);
    case 'heart': return group('e-pop', both((x) => heart(x, Y + 1, 10) + circle(x - 4, Y - 4, 2.2, '#ffffff', 'none', 0)));
    case 'star': return group('e-twinkle', both((x) => star(x, Y, 12.5, '#ffd23f') + circle(x - 3, Y - 3, 2, '#ffffff', 'none', 0)));
    case 'dead': return both((x) => path(`M${x - 7} ${Y - 7}l14 14M${x + 7} ${Y - 7}l-14 14`, 'none', INK, 4.6));
    case 'glow': return group('e-twinkle', both((x) => oval(x, Y, 12, 11, iris, 'none', 0).replace('fill=', 'opacity="0.35" fill=') + oval(x, Y, 7.5, 6, iris, INK, 2) + circle(x, Y, 3, '#ffffff', 'none', 0)));
    case 'slit': return group('e-blink', both((x) => oval(x, Y, 10, 9, iris) + oval(x, Y, 2.4, 8, INK, 'none', 0) + circle(x - 3.6, Y - 3, 2.2, '#ffffff', 'none', 0)));
    case 'squint': return both((x) => path(`M${x - 10} ${Y - 2}H${x + 10}Q${x + 8} ${Y + 7} ${x} ${Y + 7}Q${x - 8} ${Y + 7} ${x - 10} ${Y - 2}z`, '#ffffff', INK, 2.4) + circle(x, Y + 2, 3.4, INK, 'none', 0) + path(`M${x - 11} ${Y - 2}H${x + 11}`, 'none', INK, 4));
    case 'cry': return both((x) => orb(x, iris, 10.5, 4.4) + circle(x + 3.6, Y + 3, 2.6, '#ffffff', 'none', 0) + path(`M${x - 10} ${Y + 8}q10 7 20 0q-4 8 -10 8t-10 -8z`, '#8fdcff', '#2a7ab8', 1.6));
    case 'side': return both((x) => oval(x, Y, 10, 8, '#ffffff', INK, 2.4) + circle(x + 4.6, Y + 1, 4.2, INK, 'none', 0) + circle(x + 3, Y - 1, 1.4, '#ffffff', 'none', 0) + path(`M${x - 11} ${Y - 5}H${x + 11}`, 'none', INK, 4));
    case 'beady': return group('e-blink', both((x) => circle(x, Y, 5.4, INK, 'none', 0) + circle(x - 1.8, Y - 2, 1.9, '#ffffff', 'none', 0)));
    case 'spiral': return both((x) => circle(x, Y, 10, '#ffffff') + path(`M${x} ${Y}a2.4 2.4 0 0 1 4.8 0a4.8 4.8 0 0 1 -9.6 0a7.2 7.2 0 0 1 14.4 0`, 'none', INK, 2));
  }
}

export type BrowStyle = 'none' | 'angry' | 'raised' | 'worried' | 'flat' | 'cocked';
export function brows(style: BrowStyle, color: string): string {
  const draw = (d: string): string => path(d, 'none', color, 5.6);
  switch (style) {
    case 'none': return '';
    case 'angry': return draw('M31 38L54 49') + draw('M89 38L66 49');
    case 'raised': return draw('M34 42Q45 31 55 40') + draw('M86 42Q75 31 65 40');
    case 'worried': return draw('M33 46Q46 44 53 36') + draw('M87 46Q74 44 67 36');
    case 'flat': return draw('M34 43H55') + draw('M65 43H86');
    case 'cocked': return draw('M34 46L55 46') + draw('M65 41Q76 30 87 37');
  }
}

// ---- mouths ------------------------------------------------------------------------------------
export type MouthStyle = 'grin' | 'laugh' | 'smile' | 'smirk' | 'frown' | 'grit' | 'oh' | 'shout' | 'tongue' | 'flat' | 'wavy' | 'fangs' | 'pout' | 'whistle';
const DARK = '#4a0d20';
const tongueAt = (y: number, w = 12): string => path(`M${60 - w} ${y}q${w} -${w * 0.9} ${w * 2} 0q-${w} ${w * 0.5} -${w * 2} 0z`, '#ff6b81', 'none', 0);
export function mouth(style: MouthStyle): string {
  switch (style) {
    case 'grin': return path('M39 76Q60 80 81 76Q78 96 60 96Q42 96 39 76z', DARK) + path('M42 78Q60 81 78 78L76 84Q60 87 44 84z', '#ffffff', 'none', 0) + tongueAt(93, 11);
    case 'laugh': return group('e-mouth', path('M36 75Q60 82 84 75Q82 104 60 104Q38 104 36 75z', DARK) + path('M40 78Q60 83 80 78L78 85Q60 89 42 85z', '#ffffff', 'none', 0) + tongueAt(100, 15));
    case 'smile': return path('M44 79Q60 93 76 79', 'none', INK, 3.8) + path('M41 77q2 4 5 4M79 77q-2 4 -5 4', 'none', INK, 2.4);
    case 'smirk': return path('M45 85Q62 93 79 75Q75 90 61 91Q50 92 45 85z', '#ffffff') + path('M76 72q5 1 5 7', 'none', INK, 2.4);
    case 'frown': return path('M44 90Q60 74 76 90', 'none', INK, 4);
    case 'grit': return path('M40 78Q60 73 80 78L78 91Q60 96 42 91z', '#ffffff') + path('M41 85Q60 83 79 85M50 76V93M60 75V94M70 76V93', 'none', INK, 1.8);
    case 'oh': return group('e-mouth', oval(60, 86, 9, 11, DARK) + tongueAt(94, 6));
    case 'shout': return group('e-mouth', path('M40 76Q60 70 80 76Q88 108 60 110Q32 108 40 76z', DARK) + path('M43 78Q60 73 77 78L76 83Q60 79 44 83z', '#ffffff', 'none', 0) + tongueAt(105, 13));
    case 'tongue': return path('M44 79Q60 90 76 79', 'none', INK, 3.8) + path('M53 85Q50 102 61 101Q72 100 68 84z', '#ff6b81') + path('M60 88v8', 'none', '#c43a55', 1.8);
    case 'flat': return path('M46 84H74', 'none', INK, 4);
    case 'wavy': return path('M42 86q6 -8 12 0t12 0t12 0', 'none', INK, 3.6);
    case 'fangs': return path('M41 77Q60 84 79 77Q76 97 60 97Q44 97 41 77z', DARK) + path('M46 79l4 11l4 -10zM74 79l-4 11l-4 -10z', '#ffffff', INK, 1.2) + tongueAt(94, 8);
    case 'pout': return path('M50 88Q55 80 60 85Q65 80 70 88Q60 94 50 88z', '#c4516a');
    case 'whistle': return circle(62, 85, 5.6, DARK) + circle(62, 85, 9, 'none', INK, 2);
  }
}

// ---- shoulders and clothes ---------------------------------------------------------------------
const BUST = 'M14 122C16 100 34 90 60 90C86 90 104 100 106 122z';
export type Clothes = 'none' | 'robe' | 'armor' | 'jersey' | 'suit' | 'tunic' | 'hoodie' | 'vest' | 'dress' | 'uniform' | 'stripes' | 'fur';
export function clothes(p: Paints, style: Clothes, a: string, b: string): string {
  if (style === 'none') return '';
  const base = path(BUST, p.fall(a), INK, 3);
  switch (style) {
    case 'robe': return base + path('M42 93L60 122L78 93', 'none', b, 5) + star(32, 112, 5, b, INK, 1.2) + star(90, 108, 4, b, INK, 1.2);
    case 'armor': return base + path('M14 122C14 100 26 94 40 93L36 122z', p.metal(a)) + path('M106 122C106 100 94 94 80 93L84 122z', p.metal(a)) + path('M40 94L60 108L80 94', 'none', b, 4) + [[24, 108], [30, 100], [96, 108], [90, 100]].map(([x, y]) => circle(x!, y!, 2.2, b, INK, 1)).join('');
    case 'jersey': return base + path('M38 93Q60 112 82 93', 'none', b, 6) + path('M20 120Q22 102 36 95M100 120Q98 102 84 95', 'none', b, 4) + word(String((parseInt(a.slice(1), 16) % 89) + 3), 60, 121, 15, '#ffffff');
    case 'suit': return base + path('M40 93L60 122L80 93L70 90H50z', '#ffffff') + path('M56 96h8l3 20l-7 7l-7 -7z', b, INK, 1.8) + path('M38 94L54 122M82 94L66 122', 'none', tone(a, 0.35), 3);
    case 'tunic': return base + path('M46 93L60 108L74 93', tone(b, 0.2), INK, 2.4) + path('M55 100l10 6M65 100l-10 6M55 108l10 6M65 108l-10 6', 'none', INK, 1.6);
    case 'hoodie': return base + path('M32 98Q60 116 88 98', 'none', tone(a, -0.3), 7) + path('M52 104v16M68 104v16', 'none', b, 3) + circle(52, 120, 2.6, b, INK, 1) + circle(68, 120, 2.6, b, INK, 1);
    case 'vest': return base + path('M38 94L48 122H14Q18 104 38 94zM82 94L72 122H106Q102 104 82 94z', p.fall(b), INK, 2.4) + star(30, 110, 6, '#ffd86b', INK, 1.4);
    case 'dress': return base + path('M40 93Q50 102 60 96Q70 102 80 93', '#ffffff', INK, 2) + circle(60, 108, 4, b, INK, 1.6);
    case 'uniform': return base + path('M60 94V122', 'none', INK, 2) + [102, 112].map((y) => circle(52, y, 2.6, b, INK, 1) + circle(68, y, 2.6, b, INK, 1)).join('') + path('M20 102l16 -4M100 102l-16 -4', 'none', b, 6);
    case 'stripes': return base + [30, 44, 58, 72, 86].map((x) => soft(`M${x} ${x > 34 && x < 82 ? 93 : 100}h7v${x > 34 && x < 82 ? 29 : 22}h-7z`, b, 0.95)).join('') + path(BUST, 'none', INK, 3);
    case 'fur': return base + path('M22 104l6 -9l5 7l6 -10l6 8l7 -9l8 9l8 -9l7 9l6 -8l6 10l5 -7l6 9', 'none', b, 5);
  }
}

// ---- hands -------------------------------------------------------------------------------------
export type Gesture = 'thumb' | 'point' | 'palm' | 'fist' | 'hold' | 'ok';
/** A hand drawn around (0,0), fingers up. */
export function hand(p: Paints, gesture: Gesture, skin: string): string {
  const fill = p.ball(skin);
  const knuckles = (y: number): string => path(`M-6 ${y}v5M1 ${y}v5M8 ${y}v5`, 'none', tone(skin, -0.45), 1.8);
  switch (gesture) {
    case 'thumb': return path('M-11 -2C-14 14 10 18 13 6C15 -4 8 -8 2 -7L4 -20C4 -27 -6 -26 -6 -19L-8 -6z', fill) + path('M13 0H3M13 6H3', 'none', tone(skin, -0.45), 1.8);
    case 'point': return path('M-12 2C-12 18 14 18 13 2L12 -4L2 -5V-24C2 -30 -7 -30 -7 -24V-4z', fill) + path('M2 -5v7M7 -5v7', 'none', tone(skin, -0.45), 1.8);
    case 'palm': return path('M-12 12C-18 0 -18 -8 -13 -9L-10 -4V-19C-10 -25 -4 -25 -4 -19V-8V-23C-4 -29 3 -29 3 -23V-8V-21C3 -27 10 -27 10 -21V-6L11 -13C12 -18 17 -17 16 -12L13 8C10 18 -6 19 -12 12z', fill);
    case 'fist': return path('M-13 -6C-13 -13 13 -13 13 -6V8C13 17 -13 17 -13 8z', fill) + knuckles(-9) + path('M-13 4Q-4 0 6 5', 'none', tone(skin, -0.45), 2);
    case 'hold': return path('M-11 -4C-12 14 12 14 11 -4Q6 -9 0 -6Q-6 -9 -11 -4z', fill) + knuckles(-4);
    case 'ok': return circle(0, -6, 10, 'none', INK, 9) + circle(0, -6, 10, 'none', skin, 5) + path('M6 -14L10 -27M10 -10L19 -21M12 -3L23 -12', 'none', INK, 8) + path('M6 -14L10 -27M10 -10L19 -21M12 -3L23 -12', 'none', skin, 4);
  }
}
