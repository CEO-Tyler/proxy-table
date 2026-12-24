// The match emotes: fifty original characters, each drawn by hand from the parts in emoteArt.ts and
// moved with CSS.
import { spread, type Rarity } from '../../cosmetics/rarity.js';
import type { Flavour } from '../../cosmetics/packs/themes.js';
import {
  INK, Paints, blush, brows, circle, clothes, eyes, freckles, group, hand, head, heart, humanEars, mirror, mouth, nose, oval, path, place, soft, star, tone, word,
  type BrowStyle, type Clothes, type EyeStyle, type Gesture, type HEADS, type MouthStyle,
} from './emoteArt.js';

export interface Emote {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  svg: string;
  flavour: Flavour;
  /** Which of the voices in sounds.ts it makes. */
  sound: string;
}

type Motion = 'bounce' | 'shake' | 'nod' | 'jolt' | 'sway' | 'pulse' | 'float' | 'hop';
type Voice = 'laugh' | 'cry' | 'rage' | 'smug' | 'shock';
type Art = (p: Paints) => string;
type Hand = [gesture: Gesture, x: number, y: number, turn?: number, glove?: string];

interface Look {
  name: string;
  line: string;
  move: Motion;
  voice: Voice;
  skin: string;
  head?: keyof typeof HEADS;
  /** Replaces the ordinary head altogether. */
  body?: Art;
  wear?: [Clothes, string, string];
  eyes?: EyeStyle;
  iris?: string;
  brows?: BrowStyle;
  browColor?: string;
  mouth?: MouthStyle;
  ears?: boolean;
  nose?: boolean;
  /** Behind the head, on the face, over everything and around it. */
  back?: Art;
  face?: Art;
  top?: Art;
  fx?: Art;
  hands?: readonly Hand[];
}

// ---- hair, hats and helms ------------------------------------------------------------------------
const beard = (color: string, long = false): Art => (p) =>
  path(long ? 'M27 66C30 80 42 74 50 78Q60 72 70 78C78 74 90 80 93 66C100 100 78 112 60 124C42 112 20 100 27 66z' : 'M28 68C32 84 44 76 50 79Q60 74 70 79C76 76 88 84 92 68C96 96 78 112 60 112C42 112 24 96 28 68z', p.fall(color)) +
  path(long ? 'M46 90q4 14 10 22M74 90q-4 14 -10 22M60 94v24' : 'M46 92q4 8 9 12M74 92q-4 8 -9 12', 'none', tone(color, -0.3), 1.8);
const moustache = (color: string): Art => (p) => path('M60 74C52 70 40 74 36 82C46 84 54 82 60 78C66 82 74 84 84 82C80 74 68 70 60 74z', p.fall(color), INK, 2.2);
const hair = (color: string, d: string): Art => (p) => path(d, p.fall(color), INK, 2.8);
const FRINGE = 'M24 52C20 22 44 14 62 16C86 14 100 30 96 54C90 40 82 36 74 36C66 44 48 46 36 40C30 44 27 48 24 52z';
const glasses: Art = () => circle(45, 58, 13, 'none', INK, 3.4) + circle(75, 58, 13, 'none', INK, 3.4) + path('M58 56q2 -3 4 0M32 55l-6 -3M88 55l6 -3', 'none', INK, 3) + path('M38 52l6 -4M68 52l6 -4', 'none', '#ffffff', 2.4);
const shades = (lens: string): Art => () => path('M28 49H58L55 66Q44 72 34 66zM62 49H92L86 66Q76 72 65 66z', lens) + path('M57 52h6M28 51l-4 -2M92 51l4 -2', 'none', INK, 3.6) + path('M36 54l8 10M70 54l8 10', 'none', '#ffffff', 3, ' opacity="0.7"');

const wizardHat = (color: string): Art => (p) =>
  path('M28 36C40 20 50 4 74 -3C68 6 80 10 82 20L92 36z', p.fall(color)) + oval(60, 37, 44, 8, p.fall(tone(color, -0.15))) + path('M32 30Q60 39 89 30', 'none', '#e8c15a', 4) + star(58, 17, 6, '#ffd23f', INK, 1.4) + star(72, 6, 3, '#ffd23f', 'none', 0);
const crown = (gem: string): Art => (p) =>
  path('M32 34L27 6L44 19L60 -2L76 19L93 6L88 34Q60 27 32 34z', p.metal('#f0b828')) + path('M33 34Q60 27 87 34L87 41Q60 33 33 41z', p.metal('#c88a14'), INK, 2.2) + [[60, 22, 5], [42, 27, 3], [78, 27, 3]].map(([x, y, r]) => circle(x!, y!, r!, p.ball(gem), INK, 1.6)).join('') + [27, 60, 93].map((x, i) => circle(x, i === 1 ? -2 : 6, 3, '#fff2a8', INK, 1.6)).join('');
const horns = (color: string, spread = 0): Art => (p) => {
  const one = path(`M34 34C16 30 ${6 - spread} 22 ${8 - spread} 0C${18 - spread} 16 30 16 44 24z`, p.fall(color)) + path('M14 14q4 2 6 -2M19 22q5 2 7 -3', 'none', tone(color, -0.4), 1.8);
  return one + mirror(one);
};
const ironHelm = (metalColor: string, horn: string | null): Art => (p) =>
  (horn ? horns(horn)(p) : '') + path('M24 52C20 6 100 6 96 52L86 45H68L63 62H57L52 45H34z', p.metal(metalColor), INK, 3) + path('M60 12V44', 'none', tone(metalColor, -0.45), 4) + path('M28 42Q60 30 92 42', 'none', tone(metalColor, 0.4), 3) + [32, 46, 74, 88].map((x) => circle(x, x === 32 || x === 88 ? 43 : 37, 2.2, '#dfe7f2', INK, 1.2)).join('');
const hood = (color: string): Art => (p) => path('M16 96C4 30 34 8 60 7C86 8 116 30 104 96L90 92C100 46 82 32 60 32C38 32 20 46 30 92z', p.fall(color), INK, 3) + path('M30 88C24 52 38 36 60 35C82 36 96 52 90 88', 'none', tone(color, -0.4), 3);
const cap = (color: string, badge: string): Art => (p) => path('M27 40C25 8 95 8 93 40z', p.fall(color)) + path('M60 36C84 30 112 36 116 46C100 50 76 46 60 42z', p.fall(tone(color, -0.2))) + oval(60, 14, 5, 3, tone(color, -0.2)) + circle(54, 29, 8, '#ffffff', INK, 1.8) + star(54, 29, 5, badge, 'none', 0);
const headband = (color: string, stripe: string): Art => () => path('M26 36Q60 26 94 36L95 47Q60 37 25 47z', color) + path('M28 41.5Q60 32 92 41.5', 'none', stripe, 3) + path('M93 40l12 -4l-4 9l8 4l-14 3z', color);
const cowboyHat = (color: string): Art => (p) => path('M36 34C34 -2 52 2 60 8C68 2 86 -2 84 34z', p.fall(color)) + path('M4 32C14 48 44 34 60 36C76 34 106 48 116 32C112 52 84 46 60 46C36 46 8 52 4 32z', p.fall(tone(color, -0.1))) + path('M36 30Q60 38 84 30', 'none', '#3a2208', 5) + star(60, 33, 5, '#ffd86b', INK, 1.2);
const topHat = (color: string, band: string): Art => (p) => path('M37 37L34 -3Q60 -9 86 -3L83 37z', p.fall(color)) + path('M36 25Q60 30 84 25L83.4 36Q60 41 36.6 36z', band) + oval(60, 38, 41, 7, p.fall(color)) + [46, 60, 74].map((x) => star(x, 30.5, 3.6, '#ffffff', 'none', 0)).join('');
const tricorn = (color: string, trim: string): Art => (p) => path('M10 38C24 22 36 2 60 6C84 2 96 22 110 38C92 34 76 40 60 30C44 40 28 34 10 38z', p.fall(color)) + path('M12 37C28 33 44 39 60 30C76 39 92 33 108 37', 'none', trim, 3) + circle(34, 24, 5, trim, INK, 1.6);
const catEars = (fur: string, inner: string): Art => (p) => {
  const one = path('M28 48C18 28 18 10 22 0C36 8 48 18 54 28z', p.fall(fur)) + soft('M30 36C25 24 25 16 26 10C34 15 40 21 44 27z', inner);
  return one + mirror(one);
};
const pointyEars = (skin: string): Art => (p) => {
  const one = path('M30 52C16 50 8 40 0 34C4 58 14 70 30 72z', p.ball(skin)) + soft('M26 58C18 56 12 50 8 44C10 58 18 64 26 66z', tone(skin, -0.3), 0.8);
  return one + mirror(one);
};
const roundEars = (skin: string, inner: string, r = 17): Art => (p) => [24, 96].map((x) => circle(x, 30, r, p.ball(skin)) + circle(x, 31, r * 0.58, inner, 'none', 0)).join('');
const halo: Art = () => oval(60, 10, 30, 8, 'none', INK, 10) + oval(60, 10, 30, 8, 'none', '#ffd23f', 5.4) + oval(60, 10, 30, 8, 'none', '#fff6c0', 1.6);
const flames: Art = () => group('e-twinkle', path('M28 42C14 16 34 26 34 10C44 22 44 8 58 -4C60 12 72 6 74 -2C80 14 92 8 90 22C104 16 100 34 92 42z', '#ff6a1a') + path('M38 40C32 24 46 28 46 18C54 26 58 14 62 8C66 24 76 18 78 14C80 28 88 28 82 40z', '#ffd23f', 'none', 0));
const laurel: Art = () => {
  const side = [[24, 50, -20], [24, 39, 10], [29, 29, 35], [38, 22, 55]].map(([x, y, r]) => oval(x!, y!, 8, 4, '#5fbf4a', INK, 1.8, r!)).join('');
  return side + mirror(side);
};
const jesterCap = (a: string, b: string): Art => (p) => path('M30 40C20 10 6 14 4 30C14 22 26 26 34 40z', p.fall(a)) + path('M90 40C100 10 114 14 116 30C106 22 94 26 86 40z', p.fall(b)) + path('M32 40C34 6 52 -2 60 0C76 4 86 14 88 40Q60 30 32 40z', p.fall(a)) + [[4, 31], [116, 31], [60, 0]].map(([x, y]) => circle(x!, y!, 5, '#ffd23f', INK, 1.8)).join('');

// ---- props, drawn around (0,0) and about 30 across ---------------------------------------------
const potion: Art = (p) => path('M-5 -18h10v9c10 5 13 11 13 17c0 9 -8 13 -18 13s-18 -4 -18 -13c0 -6 3 -12 13 -17z', '#dff6ff') + path('M-15 7c8 -5 20 4 30 -2c0 9 -6 13 -15 13s-15 -3 -15 -11z', p.ball('#e8243c'), 'none', 0) + path('M-7 -20h14v5h-14z', '#a86a2a', INK, 1.8) + circle(-6, 1, 3, '#ffffff', 'none', 0);
const sweetroll: Art = (p) => path('M-18 4c0 -16 36 -16 36 0l-3 12q-15 7 -30 0z', p.ball('#d9973f')) + path('M-18 3c4 -18 32 -18 36 0c-3 6 -6 -2 -9 2s-5 8 -9 2s-6 4 -10 0s-6 -6 -8 -4z', '#fff4dc') + circle(0, -12, 4, p.ball('#d4172a'), INK, 1.6);
const cheese: Art = (p) => path('M-20 8L16 -14Q22 -4 20 8z', p.fall('#ffd23f')) + path('M-20 8H20V18H-20z', p.fall('#e8a81c')) + [[2, 0, 3], [12, -4, 2.4], [-6, 13, 2.6], [10, 12, 2]].map(([x, y, r]) => circle(x!, y!, r!, '#b97c0a', 'none', 0)).join('');
const arrow: Art = () => path('M-30 14L26 -12', 'none', INK, 6) + path('M-30 14L26 -12', 'none', '#c8884a', 3) + path('M34 -16L20 -16L26 -5z', '#dfe7f2') + path('M-34 16l4 -10l8 4zM-28 20l10 -2l-4 -9z', '#d4172a', INK, 1.6);
const coinStack: Art = (p) => [12, 5, -2, -9].map((y) => oval(0, y, 15, 6, p.metal('#f0b828'), INK, 2)).join('') + word('S', 0, -6, 9, '#fff2a8');
const torch: Art = (p) => path('M-4 -2L4 -2L2 26L-2 26z', p.fall('#8a5a2b')) + path('M-9 -8h18l-3 8h-12z', p.metal('#7a8494'), INK, 2) + group('e-twinkle', path('M0 -34C10 -22 12 -16 8 -8H-8C-12 -18 -4 -20 0 -34z', '#ff7a1f') + soft('M0 -22C5 -16 5 -12 3 -9H-3C-5 -14 -2 -16 0 -22z', '#ffe45e'));
const ball: Art = (p) => circle(0, 0, 18, p.ball('#f07c22')) + path('M-18 0H18M0 -18V18M-12 -13Q0 0 -12 13M12 -13Q0 0 12 13', 'none', '#3a1c05', 1.8);
const sneaker: Art = (p) => path('M-22 6C-20 -12 -12 -14 -6 -12L0 -3Q14 0 22 6Q24 12 20 14H-22z', p.fall('#ffffff')) + path('M-22 10H22V15Q0 19 -22 15z', '#e0323c') + path('M-8 -8l8 3M-4 -3l8 3M0 2l8 2', 'none', INK, 2) + path('M-18 2q10 -4 18 4', 'none', '#e0323c', 4);
const clipboard: Art = () => path('M-15 -18H15V20H-15z', '#a8702e') + path('M-11 -13H11V17H-11z', '#f8f4e6', INK, 1.6) + path('M-6 -21H6V-14H-6z', '#aab4c4', INK, 1.6) + path('M-7 -6l4 4M-3 -6l-4 4M3 8a3 3 0 1 0 0.1 0M-4 4q8 -2 8 -10', 'none', '#d4172a', 2.2);
const whistle: Art = (p) => path('M-14 -5H6Q18 -5 18 6Q18 17 6 17Q-4 17 -5 6H-14z', p.metal('#c9d3e2')) + circle(6, 6, 4, '#2a2e38', INK, 1.6) + path('M-2 -6q2 -8 10 -10', 'none', INK, 2);
const ringProp: Art = (p) => oval(0, 6, 13, 12, 'none', INK, 9) + oval(0, 6, 13, 12, 'none', '#f0b828', 5) + path('M-9 -9H9L13 -3L0 7L-13 -3z', p.ball('#7fe8ff'), INK, 2) + group('e-twinkle', star(10, -12, 7, '#ffffff', 'none', 0, 4, 0.25));
const trophyProp: Art = (p) => path('M-13 -18H13Q13 2 0 6Q-13 2 -13 -18z', p.metal('#f0b828')) + path('M-13 -14Q-24 -12 -12 -2M13 -14Q24 -12 12 -2', 'none', '#f0b828', 3.4) + path('M-3 6h6v8h-6z', p.metal('#c88a14'), INK, 2) + path('M-11 14H11V21H-11z', p.fall('#5a3408'));
const towel: Art = () => group('e-prop', path('M-12 -20Q4 -28 14 -16Q8 -4 18 10Q4 6 0 18Q-10 6 -16 8Q-8 -6 -12 -20z', '#ffffff') + path('M-9 -13Q2 -19 10 -12M-10 4Q-2 -2 8 6', 'none', '#e0323c', 3));
const foam: Art = (p) => path('M-12 20V-2Q-12 -8 -6 -7V-28Q-6 -34 0 -34Q6 -34 6 -28V-7Q16 -8 16 2V20z', p.fall('#ffd23f')) + word('1', 1, 14, 17, '#e0323c');
const tshirtCannon: Art = (p) => path('M-24 -2L12 -14L20 8L-16 20z', p.metal('#7a8494')) + oval(16, -3, 7, 12, '#1c1c24', INK, 2.4, -18) + group('e-pop', path('M20 -16l8 -6l4 5l7 -1l-5 9l-4 -3l-2 9l-8 -8z', '#4a9dff', INK, 1.8));
const scroll: Art = () => path('M-15 -16H13V16H-15z', '#f4ead0') + oval(-15, 0, 4, 17, '#d8c49a', INK, 2) + oval(14, 0, 4, 17, '#d8c49a', INK, 2) + path('M-8 -8H8M-8 -2H8M-8 4H4', 'none', '#6a4a1a', 2) + circle(6, 11, 4, '#c8102e', INK, 1.4);
const pie: Art = (p) => path('M-22 4H22L16 16H-16z', p.metal('#aab4c4')) + path('M-22 5C-20 -14 20 -14 22 5z', p.ball('#d9973f')) + path('M-12 -5l8 8M-2 -9l10 10M8 -7l8 8M12 -5l-8 8M2 -9l-10 10M-8 -7l-8 8', 'none', '#8a5410', 2) + group('e-float', path('M-6 -16q-5 -5 0 -10M8 -16q-5 -5 0 -10', 'none', '#e8ecff', 2.4));
const star5: Art = () => star(0, 0, 18, '#ffd23f', INK, 2.6) + star(0, 0, 8, '#fff2a8', 'none', 0);
const rocket: Art = (p) => group('e-prop', path('M0 -26C12 -16 12 4 8 12H-8C-12 4 -12 -16 0 -26z', p.fall('#f4f4f8')) + path('M-8 2L-18 18L-7 13zM8 2L18 18L7 13z', '#e0323c') + circle(0, -8, 5, p.ball('#4a9dff'), INK, 2) + group('e-twinkle', path('M-6 13Q0 34 6 13z', '#ff8a1f')));
const sparkler: Art = () => path('M-12 22L4 -2', 'none', INK, 4) + path('M-12 22L4 -2', 'none', '#aab4c4', 1.8) + group('e-twinkle', star(7, -7, 15, '#fff2a8', '#ff9a1f', 1.6, 9, 0.28) + star(7, -7, 7, '#ffffff', 'none', 0, 6, 0.3));
const teaCrate: Art = (p) => path('M-19 -12H19V18H-19z', p.fall('#b98342')) + path('M-19 -12L19 18M19 -12L-19 18M-19 3H19', 'none', '#6a4418', 3) + word('TEA', 0, 8, 12, '#f8f0d8');
const lute: Art = (p) => path('M4 6L24 -24L30 -20L12 10z', p.fall('#8a5a2b')) + oval(-4, 12, 18, 14, p.ball('#d89a4a'), INK, 2.6, -35) + circle(-2, 9, 5, '#3a2004', INK, 1.4) + path('M-12 18L28 -23M-8 22L30 -20', 'none', '#f4ead0', 1);
const towerShield: Art = (p) => path('M-17 -20H17V4Q17 18 0 25Q-17 18 -17 4z', p.metal('#8a94a8')) + path('M-12 -15H12V3Q12 13 0 19Q-12 13 -12 3z', p.fall('#8a1c24'), INK, 1.8) + star(0, 0, 8, '#e8c060', INK, 1.4, 4, 0.35);
const staff: Art = (p) => path('M-2 -18L2 30', 'none', INK, 7) + path('M-2 -18L2 30', 'none', '#6a4424', 3.6) + group('e-twinkle', circle(-3, -24, 10, p.ball('#7ff6ff'), INK, 2.2) + star(-3, -24, 6, '#ffffff', 'none', 0, 4, 0.25));
const card: Art = () => path('M-13 -19H13V19H-13z', '#1c1420') + path('M-9 -15H9V15H-9z', '#e8d8b0', INK, 1.4) + path('M-9 -15H9V-4H-9z', '#4a9dff', INK, 1.2) + path('M-6 2H6M-6 7H6', 'none', '#6a4a1a', 1.8);
const axeProp: Art = (p) => path('M-3 -24L3 -24L4 28L-4 28z', p.fall('#8a5a2b')) + path('M-3 -22C-22 -30 -26 -10 -20 2C-16 -6 -10 -8 -3 -6z', p.metal('#c8d2e0')) + path('M3 -20C14 -26 18 -14 14 -6C10 -12 6 -12 3 -10z', p.metal('#c8d2e0'));

const holding = (art: Art, x = 96, y = 96, turn = 0, scale = 1): Art => (p) => group('e-prop', place(x, y, scale, turn, art(p)));
const both = (...arts: Art[]): Art => (p) => arts.map((a) => a(p)).join('');

// ---- effects round the head ----------------------------------------------------------------------
const tears: Art = () => group('e-stream', [39, 71].map((x) => path(`M${x} 66q-3 22 -6 40h16q-3 -18 0 -40z`, '#7fd4ff', '#2a7ab8', 1.6, ' opacity="0.85"')).join(''));
const sweat: Art = () => group('e-drop', path('M99 26q13 17 3 24q-12 -5 -3 -24z', '#7fd4ff', INK, 2) + circle(101, 44, 2.4, '#ffffff', 'none', 0));
const zzz: Art = () => group('e-float', word('z', 94, 34, 17, '#cfe0ff') + word('Z', 108, 18, 26, '#cfe0ff'));
const bang: Art = () => group('e-twinkle', word('!?', 103, 24, 28, '#ffd23f'));
const hearts: Art = () => group('e-float', heart(104, 24, 11) + heart(14, 34, 8) + heart(100, 52, 5));
const steam: Art = () => group('e-puff', circle(12, 28, 9, '#f0f0f6', INK, 2) + circle(21, 20, 6, '#f0f0f6', INK, 2) + circle(108, 28, 9, '#f0f0f6', INK, 2) + circle(99, 20, 6, '#f0f0f6', INK, 2));
const sparks: Art = () => group('e-twinkle', star(13, 26, 11, '#ffe45e', INK, 1.6, 4, 0.3) + star(108, 40, 9, '#ffe45e', INK, 1.6, 4, 0.3) + star(101, 8, 6, '#ffffff', INK, 1.2, 4, 0.3));
const notes: Art = () => group('e-float', word('♪', 105, 36, 30, '#7ff6ff') + word('♫', 15, 30, 24, '#ff9ac4'));
const angerMark: Art = () => group('e-pop', path('M92 16q7 2 7 -6M111 16q-7 2 -7 -6M92 24q7 -2 7 6M111 24q-7 -2 -7 6', 'none', '#e8243c', 4.4));
const money: Art = () => group('e-float', word('$', 105, 34, 28, '#7dff8a') + word('$', 14, 44, 20, '#7dff8a'));
const confetti: Art = () => group('e-float', [[12, 20, '#ff4d6d'], [24, 6, '#ffd23f'], [100, 12, '#3bceac'], [110, 34, '#4a9dff'], [8, 46, '#c07bff'], [96, 2, '#ff8a2a']].map(([x, y, c]) => path(`M${x} ${y}l7 3l-3 6l-7 -3z`, c as string, INK, 1.2)).join(''));
const flash = (text: string, color: string): Art => () => group('e-pop', word(text, 94, 116, 24, color));

// ---- whole bodies for the ones that are not quite people -----------------------------------------
const slimeBody: Art = (p) => path('M60 16C66 32 76 34 90 46C106 60 112 92 100 104C92 114 76 108 68 114C58 120 48 110 36 112C18 112 6 98 16 74C24 50 46 36 60 16z', p.ball('#4fd47a'), INK, 3) + soft('M32 58C36 48 46 40 52 36C50 46 40 54 36 66C31 68 29 63 32 58z', '#ffffff', 0.6) + circle(88, 88, 5, '#d8ffe4', 'none', 0) + circle(96, 76, 2.6, '#d8ffe4', 'none', 0) + circle(26, 94, 3.4, '#2a9a50', 'none', 0);
const ghostBody: Art = (p) => path('M20 114V54C20 26 38 14 60 14C82 14 100 26 100 54V114C92 118 88 100 80 102C72 104 70 118 60 116C50 114 48 102 40 102C32 102 28 118 20 114z', p.ball('#dfe6ff'), INK, 3) + soft('M84 30C100 50 94 90 92 104C86 98 84 66 84 30z', '#8a94d0', 0.4) + soft('M34 34C40 24 52 20 60 22C48 26 40 34 38 48C32 48 30 42 34 34z', '#ffffff', 0.8);
const chestBody: Art = (p) =>
  path('M16 46C18 8 102 8 104 46z', p.fall('#b8763a'), INK, 3) + path('M16 46H104V55H16z', p.metal('#c9a04a')) + path('M20 55H100L96 74H24z', '#4a0d20') + [24, 36, 48, 60, 72, 84].map((x) => path(`M${x} 55l6 13l6 -13z`, '#fff6e4', INK, 1.4)).join('') +
  path('M18 74H102L98 116H22z', p.fall('#a8642a'), INK, 3) + [30, 42, 54, 66, 78].map((x) => path(`M${x} 74l6 -12l6 12z`, '#fff6e4', INK, 1.4)).join('') + path('M18 74H102V83H18zM34 16V46M86 16V46M34 83V116M86 83V116', p.metal('#c9a04a'), INK, 3) + group('e-mouth', path('M52 68C44 92 66 96 70 112C54 108 40 92 44 68z', '#ff6b81', INK, 2.4));
const lizardMuzzle = (skin: string): Art => (p) => path('M36 70C38 62 82 62 84 70L80 96Q60 106 40 96z', p.ball(tone(skin, 0.12))) + oval(52, 73, 2.4, 3.4, INK, 'none', 0) + oval(68, 73, 2.4, 3.4, INK, 'none', 0);
const catMuzzle = (fur: string): Art => (p) => oval(50, 79, 13, 10, p.ball(tone(fur, 0.35))) + oval(70, 79, 13, 10, p.ball(tone(fur, 0.35))) + path('M54 70Q60 66 66 70L60 77z', '#c4516a', INK, 1.8) + path('M42 78L18 74M42 82L20 88M78 78L102 74M78 82L100 88', 'none', INK, 1.4);
const skull = (color: string): Art => (p) => path('M60 72l-5 9h10z', INK, 'none', 0) + path('M32 66q4 14 14 14M88 66q-4 14 -14 14', 'none', tone(color, -0.4), 2.4) + soft('M45 46a12 13 0 1 0 0.1 0zM75 46a12 13 0 1 0 0.1 0z', '#1a1020');
const stitchScar = (x: number, y: number): Art => () => path(`M${x} ${y}l12 14M${x + 1} ${y + 7}l8 -5M${x + 5} ${y + 12}l8 -5`, 'none', '#7a2a2a', 2.2);
const warPaint = (color: string): Art => () => soft('M26 68L46 74L42 80L27 76zM94 68L74 74L78 80L93 76z', color, 0.9);

const CAST: Record<Flavour, readonly Look[]> = {
  magic: [
    { name: 'Counterspell Carl', line: 'Nope.', move: 'nod', voice: 'smug', skin: '#e8b894', head: 'tall', wear: ['robe', '#2a4ab0', '#e8c15a'], eyes: 'tired', iris: '#3a6ae0', brows: 'cocked', browColor: '#e8eeff', mouth: 'flat', back: hair('#e8eeff', 'M30 50C16 70 20 92 30 100L40 70zM90 50C104 70 100 92 90 100L80 70z'), face: both(beard('#e8eeff', true), moustache('#e8eeff')), top: wizardHat('#3a3aa8'), hands: [['palm', 100, 90, 8]] },
    { name: 'Top Deck Tessa', line: 'The one card I needed!', move: 'bounce', voice: 'laugh', skin: '#c98a62', wear: ['hoodie', '#2f9a6a', '#ffffff'], eyes: 'star', brows: 'raised', mouth: 'laugh', back: hair('#3a1c10', 'M22 70C6 30 30 8 62 10C96 8 114 34 98 74L90 50H30z'), top: hair('#3a1c10', FRINGE), fx: both(sparks, holding(card, 98, 90, 14)), hands: [['hold', 98, 110]] },
    { name: 'Mana Screwed Mo', line: 'One land. One.', move: 'sway', voice: 'cry', skin: '#d8b48c', head: 'soft', wear: ['tunic', '#7a8a5a', '#d8c890'], eyes: 'cry', iris: '#5a7a3a', brows: 'worried', mouth: 'wavy', ears: true, nose: true, top: hair('#8a6a3a', 'M26 48C24 22 44 16 60 18C80 14 98 28 94 50C84 34 70 34 62 36L68 24C56 36 38 34 26 48z'), fx: tears },
    { name: 'Board Wipe Bella', line: 'Everything goes.', move: 'shake', voice: 'rage', skin: '#f0b08a', head: 'chin', wear: ['robe', '#8a1c1c', '#ff9a2a'], eyes: 'glow', iris: '#ff8a1e', brows: 'angry', mouth: 'grit', back: flames, top: hair('#c8321e', 'M24 56C18 24 40 12 64 14C90 14 104 34 96 60C90 40 82 34 70 34C62 46 40 44 34 38z'), hands: [['fist', 18, 98, -14], ['fist', 102, 98, 14]] },
    { name: 'Lifegain Lou', line: 'Forty-seven life and climbing.', move: 'float', voice: 'laugh', skin: '#ffd0b8', head: 'wide', wear: ['robe', '#f4f0e0', '#e8c15a'], eyes: 'happy', brows: 'raised', browColor: '#c8881a', mouth: 'smile', face: blush, back: hair('#f0c050', 'M20 60C10 26 34 14 60 16C88 14 110 28 100 62C92 40 30 40 20 60z'), top: halo, fx: hearts, hands: [['ok', 18, 100, -10]] },
    { name: 'Goblin Guide Gus', line: 'Follow me! Probably safe!', move: 'hop', voice: 'laugh', skin: '#7fbe3c', head: 'chin', wear: ['vest', '#8a5a2b', '#5a3a18'], eyes: 'wide', brows: 'raised', browColor: '#3a5a14', mouth: 'fangs', back: pointyEars('#7fbe3c'), face: () => path('M60 62C50 76 52 82 60 82Q66 82 66 78', 'none', '#4a7a1c', 3), top: both(hair('#e05a1a', 'M46 26L50 2L58 16L64 -2L68 18L78 8L74 28Q60 20 46 26z'), headband('#c8232c', '#ffd23f')), hands: [['point', 100, 92, 28]] },
    { name: 'Lich Please', line: 'I have been dead longer than this turn.', move: 'float', voice: 'smug', skin: '#e4dcc4', head: 'jaw', wear: ['robe', '#3a1a5a', '#7fe8a0'], eyes: 'glow', iris: '#7fe8a0', brows: 'cocked', browColor: '#6a5a3a', mouth: 'grit', face: skull('#e4dcc4'), back: hood('#2a1440'), top: crown('#7fe8a0'), hands: [['palm', 16, 96, -14]] },
    { name: 'Slime Time', line: 'Blorp.', move: 'pulse', voice: 'laugh', skin: '#4fd47a', body: slimeBody, eyes: 'beady', mouth: 'tongue', face: blush },
    { name: 'Vampire Vic', line: 'Lifelink, darling.', move: 'nod', voice: 'smug', skin: '#d8cbe0', head: 'chin', wear: ['suit', '#1c1424', '#b0102a'], eyes: 'wink', iris: '#d4172a', brows: 'cocked', browColor: '#14101a', mouth: 'fangs', ears: true, nose: true, back: (p) => path('M14 120C2 82 12 56 28 54L40 96zM106 120C118 82 108 56 92 54L80 96z', p.fall('#8a0c24')), top: hair('#14101a', 'M24 54C18 22 40 14 60 16C82 14 102 24 96 54C90 34 78 30 66 30L60 46L54 30C40 30 30 36 24 54z'), fx: holding(potion, 100, 92, 12), hands: [['hold', 100, 108]] },
    { name: 'Sleepy Dragon', line: 'Wake me on your turn.', move: 'pulse', voice: 'cry', skin: '#e85a3a', head: 'wide', eyes: 'shut', mouth: 'oh', back: both(horns('#f0e0b8'), (p) => path('M22 66L2 50L10 72L0 82L22 86zM98 66L118 50L110 72L120 82L98 86z', p.fall('#c8341e'))), face: (p) => oval(60, 76, 26, 17, p.ball('#ff8a5a')) + oval(51, 70, 3, 4, INK, 'none', 0) + oval(69, 70, 3, 4, INK, 'none', 0), top: () => path('M50 28l5 -12l5 10l5 -12l5 14', '#ffd23f', INK, 2), fx: both(zzz, () => group('e-pop', circle(78, 86, 9, '#cfeeff', '#4a8ab8', 2) + circle(75, 83, 2.4, '#ffffff', 'none', 0))) },
    { name: 'Mimic Mike', line: 'Surprise.', move: 'jolt', voice: 'shock', skin: '#b8763a', body: chestBody, face: () => group('e-pop', circle(42, 30, 9, '#ffe45e') + oval(42, 30, 2.4, 7, INK, 'none', 0) + circle(78, 30, 9, '#ffe45e') + oval(78, 30, 2.4, 7, INK, 'none', 0)) + path('M30 18L54 26M90 18L66 26', 'none', INK, 5), eyes: undefined, mouth: undefined },
    { name: 'Phantom Pat', line: 'Did you see that?', move: 'float', voice: 'shock', skin: '#dfe6ff', body: ghostBody, eyes: 'wide', brows: 'worried', browColor: '#6a74b0', mouth: 'oh', face: blush, fx: bang, hands: [['palm', 14, 84, -28, '#dfe6ff'], ['palm', 106, 84, 28, '#dfe6ff']] },
    { name: 'Salty Merfolk', line: 'That was a misplay and you know it.', move: 'shake', voice: 'rage', skin: '#4ab8b0', head: 'jaw', wear: ['armor', '#2a6a7a', '#ffd23f'], eyes: 'slit', iris: '#ffd23f', brows: 'angry', browColor: '#0c4a48', mouth: 'frown', back: (p) => path('M28 70L2 46L10 64L0 70L12 78L6 92L32 86zM92 70L118 46L110 64L120 70L108 78L114 92L88 86z', p.fall('#2a8a9a')), top: hair('#1a5a8a', 'M40 32L34 6L48 18L52 -2L62 16L74 -2L74 20L90 10L80 34Q60 24 40 32z'), face: () => path('M32 74q6 2 8 8M88 74q-6 2 -8 8', 'none', '#1a6a66', 2), fx: steam },
  ],
  scrolls: [
    { name: 'Sweetroll Thief', line: 'Someone stole it? Who would do that?', move: 'nod', voice: 'smug', skin: '#e8b894', head: 'chin', wear: ['robe', '#3a2a22', '#8a6a3a'], eyes: 'side', brows: 'cocked', mouth: 'smirk', nose: true, back: hood('#4a3426'), face: () => soft('M28 46Q60 38 92 46L92 54Q60 46 28 54z', '#14100c', 0.35), fx: both(holding(sweetroll, 92, 96, -10), sparks), hands: [['hold', 92, 112]] },
    { name: 'Arrow to the Knee', line: 'I used to block, once.', move: 'sway', voice: 'cry', skin: '#e0a882', head: 'jaw', wear: ['armor', '#6a7488', '#8a1c24'], eyes: 'tired', iris: '#4a6a8a', brows: 'worried', browColor: '#6a3a1a', mouth: 'frown', nose: true, face: both(beard('#8a5a2b'), moustache('#8a5a2b'), stitchScar(76, 62)), top: ironHelm('#8a94a8', null), fx: both(holding(arrow, 92, 104, -12), sweat) },
    { name: 'Fus Ro Dude', line: 'FUS! RO! DAH!', move: 'jolt', voice: 'rage', skin: '#f0b890', head: 'jaw', wear: ['fur', '#6a4a2a', '#c8a878'], eyes: 'squint', brows: 'angry', browColor: '#8a5a10', mouth: 'shout', face: both(beard('#d8a84a'), moustache('#d8a84a'), warPaint('#3a6a9a')), top: ironHelm('#7a8494', '#efe6d0'), fx: () => group('e-puff', [18, 28, 38].map((r) => path(`M${60 - r} 110Q${60} ${110 + r * 0.6} ${60 + r} 110`, 'none', '#bfe4ff', 4)).join('') + path('M6 70l-6 -4M8 86H0M114 70l6 -4M112 86h8', 'none', '#bfe4ff', 4)) },
    { name: 'Cheese Lord', line: 'Cheese. For everyone.', move: 'bounce', voice: 'laugh', skin: '#f0c4a0', head: 'soft', wear: ['suit', '#6a2a8a', '#ffd23f'], eyes: 'wide', brows: 'raised', browColor: '#9a9aa8', mouth: 'grin', nose: true, ears: true, face: both(moustache('#d8d8e4'), () => path('M52 92Q60 112 68 92z', '#d8d8e4', INK, 2)), top: topHat('#4a1a6a', '#e8a81c'), fx: both(holding(cheese, 94, 96, -8), confetti), hands: [['hold', 94, 112]] },
    { name: 'Lydia Sighs', line: 'I am sworn to carry your burdens.', move: 'sway', voice: 'smug', skin: '#eab892', head: 'chin', wear: ['armor', '#5a6478', '#c9a04a'], eyes: 'tired', iris: '#5a3a1a', brows: 'flat', browColor: '#3a1c10', mouth: 'pout', nose: true, back: hair('#3a1c10', 'M20 98C10 40 26 18 60 18C94 18 110 40 100 98L86 92L84 48H36L34 92z'), top: ironHelm('#8a94a8', '#d8d0b8'), fx: holding(towerShield, 98, 98, 8) },
    { name: 'Curious Khajiit', line: 'This one has wares.', move: 'nod', voice: 'smug', skin: '#c8975a', head: 'wide', wear: ['robe', '#2a6a5a', '#e8c15a'], eyes: 'slit', iris: '#9ae04a', brows: 'cocked', browColor: '#5a3a14', mouth: 'smirk', back: catEars('#c8975a', '#e8a0a0'), face: both(catMuzzle('#c8975a'), () => path('M60 24v12M46 27l4 10M74 27l-4 10', 'none', '#6a4418', 3.6)), top: () => circle(100, 40, 6, 'none', '#f0b828', 3), fx: both(holding(coinStack, 98, 100, 0), money), hands: [['hold', 98, 114]] },
    { name: 'Argonian Grin', line: 'Tail up, spirits up.', move: 'hop', voice: 'laugh', skin: '#5fa45a', head: 'chin', wear: ['vest', '#8a6a3a', '#4a3418'], eyes: 'slit', iris: '#ffb22e', brows: 'raised', browColor: '#2a5a28', mouth: 'grin', back: horns('#c8b884', -4), face: both(lizardMuzzle('#5fa45a'), () => [[32, 46], [38, 40], [88, 46], [82, 40]].map(([x, y]) => path(`M${x} ${y}q4 -4 8 0`, 'none', '#2a5a28', 2)).join('')), top: (p) => path('M46 28L50 4L58 18L62 0L68 18L76 6L74 30Q60 22 46 28z', p.fall('#e0563a')), hands: [['thumb', 100, 92, 8]] },
    { name: 'Guard of the Hold', line: 'Stop right there.', move: 'shake', voice: 'rage', skin: '#e0ac84', head: 'jaw', wear: ['uniform', '#8a1c24', '#c8d2e0'], eyes: 'squint', brows: 'angry', mouth: 'flat', nose: true, face: moustache('#4a2c14'), top: ironHelm('#6a7488', null), fx: holding(torch, 100, 86, 8), hands: [['hold', 100, 106], ['palm', 16, 92, -10, '#8a94a8']] },
    { name: 'Daedric Deal', line: 'Sign here. It is fine.', move: 'float', voice: 'smug', skin: '#c9363f', head: 'chin', wear: ['suit', '#1a0c10', '#ffb22e'], eyes: 'glow', iris: '#ffb22e', brows: 'cocked', browColor: '#3a0408', mouth: 'fangs', back: horns('#2a1a1c', 2), face: () => path('M32 40l8 12M88 40l-8 12M60 26v10', 'none', '#5a060c', 3.4) + path('M52 100L60 116L68 100', '#2a0c10', INK, 2), fx: both(holding(scroll, 98, 94, 10), () => group('e-twinkle', path('M12 100C4 90 12 84 10 74C22 84 24 94 18 102z', '#ff5a1a', INK, 2))) },
    { name: 'Greybeard Hush', line: '...', move: 'pulse', voice: 'smug', skin: '#d8b494', head: 'tall', wear: ['robe', '#5a5a66', '#c8ccd4'], eyes: 'shut', brows: 'flat', browColor: '#e8ecf4', mouth: 'flat', back: hood('#4a4a56'), face: both(beard('#e0e4ec', true), moustache('#e0e4ec')), fx: () => group('e-float', word('. . .', 96, 22, 24, '#cfe0ff')), hands: [['point', 76, 100, -26]] },
    { name: 'Skeever Scare', line: 'Get it away!', move: 'shake', voice: 'shock', skin: '#e8b894', head: 'round', wear: ['tunic', '#6a5a3a', '#c8b070'], eyes: 'wide', brows: 'worried', mouth: 'shout', ears: true, top: hair('#a86a2a', 'M26 46L22 14L36 30L40 6L52 26L62 2L70 26L84 8L84 32L98 18L94 48C82 34 40 34 26 46z'), fx: both(sweat, (p) => group('e-prop', place(98, 102, 1, -6, path('M-16 8C-18 -8 0 -14 10 -6L22 0L10 8z', p.ball('#8a7466')) + circle(0, -8, 6, '#b89a8a') + circle(10, -2, 2, '#ff3b4a', 'none', 0) + path('M-16 8q-14 2 -12 -10', 'none', '#c8949a', 3)))), hands: [['palm', 16, 90, -30]] },
    { name: 'Draugr Morning', line: 'Five more centuries.', move: 'sway', voice: 'cry', skin: '#8fa08a', head: 'jaw', wear: ['fur', '#4a4a3a', '#8a8a6a'], eyes: 'glow', iris: '#7fd6ff', brows: 'worried', browColor: '#3a4a38', mouth: 'oh', face: both(skull('#8fa08a'), stitchScar(30, 66)), top: ironHelm('#5a5248', '#a89878'), fx: both(zzz, holding((p) => path('M-12 -10H10V14H-12z', p.metal('#8a8a84')) + path('M10 -6Q22 -4 10 8', 'none', '#8a8a84', 4) + group('e-float', path('M-6 -14q-5 -5 0 -10M5 -14q-5 -5 0 -10', 'none', '#e8ecff', 2.4)), 20, 100)) },
    { name: 'Mead Hall Bard', line: 'This one is about you.', move: 'sway', voice: 'laugh', skin: '#f4c195', wear: ['tunic', '#2a7a5a', '#e8c15a'], eyes: 'happy', brows: 'raised', browColor: '#a8641a', mouth: 'laugh', face: blush, back: hair('#c8781e', 'M24 80C10 40 28 14 60 14C92 14 110 40 96 80L86 50H34z'), top: (p) => hair('#c8781e', FRINGE)(p) + path('M28 34C34 8 80 6 96 30Q70 20 28 34z', p.fall('#2a7a5a')) + path('M86 18C96 2 110 0 116 2C108 8 100 16 92 24z', '#e8243c', INK, 2), fx: both(notes, holding(lute, 88, 100, -8)), hands: [['hold', 70, 108]] },
  ],
  hoops: [
    { name: 'Buckets Benny', line: 'Cash. Again.', move: 'bounce', voice: 'laugh', skin: '#8a5636', wear: ['jersey', '#552583', '#fdb927'], mouth: 'grin', brows: 'raised', browColor: '#1a0c06', ears: true, nose: true, face: both(shades('#14141c'), () => path('M50 98q10 6 20 0', 'none', '#2a1408', 5)), top: both(hair('#140a06', 'M27 44C28 18 46 14 60 14C76 14 92 20 93 44C82 30 38 30 27 44z'), headband('#fdb927', '#552583')), fx: holding(ball, 98, 94, -10), hands: [['point', 18, 90, -18]] },
    { name: 'Brick City', line: 'That rim is crooked.', move: 'shake', voice: 'cry', skin: '#b8603a', head: 'jaw', wear: ['jersey', '#8a1c24', '#ffffff'], eyes: 'shut', brows: 'worried', browColor: '#3a140a', mouth: 'grit', ears: true, face: () => path('M26 46H94M30 34H90M44 24V34M74 24V34M58 34V46M36 46V56M84 46V56M32 82H88M50 82V96M74 82V96', 'none', '#7a3018', 2.4), fx: both(sweat, holding((p) => path('M-16 -8H16V10H-16z', p.fall('#c0603a')) + path('M-16 1H16M-4 -8V1M6 1V10', 'none', '#f4e4d0', 2), 100, 100, 14)) },
    { name: 'Ankle Breaker', line: 'Sit down.', move: 'sway', voice: 'smug', skin: '#a86a44', head: 'chin', wear: ['jersey', '#101418', '#ff2a4a'], eyes: 'wink', brows: 'cocked', browColor: '#1a0c06', mouth: 'tongue', ears: true, nose: true, top: (p) => [30, 38, 46, 54, 62, 70, 78, 86].map((x, i) => path(`M${x} 30q${i % 2 ? 8 : -8} -14 ${i < 4 ? -4 : 4} -26q9 8 4 28z`, p.fall('#1a0e08'), INK, 2)).join('') + headband('#ff2a4a', '#ffffff')(p), fx: both(holding(sneaker, 94, 100, -14), sparks), hands: [['hold', 94, 112]] },
    { name: 'Coach Losing It', line: 'ARE YOU KIDDING ME?', move: 'shake', voice: 'rage', skin: '#f08a7a', head: 'jaw', wear: ['suit', '#2a3040', '#e0323c'], eyes: 'squint', brows: 'angry', browColor: '#6a6a72', mouth: 'shout', ears: true, nose: true, face: () => path('M46 28q14 -4 28 0M50 34q10 -3 20 0', 'none', '#a84a3a', 2.4), top: (p) => path('M24 52C18 30 30 24 36 28C30 36 30 42 30 50zM96 52C102 30 90 24 84 28C90 36 90 42 90 50z', p.fall('#8a8a94')), fx: both(angerMark, steam, holding(clipboard, 100, 98, 18)), hands: [['fist', 18, 96, -20]] },
    { name: 'Ref Is Blind', line: 'I saw nothing.', move: 'nod', voice: 'smug', skin: '#e8b894', wear: ['stripes', '#ffffff', '#14141c'], brows: 'flat', browColor: '#4a3a2a', mouth: 'whistle', ears: true, nose: true, face: shades('#14141c'), top: cap('#1c1c24', '#ffffff'), fx: holding(whistle, 62, 100, 0, 0.8), hands: [['palm', 102, 88, 16]] },
    { name: 'Ring Counter', line: 'Count them.', move: 'nod', voice: 'smug', skin: '#7a4a2c', head: 'tall', wear: ['jersey', '#c8a02a', '#ffffff'], mouth: 'smirk', brows: 'raised', browColor: '#140a04', ears: true, nose: true, face: both(shades('#4a2a6a'), () => path('M44 96q16 14 32 0', 'none', '#1a0c04', 6)), top: crown('#4a9dff'), fx: holding(ringProp, 98, 72, 8), hands: [['point', 99, 98, 4]] },
    { name: 'Mascot Mayhem', line: 'T-shirt cannon loaded!', move: 'hop', voice: 'laugh', skin: '#ff9a2a', head: 'wide', wear: ['jersey', '#1746a2', '#ffffff'], eyes: 'wide', brows: 'raised', browColor: '#8a3a00', mouth: 'laugh', back: roundEars('#ff9a2a', '#ffd9a0'), face: (p) => oval(60, 76, 30, 20, p.ball('#ffe4c0')) + oval(60, 68, 8, 5.4, INK, 'none', 0), top: hair('#ff6a10', 'M46 30L44 6L54 18L60 0L68 18L78 8L74 30Q60 22 46 30z'), fx: both(confetti, holding(tshirtCannon, 96, 98, -6)) },
    { name: 'Bench Mob', line: 'Towel waving intensifies.', move: 'jolt', voice: 'shock', skin: '#c98a5a', wear: ['hoodie', '#e0323c', '#ffffff'], eyes: 'wide', brows: 'raised', mouth: 'shout', ears: true, top: both(hair('#2a140a', 'M28 46C22 22 44 12 60 14C78 12 98 22 92 46C86 32 34 32 28 46z'), headband('#ffffff', '#e0323c')), fx: both(bang, holding(towel, 101, 54, 18)), hands: [['hold', 101, 76, 16], ['fist', 18, 96, -18]] },
    { name: 'Airball Ahmed', line: 'Wind took it.', move: 'sway', voice: 'cry', skin: '#a87048', head: 'tall', wear: ['jersey', '#0a7a6a', '#ffffff'], eyes: 'dead', brows: 'worried', browColor: '#1a0c06', mouth: 'wavy', ears: true, nose: true, top: hair('#1a0e08', 'M32 40C28 4 46 -2 62 0C82 -2 94 12 88 40C76 24 44 24 32 40z'), fx: both(sweat, holding(ball, 16, 22, 30, 0.7), () => group('e-float', path('M28 20q10 -8 20 -2M30 30q8 -6 16 -1', 'none', '#cfe0ff', 3))) },
    { name: 'Good Game Gigi', line: 'Well played.', move: 'bounce', voice: 'laugh', skin: '#f0b890', head: 'chin', wear: ['jersey', '#ff6ac1', '#ffffff'], eyes: 'happy', brows: 'raised', browColor: '#8a4a1a', mouth: 'smile', face: both(blush, () => freckles('#f0b890')), back: hair('#a8541a', 'M28 40C0 40 0 92 16 104C14 84 24 72 30 66zM92 40C120 40 120 92 104 104C106 84 96 72 90 66z'), top: both(hair('#a8541a', FRINGE), cap('#2a4ab0', '#ffd23f')), fx: flash('GG', '#7dff8a'), hands: [['thumb', 18, 94, -8]] },
    { name: 'Triple Double Dee', line: 'Points, boards, dimes.', move: 'pulse', voice: 'smug', skin: '#8a5a3a', wear: ['jersey', '#006bb6', '#f58426'], eyes: 'star', brows: 'cocked', browColor: '#140a04', mouth: 'smirk', ears: true, nose: true, top: both(hair('#140a06', 'M27 44C24 10 48 6 60 8C74 6 98 12 93 44C82 26 38 26 27 44z'), headband('#f58426', '#ffffff')), fx: both(holding(trophyProp, 98, 92, 8), () => group('e-pop', word('3×2', 20, 24, 20, '#ffd23f'))), hands: [['hold', 98, 110]] },
    { name: 'Flop Artist', line: 'He touched me!', move: 'jolt', voice: 'shock', skin: '#ffc9a0', head: 'soft', wear: ['jersey', '#f2f2f6', '#1746a2'], eyes: 'spiral', brows: 'worried', mouth: 'shout', ears: true, top: both(hair('#f0c050', 'M26 48C18 18 46 8 70 14C100 14 104 36 96 52C84 30 56 44 26 48z'), headband('#1746a2', '#ffffff')), fx: both(tears, () => group('e-twinkle', star(14, 22, 9, '#ffd23f') + star(106, 18, 7, '#ffd23f') + star(100, 48, 5, '#ffd23f'))), hands: [['palm', 14, 80, -46], ['palm', 106, 80, 46]] },
  ],
  usa: [
    { name: 'Uncle Stan', line: 'I want YOU to concede.', move: 'nod', voice: 'smug', skin: '#f0c0a0', head: 'tall', wear: ['suit', '#1d3a8a', '#c8102e'], eyes: 'open', iris: '#3a6ae0', brows: 'angry', browColor: '#f4f4fa', mouth: 'flat', nose: true, back: hair('#f4f4fa', 'M30 46C14 50 14 78 28 86L36 60zM90 46C106 50 106 78 92 86L84 60z'), face: () => path('M50 94Q60 100 70 94Q68 112 60 118Q52 112 50 94z', '#f4f4fa'), top: topHat('#f4f4fa', '#1d3a8a'), hands: [['point', 96, 100, -34]] },
    { name: 'Lady Liberty Lol', line: 'Give me your tired hands.', move: 'float', voice: 'laugh', skin: '#8fd4b4', head: 'chin', wear: ['dress', '#6fbc9c', '#4a9a7c'], eyes: 'happy', brows: 'raised', browColor: '#2a6a52', mouth: 'laugh', back: hair('#5aa888', 'M24 76C12 36 30 18 60 18C90 18 108 36 96 76L84 50H36z'), top: (p) => [-62, -31, 0, 31, 62].map((a) => place(60, 40, 1, a, path('M-5 -18L0 -44L5 -18z', p.fall('#8fdcc0')))).join('') + path('M30 36Q60 22 90 36L88 46Q60 34 32 46z', p.fall('#6fbc9c')) + [44, 60, 76].map((x) => circle(x, x === 60 ? 34 : 37, 2.6, '#d8fff0', INK, 1.2)).join(''), fx: holding(torch, 101, 56, 6), hands: [['hold', 101, 76, 0]] },
    { name: 'Howdy Hank', line: 'Yeehaw, partner.', move: 'hop', voice: 'laugh', skin: '#d8986a', head: 'jaw', wear: ['vest', '#c8102e', '#6a4424'], eyes: 'wink', brows: 'raised', browColor: '#4a2408', mouth: 'grin', nose: true, ears: true, face: both(moustache('#6a3a14'), () => path('M48 100l2 2M56 104l2 1M66 104l2 -1M72 100l2 -2', 'none', '#8a5a3a', 2)), top: cowboyHat('#a8702e'), fx: () => group('e-prop', oval(100, 90, 14, 9, 'none', '#d8b478', 4, -20) + path('M92 96Q84 110 92 118', 'none', '#d8b478', 4)), hands: [['hold', 92, 104]] },
    { name: 'Eagle Eye', line: 'SCREEEE.', move: 'jolt', voice: 'rage', skin: '#f8f6ee', head: 'round', wear: ['fur', '#5a3418', '#f8f6ee'], eyes: 'slit', iris: '#ffc21f', brows: 'angry', browColor: '#8a8474', top: () => path('M36 30l-6 -14l14 8l2 -18l10 16l10 -16l2 18l14 -8l-6 14', '#ffffff', INK, 2.4), face: (p) => group('e-mouth', path('M44 70C50 62 70 62 76 70C84 86 72 94 66 102Q68 88 60 86C50 86 42 80 44 70z', p.ball('#ffc21f')) + path('M48 86Q60 90 66 88Q62 100 54 98z', p.fall('#e8a010')) + oval(53, 72, 2, 2.8, INK, 'none', 0) + oval(67, 72, 2, 2.8, INK, 'none', 0)), fx: () => group('e-puff', path('M12 76l-10 -4M14 90H2M108 76l10 -4M106 90h12', 'none', '#ffd23f', 4.4)) },
    { name: 'Founding Grandpa', line: 'Read the card.', move: 'nod', voice: 'smug', skin: '#f0c8ac', head: 'soft', wear: ['uniform', '#23305a', '#e8c15a'], eyes: 'open', iris: '#4a6a8a', brows: 'cocked', browColor: '#c8c8d4', mouth: 'frown', nose: true, back: hair('#e8e8f0', 'M28 36C4 44 8 66 20 68C8 80 20 96 34 90L38 56zM92 36C116 44 112 66 100 68C112 80 100 96 86 90L82 56z'), face: glasses, top: tricorn('#23305a', '#e8c15a'), fx: holding(scroll, 96, 100, -8), hands: [['hold', 96, 114]] },
    { name: 'Grandma Apple Pie', line: 'You did your best, sweetie.', move: 'sway', voice: 'laugh', skin: '#f4c8b0', head: 'soft', wear: ['dress', '#4a8ac8', '#e0323c'], eyes: 'happy', brows: 'raised', browColor: '#9a9aa8', mouth: 'smile', face: both(blush, glasses), back: (p) => circle(60, 16, 17, p.ball('#e0e0ec')) + path('M48 10q12 -8 24 0M46 18q14 -6 28 0', 'none', '#a8a8b8', 2), top: hair('#e0e0ec', 'M24 56C18 26 40 18 60 24C80 18 102 26 96 56C86 34 68 32 60 34C52 32 34 34 24 56z'), fx: both(hearts, holding(pie, 90, 102, 0)), hands: [['hold', 72, 112], ['hold', 108, 112]] },
    { name: 'Florida Man', line: 'Watch this.', move: 'shake', voice: 'laugh', skin: '#ff8a70', head: 'jaw', wear: ['tunic', '#1ab8b0', '#ff6ac1'], mouth: 'grin', brows: 'raised', browColor: '#a86a1a', ears: true, nose: true, face: both(shades('#ff9a2a'), () => path('M46 100l2 3M56 105l1 3M66 105l1 3M74 99l3 2', 'none', '#8a4a2a', 2)), top: both(hair('#e8b040', 'M28 46L20 22L34 32L36 8L48 26L60 4L68 26L82 8L84 32L100 22L92 46C80 34 40 34 28 46z'), () => path('M28 42Q60 32 92 42', 'none', '#1ab8b0', 5)), fx: (p) => group('e-prop', place(98, 100, 1, -12, path('M-22 0Q-4 -16 16 -6L26 -2L16 4Q-4 12 -22 0z', p.ball('#4fae4a')) + path('M2 -1L24 -2', 'none', INK, 2) + path('M6 -2l3 4l3 -4l3 4l3 -4', 'none', '#ffffff', 1.6) + circle(6, -9, 3.4, '#ffe45e') + path('M-12 -8l4 -6l4 6M-4 -10l4 -6l4 6', '#3a8a38', INK, 1.4))) },
    { name: 'Lone Star Larry', line: 'Everything is bigger here.', move: 'bounce', voice: 'laugh', skin: '#d89a6a', head: 'wide', wear: ['vest', '#f4ead0', '#8a4a1a'], eyes: 'happy', brows: 'raised', browColor: '#5a2a08', mouth: 'laugh', ears: true, nose: true, face: moustache('#7a3a10'), top: cowboyHat('#f0e8d8'), fx: holding(star5, 98, 98, 10), hands: [['thumb', 18, 96, -8]] },
    { name: 'Bison Stare', line: 'Do not pet.', move: 'pulse', voice: 'rage', skin: '#6a4424', head: 'jaw', eyes: 'beady', brows: 'flat', browColor: '#1a0c04', back: both((p) => circle(60, 52, 48, p.ball('#3a2410')), horns('#e8dcc0', 4)), top: (p) => path('M28 40C24 14 44 18 46 8C56 18 64 6 72 14C82 10 100 22 92 40Q76 30 60 38Q44 30 28 40z', p.ball('#4a2c14')), face: (p) => oval(60, 82, 30, 19, p.ball('#8a6444')) + oval(48, 80, 5, 7, '#1a0c04', 'none', 0) + oval(72, 80, 5, 7, '#1a0c04', 'none', 0) + path('M46 94H74', 'none', INK, 3.4) + path('M50 108q4 10 10 12q6 -2 10 -12z', '#3a2410', INK, 2.4), fx: () => group('e-puff', circle(32, 96, 8, '#f0f0f6') + circle(88, 96, 8, '#f0f0f6')) },
    { name: 'Moon Walker', line: 'One small step.', move: 'float', voice: 'shock', skin: '#e8b894', wear: ['uniform', '#eef0f6', '#e0323c'], eyes: 'star', brows: 'raised', mouth: 'oh', back: (p) => circle(60, 58, 50, p.fall('#dfe7f2'), INK, 3) + circle(60, 58, 43, '#1a2a4a', INK, 2.6), top: () => path('M24 40Q34 20 56 18M92 78q-6 12 -16 18', 'none', '#ffffff', 4.4, ' opacity="0.8"') + circle(14, 62, 7, '#e0323c') + circle(106, 62, 7, '#4a9dff'), fx: holding(rocket, 101, 98, 26, 0.85) },
    { name: 'Fireworks Franny', line: 'Ooooh. Aaaah.', move: 'jolt', voice: 'shock', skin: '#f0b890', head: 'chin', wear: ['stripes', '#ffffff', '#c8102e'], eyes: 'star', brows: 'raised', browColor: '#6a2a08', mouth: 'oh', face: blush, back: hair('#d8461a', 'M26 44C2 50 6 90 20 100C18 80 26 70 30 66zM94 44C118 50 114 90 100 100C102 80 94 70 90 66z'), top: both(hair('#d8461a', FRINGE), () => star(36, 24, 9, '#ffd23f') + star(84, 24, 9, '#4a9dff')), fx: both(sparks, holding(sparkler, 100, 92, 0)), hands: [['hold', 90, 112]] },
    { name: 'Tea Party Tom', line: 'Overboard with it.', move: 'shake', voice: 'rage', skin: '#d89a70', head: 'jaw', wear: ['uniform', '#6a2418', '#e8c15a'], eyes: 'squint', brows: 'angry', mouth: 'grit', nose: true, back: hair('#4a2c14', 'M28 44C10 60 14 90 26 96L36 62zM92 44C110 60 106 90 94 96L84 62z'), top: tricorn('#3a2418', '#d8b060'), fx: both(angerMark, holding(teaCrate, 94, 96, -16), () => group('e-drop', path('M100 116q6 8 0 10q-6 -2 0 -10z', '#4a9dff', INK, 1.6))), hands: [['hold', 80, 110], ['hold', 108, 106]] },
      ],
};

function draw(look: Look, key: string): string {
  const p = new Paints(key);
  const skin = look.skin;
  const parts = [
    look.back?.(p) ?? '',
    look.wear ? clothes(p, ...look.wear) : '',
    look.body ? look.body(p) : (look.ears ? humanEars(p, skin) : '') + head(p, look.head ?? 'round', skin),
    look.face?.(p) ?? '',
    look.eyes ? eyes(look.eyes, skin, look.iris ?? '#5a3a1a') : '',
    look.brows ? brows(look.brows, look.browColor ?? tone(skin, -0.6)) : '',
    look.nose ? nose(skin) : '',
    look.mouth ? mouth(look.mouth) : '',
    look.top?.(p) ?? '',
    look.fx?.(p) ?? '',
    ...(look.hands ?? []).map(([gesture, x, y, turn = 0, glove]) => place(x, y, 1, turn, hand(p, gesture, glove ?? skin))),
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -8 124 130" class="emote emote-${look.move}" role="img" aria-label="${look.name}">${p}${group('e-all', parts)}</svg>`;
}

const rarities = spread(50);

export const EMOTES: readonly Emote[] = (Object.keys(CAST) as Flavour[])
  .flatMap((flavour) => CAST[flavour].map((look) => ({ flavour, look })))
  .map(({ flavour, look }, i) => {
    const slug = look.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
      id: `emote-${slug}`,
      name: look.name,
      // A stride through the sorted tiers, so every theme has some of each.
      rarity: rarities[(i * 13 + 5) % 50]!,
      blurb: look.line,
      flavour,
      sound: `voice-${look.voice}`,
      svg: draw(look, slug),
    };
  });
