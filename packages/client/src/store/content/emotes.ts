// The match emotes: ten original characters, five moods each, drawn as SVG and animated with CSS.
import type { Rarity } from '../types.js';

export interface Emote {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  svg: string;
  /** Which of the sounds in audio.ts it makes. */
  sound: string;
}

const O = '#1b1420';
const el = (tag: string, attrs: string): string => `<${tag} ${attrs}/>`;
const circle = (x: number, y: number, r: number, fill: string, stroke = O, width = 3): string => el('circle', `cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"`);
const path = (d: string, fill = 'none', stroke = O, width = 3): string => el('path', `d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`);
const poly = (points: string, fill: string, stroke = O, width = 3): string => el('polygon', `points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"`);
const group = (cls: string, inner: string): string => `<g class="${cls}">${inner}</g>`;

interface Hero {
  key: string;
  name: string;
  /** Drawn behind the head, the head, then over it (hats and such). */
  back: string;
  head: string;
  top: string;
  /** Eye height and spacing, and mouth height. */
  eyes: [number, number];
  mouth: number;
}

const HEROES: readonly Hero[] = [
  {
    key: 'king', name: 'King Bucket',
    back: path('M24 62 Q14 96 30 108 L90 108 Q106 96 96 62z', '#8a5a2b'),
    head: circle(60, 66, 36, '#f4c195'),
    top: poly('28,40 24,8 44,24 60,4 76,24 96,8 92,40', '#ffd23f') + circle(60, 30, 5, '#e0143c') + path('M30 84 Q60 122 90 84 Q76 96 60 90 Q44 96 30 84z', '#8a5a2b'),
    eyes: [60, 13], mouth: 80,
  },
  {
    key: 'gob', name: 'Gib the Goblin',
    back: poly('28,56 2,30 34,76', '#6cbf3f') + poly('92,56 118,30 86,76', '#6cbf3f'),
    head: circle(60, 64, 36, '#7fd44c'),
    top: path('M50 30 Q56 16 62 30 Q70 18 70 32', '#4a7a28') + el('path', `d="M56 62 q4 10 8 0" fill="#5aa032" stroke="${O}" stroke-width="2"`),
    eyes: [54, 15], mouth: 82,
  },
  {
    key: 'bot', name: 'Clank',
    back: path('M60 26 V10', 'none', O, 5) + circle(60, 9, 6, '#ff4d4d') + el('rect', `x="14" y="50" width="14" height="28" rx="4" fill="#7d8aa0" stroke="${O}" stroke-width="3"`) + el('rect', `x="92" y="50" width="14" height="28" rx="4" fill="#7d8aa0" stroke="${O}" stroke-width="3"`),
    head: el('rect', `x="24" y="26" width="72" height="78" rx="14" fill="#b9c4d8" stroke="${O}" stroke-width="3"`),
    top: circle(33, 36, 3, '#6b768c') + circle(87, 36, 3, '#6b768c') + circle(33, 94, 3, '#6b768c') + circle(87, 94, 3, '#6b768c'),
    eyes: [56, 16], mouth: 80,
  },
  {
    key: 'cat', name: 'Sir Whiskers',
    back: poly('26,56 22,8 58,34', '#f29b3f') + poly('94,56 98,8 62,34', '#f29b3f') + poly('32,38 30,19 47,32', '#ffc7d0', 'none', 0) + poly('88,38 90,19 73,32', '#ffc7d0', 'none', 0),
    head: circle(60, 66, 36, '#f7ad52'),
    top: path('M52 32 l4 10 M60 30 v12 M68 32 l-4 10', 'none', '#b9661c', 4) + poly('55,72 65,72 60,78', '#ff7d93', O, 2) + path('M34 74 L8 70 M34 80 L10 86 M86 74 L112 70 M86 80 L110 86', 'none', O, 2),
    eyes: [58, 14], mouth: 86,
  },
  {
    key: 'skel', name: 'Mister Bones',
    back: '',
    head: path('M60 22 C90 22 100 44 96 68 C94 80 84 80 84 90 V104 H36 V90 C36 80 26 80 24 68 C20 44 30 22 60 22z', '#f1eee2'),
    top: path('M48 104 V92 M60 104 V92 M72 104 V92', 'none', O, 3) + path('M78 28 l-6 10 l8 6', 'none', '#9a968a', 2),
    eyes: [58, 15], mouth: 84,
  },
  {
    key: 'frog', name: 'Lil Ribbit',
    back: circle(38, 34, 17, '#5fc46a') + circle(82, 34, 17, '#5fc46a'),
    head: el('ellipse', `cx="60" cy="70" rx="44" ry="36" fill="#6fd97a" stroke="${O}" stroke-width="3"`),
    top: circle(52, 62, 2, O, 'none', 0) + circle(68, 62, 2, O, 'none', 0),
    eyes: [36, 22], mouth: 80,
  },
  {
    key: 'wiz', name: 'The Old Wizard',
    back: path('M24 66 Q20 118 60 116 Q100 118 96 66z', '#e8e8f0'),
    head: circle(60, 66, 31, '#eeb98c'),
    top: poly('20,48 66,0 72,22 100,48', '#4a46b8') + el('ellipse', `cx="60" cy="48" rx="44" ry="9" fill="#5a55d0" stroke="${O}" stroke-width="3"`) + poly('62,18 65,26 73,27 67,32 69,40 62,36 55,40 57,32 51,27 59,26', '#ffd23f', O, 1.5) + path('M38 84 Q60 74 82 84 Q72 108 60 110 Q48 108 38 84z', '#f4f4fa'),
    eyes: [62, 12], mouth: 84,
  },
  {
    key: 'ghost', name: 'Boo Radley',
    back: '',
    head: path('M24 108 V56 C24 34 40 20 60 20 C80 20 96 34 96 56 V108 L84 98 L72 108 L60 98 L48 108 L36 98z', '#f2f4ff'),
    top: circle(36, 72, 6, '#ffb3c8', 'none', 0) + circle(84, 72, 6, '#ffb3c8', 'none', 0),
    eyes: [56, 14], mouth: 78,
  },
  {
    key: 'dragon', name: 'Scorch Jr.',
    back: poly('30,44 8,6 48,30', '#ffd23f') + poly('90,44 112,6 72,30', '#ffd23f') + path('M26 60 L2 50 L14 70 L2 86 L28 82z', '#c9363f') + path('M94 60 L118 50 L106 70 L118 86 L92 82z', '#c9363f'),
    head: circle(60, 64, 37, '#e8474f'),
    top: path('M38 86 Q60 104 82 86 Q80 112 60 112 Q40 112 38 86z', '#f58a6a') + circle(52, 96, 2.5, O, 'none', 0) + circle(68, 96, 2.5, O, 'none', 0) + poly('52,28 60,14 68,28', '#ffd23f'),
    eyes: [54, 15], mouth: 78,
  },
  {
    key: 'baller', name: 'Hoops',
    back: '',
    head: circle(60, 64, 40, '#f07c22'),
    top: path('M20 64 H36 M84 64 H100 M60 24 V42 M32 36 Q46 48 44 58 M88 36 Q74 48 76 58', 'none', '#5a2a08', 3) + el('rect', `x="24" y="34" width="72" height="11" rx="5" fill="#fff" stroke="${O}" stroke-width="3"`),
    eyes: [60, 14], mouth: 80,
  },
];

interface Mood {
  key: string;
  name: string;
  line: string;
  rarity: Rarity;
  sound: string;
  face: (hero: Hero) => string;
}

const both = (hero: Hero, draw: (x: number, y: number, side: number) => string): string => {
  const [y, gap] = hero.eyes;
  return draw(60 - gap, y, -1) + draw(60 + gap, y, 1);
};
const eye = (x: number, y: number): string => circle(x, y, 7, '#fff') + circle(x, y + 1, 3.5, O, 'none', 0);

const MOODS: readonly Mood[] = [
  {
    key: 'laugh', name: 'Cackle', line: 'Cannot stop laughing.', rarity: 'common', sound: 'laugh',
    face: (h) =>
      both(h, (x, y) => path(`M${x - 8} ${y + 3} Q${x} ${y - 9} ${x + 8} ${y + 3}`, 'none', O, 4)) +
      group('e-mouth', path(`M40 ${h.mouth - 6} H80 Q76 ${h.mouth + 20} 60 ${h.mouth + 20} Q44 ${h.mouth + 20} 40 ${h.mouth - 6}z`, '#5c1020') + path(`M50 ${h.mouth + 14} Q60 ${h.mouth + 6} 70 ${h.mouth + 14}`, '#ff7d93', '#ff7d93', 3)) +
      group('e-drop', both(h, (x, y, s) => path(`M${x + s * 12} ${y} q${s * 9} 8 ${s * 3} 13 q${s * -8} -2 ${s * -3} -13z`, '#59c8ff', O, 2))),
  },
  {
    key: 'cry', name: 'Waterworks', line: 'This is so unfair.', rarity: 'common', sound: 'cry',
    face: (h) =>
      both(h, (x, y) => path(`M${x - 8} ${y} Q${x} ${y + 6} ${x + 8} ${y}`, 'none', O, 4)) +
      group('e-stream', both(h, (x, y) => el('rect', `x="${x - 5}" y="${y + 4}" width="10" height="42" rx="5" fill="#59c8ff" opacity="0.85"`))) +
      group('e-mouth', el('ellipse', `cx="60" cy="${h.mouth + 8}" rx="13" ry="12" fill="#5c1020" stroke="${O}" stroke-width="3"`)),
  },
  {
    key: 'rage', name: 'Tilted', line: 'Absolutely fuming.', rarity: 'rare', sound: 'rage',
    face: (h) =>
      both(h, (x, y, s) => eye(x, y) + path(`M${x - s * 11} ${y - 7} L${x + s * 9} ${y - 17}`, 'none', O, 6)) +
      path(`M44 ${h.mouth + 2} H76 V${h.mouth + 14} H44z M52 ${h.mouth + 2} V${h.mouth + 14} M60 ${h.mouth + 2} V${h.mouth + 14} M68 ${h.mouth + 2} V${h.mouth + 14}`, '#fff', O, 3) +
      group('e-puff', circle(12, 30, 8, '#e9e9f0', O, 2) + circle(108, 30, 8, '#e9e9f0', O, 2) + path('M98 8 l8 6 M108 6 l-2 10 M22 8 l-8 6 M12 6 l2 10', 'none', '#ff3b30', 4)),
  },
  {
    key: 'smug', name: 'Too Easy', line: 'Sunglasses on. Game over.', rarity: 'epic', sound: 'smug',
    face: (h) => {
      const [y, gap] = h.eyes;
      return (
        group('e-shades', path(`M${60 - gap - 13} ${y - 8} H${60 + gap + 13} M${60 - gap - 12} ${y - 7} h23 l-4 15 h-15z M${60 + gap - 11} ${y - 7} h23 l-4 15 h-15z`, '#111', O, 4) + path(`M${60 - gap - 6} ${y - 3} l6 8`, 'none', '#fff', 3)) +
        path(`M46 ${h.mouth + 8} Q64 ${h.mouth + 16} 78 ${h.mouth}`, 'none', O, 5) +
        group('e-glint', poly(`98,18 101,27 110,30 101,33 98,42 95,33 86,30 95,27`, '#fff7b0', O, 1.5))
      );
    },
  },
  {
    key: 'shock', name: 'No Way', line: 'Did that just happen?', rarity: 'rare', sound: 'shock',
    face: (h) =>
      both(h, (x, y) => group('e-pop', circle(x, y, 11, '#fff') + circle(x, y, 2.6, O, 'none', 0))) +
      group('e-mouth', el('ellipse', `cx="60" cy="${h.mouth + 10}" rx="10" ry="15" fill="#5c1020" stroke="${O}" stroke-width="3"`)) +
      group('e-bang', el('text', `x="104" y="32" font-size="30" font-weight="900" font-family="Arial Black" fill="#ffd23f" stroke="${O}" stroke-width="2"`).replace('/>', '>!?</text>')),
  },
];

const rarer = (mood: Mood, hero: Hero): Rarity => (hero.key === 'king' || hero.key === 'dragon' ? (mood.rarity === 'epic' ? 'legendary' : 'epic') : mood.rarity);

export const EMOTES: readonly Emote[] = HEROES.flatMap((hero) =>
  MOODS.map((mood) => ({
    id: `emote-${hero.key}-${mood.key}`,
    name: `${hero.name}: ${mood.name}`,
    rarity: rarer(mood, hero),
    blurb: mood.line,
    sound: `voice-${mood.sound}`,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="emote emote-${mood.key}" role="img" aria-label="${hero.name}: ${mood.name}">${group('e-all', hero.back + hero.head + hero.top + mood.face(hero))}</svg>`,
  })),
);
