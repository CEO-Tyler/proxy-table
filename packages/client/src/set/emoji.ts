// The emojis: seven characters a theme in ten moods, drawn at the quality of their rarity.
import type { Rarity } from '../cosmetics/types.js';
import { QUALITY } from './names.js';
import { SLOTS_OF_ONE_TYPE, type SetTheme, type Slot } from './spec.js';

export interface Emote {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  svg: string;
  flavour: SetTheme;
  /** Which of the voices in sounds.ts it makes. */
  sound: string;
}

const INK = '#1a0e08';
const path = (d: string, fill: string, stroke = INK, width = 2.6): string => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const circle = (x: number, y: number, r: number, fill: string, stroke = INK, width = 2.6): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const oval = (x: number, y: number, rx: number, ry: number, fill: string, stroke = INK, width = 2.6): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const line = (d: string, color = INK, width = 3.4): string => path(d, 'none', color, width);
const star = (x: number, y: number, r: number, fill: string): string =>
  path(`M${Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const k = i % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`;
  }).join('L')}z`, fill, INK, 1.4);
const both = (one: (side: 1 | -1) => string): string => one(1) + one(-1);

/** Skin, then what goes behind the head and what goes on it. */
interface Character {
  name: string;
  skin: string;
  back?: string;
  top: string;
}

const horns = (color: string): string => both((s) => path(`M${60 + s * 26} 36Q${60 + s * 56} 32 ${60 + s * 48} 2Q${60 + s * 40} 22 ${60 + s * 16} 24z`, color));
const band = (color: string): string => path('M25 38Q60 26 95 38L96 48Q60 37 24 48z', color);
const beard = (color: string): string => path('M26 68C30 116 90 116 94 68C82 84 72 76 60 76S38 84 26 68z', color);
const topHat = (color: string, trim: string): string => path('M36 34L34 -2Q60 -8 86 -2L84 34z', color) + path('M35 24Q60 30 85 24L84 34Q60 40 36 34z', trim) + oval(60, 35, 38, 6, color);
const spikes = (color: string): string => [-48, -24, 0, 24, 48].map((a) => `<g transform="rotate(${a} 60 62)">${path('M54 22L60 -4L66 22z', color)}</g>`).join('') + path('M28 38Q60 22 92 38L90 46Q60 34 30 46z', color);
const hood = (color: string): string => path('M14 100C2 26 34 6 60 5S118 26 106 100L92 94C102 44 84 30 60 30S18 44 28 94z', color);
const ears = (color: string, inner: string): string => both((s) => path(`M${60 + s * 34} 42L${60 + s * 40} 0L${60 + s * 8} 24z`, color) + path(`M${60 + s * 31} 32L${60 + s * 34} 12L${60 + s * 18} 24z`, inner, inner, 1));
const crown = (color: string): string => path('M30 32L26 4L44 18L60 -4L76 18L94 4L90 32Q60 24 30 32z', color) + circle(60, 22, 4, '#e3233b');
const hair = (color: string): string => path('M24 52C18 16 46 8 60 12C78 6 104 18 96 52C86 32 70 34 60 34S34 32 24 52z', color);

export const CHARACTERS: Record<SetTheme, readonly Character[]> = {
  hoops: [
    { name: 'Ball', skin: '#f0862a', top: line('M60 12V112M14 62H106M28 28Q52 62 28 98M92 28Q68 62 92 98', '#5a2a06', 2) },
    { name: 'Baller', skin: '#a86a44', top: hair('#1a0e08') + band('#e3233b') },
    { name: 'King', skin: '#8a5a3b', top: band('#f8f8fc') + beard('#1c100a') },
    { name: 'Coach', skin: '#f0c0a0', top: hair('#8a8a94') + line('M44 108L60 118L76 108', '#c8102e', 3) + circle(60, 119, 5, '#c8d0e0') },
    { name: 'Ref', skin: '#d8986a', top: path('M28 36C26 6 94 6 92 36z', '#1a1a22') + line('M42 16V34M60 12V32M78 16V34', '#f4f4f8', 5) + path('M26 36H104L96 44H34z', '#1a1a22') },
    { name: 'Mascot', skin: '#6a5248', back: both((s) => circle(60 + s * 50, 56, 13, '#6a5248')), top: path('M40 74Q60 60 80 74Q84 104 60 106Q36 104 40 74z', '#c8a48c') + band('#fdb927') },
    { name: 'Rookie', skin: '#c68642', back: circle(60, 44, 46, '#1c100a'), top: hair('#1c100a') },
  ],
  scrolls: [
    { name: 'Dragon', skin: '#5a6a80', back: horns('#d8ccb0'), top: path('M48 20L60 2L72 20z', '#3a4658') + line('M44 76h6M70 76h6', '#1a0e08', 3) },
    { name: 'Guard', skin: '#e0ac86', back: horns('#e8dcc0'), top: path('M24 50C20 4 100 4 96 50L84 44H66L62 62H58L54 44H36z', '#9aa6b8') },
    { name: 'Khajiit', skin: '#c89a5a', top: ears('#c89a5a', '#7a4a3a') + line('M22 72L2 68M22 78L4 84M98 72L118 68M98 78L116 84', '#f4ecd8', 1.6) },
    { name: 'Argonian', skin: '#5f9a5a', back: both((s) => path(`M${60 + s * 40} 40L${60 + s * 60} 20L${60 + s * 48} 56L${60 + s * 60} 70L${60 + s * 42} 80z`, '#c8502a')), top: path('M46 16L52 0L60 14L68 0L74 16z', '#c8502a') },
    { name: 'Jarl', skin: '#f0c0a0', top: crown('#c8a04a') + beard('#b8702a') },
    { name: 'Mage', skin: '#e8c0a8', top: hood('#2a3a9a') },
    { name: 'Draugr', skin: '#8fa8a0', top: path('M26 42C24 8 96 8 94 42L76 36L60 46L44 36z', '#4a4438') + line('M36 96l10 6M84 96l-10 6', '#3a4a44', 2) },
  ],
  usa: [
    { name: 'Eagle', skin: '#f8f6ee', back: path('M14 90L2 40L30 60zM106 90L118 40L90 60z', '#5a3418'), top: path('M46 72Q60 64 74 72Q76 90 62 98Q62 86 50 84z', '#ffc21f') },
    { name: 'Uncle', skin: '#f0c0a0', top: topHat('#f4f4fa', '#1d3a8a') + star(60, 29, 5, '#fff') + path('M50 100Q60 106 70 100Q66 118 60 122Q54 118 50 100z', '#f4f4fa') },
    { name: 'Cowboy', skin: '#d8986a', top: path('M36 32C34 -4 52 0 60 6C68 0 86 -4 84 32z', '#a8702e') + path('M4 30C16 46 44 32 60 34S104 46 116 30C112 50 84 44 60 44S8 50 4 30z', '#8a5418') },
    { name: 'Liberty', skin: '#8fd4b4', top: spikes('#6fbc9c') },
    { name: 'Abe', skin: '#e0ac86', top: topHat('#1a1a22', '#3a3a46') + path('M26 66C28 118 92 118 94 66C86 96 34 96 26 66z', '#2a1c14') },
    { name: 'George', skin: '#f0c8ac', back: both((s) => circle(60 + s * 46, 60, 13, '#ececf4') + circle(60 + s * 42, 80, 11, '#ececf4')), top: hair('#ececf4') },
    { name: 'Bison', skin: '#6a4424', back: horns('#e8dcc0'), top: path('M30 40C26 12 46 18 48 8C58 18 66 6 74 14C84 10 98 24 90 40Q60 26 30 40z', '#3a2410') + oval(60, 88, 28, 16, '#8a6444') },
  ],
  magic: [
    { name: 'Goblin', skin: '#8fbf4a', back: both((s) => path(`M${60 + s * 36} 48L${60 + s * 62} 26L${60 + s * 44} 74z`, '#8fbf4a')), top: line('M46 22l8 -10l6 10l8 -12', '#3a5a10', 4) },
    { name: 'Wizard', skin: '#f0c8ac', top: path('M26 34C42 16 50 -4 78 -6C70 4 84 14 92 34z', '#3a4ab0') + oval(60, 35, 46, 7, '#2a3a8a') + star(62, 16, 7, '#ffd23f') + beard('#ececf4') },
    { name: 'Elf', skin: '#f4d4b8', back: both((s) => path(`M${60 + s * 38} 56L${60 + s * 60} 30L${60 + s * 42} 74z`, '#f4d4b8')), top: hair('#e8c860') + line('M36 40Q60 28 84 40', '#4fbf7a', 3) },
    { name: 'Zombie', skin: '#9ab08a', top: hair('#3a3a28') + line('M38 24l18 12M42 34l8 -12M82 90l10 8', '#3a4a2a', 2.4) },
    { name: 'Angel', skin: '#f8dcc0', back: both((s) => path(`M${60 + s * 32} 70C${60 + s * 66} 30 ${60 + s * 66} 80 ${60 + s * 56} 104C${60 + s * 46} 90 ${60 + s * 36} 90 ${60 + s * 32} 70z`, '#ffffff')), top: hair('#f0d070') + `<ellipse cx="60" cy="2" rx="28" ry="7" fill="none" stroke="#ffd23f" stroke-width="5"/>` },
    { name: 'Merfolk', skin: '#6ac8d0', back: both((s) => path(`M${60 + s * 38} 50L${60 + s * 62} 40L${60 + s * 52} 60L${60 + s * 62} 76L${60 + s * 40} 76z`, '#2a8a9a')), top: path('M40 22Q50 -2 60 18Q70 -2 80 22z', '#2a8a9a') },
    { name: 'Golem', skin: '#a89c8a', top: line('M34 30l14 10l-4 12M92 70l-12 6l4 14', '#4a4234', 3) + path('M24 40L96 40L90 50H30z', '#7a7060') },
  ],
};

interface Mood {
  name: string;
  line: string;
  move: string;
  voice: 'laugh' | 'cry' | 'rage' | 'smug' | 'shock';
  face: string;
}

const eyes = (one: (x: number, side: 1 | -1) => string): string => one(44, -1) + one(76, 1);
const dot = (x: number, y = 58): string => circle(x, y, 7.5, '#fff') + circle(x, y + 1, 3.6, INK, 'none', 0);

export const MOODS: readonly Mood[] = [
  { name: 'Happy', line: 'Life is good.', move: 'bounce', voice: 'laugh', face: eyes((x) => dot(x)) + line('M42 80Q60 100 78 80') },
  { name: 'Cackling', line: 'I cannot breathe.', move: 'shake', voice: 'laugh', face: eyes((x) => line(`M${x - 8} 60Q${x} 48 ${x + 8} 60`)) + path('M38 76Q60 118 82 76z', '#4a0e0e') + path('M48 93Q60 102 72 93Q60 88 48 93z', '#ff6a7a', 'none', 0) },
  { name: 'Furious', line: 'Say that again.', move: 'shake', voice: 'rage', face: eyes((x) => dot(x, 60)) + eyes((x, s) => line(`M${x - s * 10} 52L${x + s * 10} 44`, INK, 5)) + path('M42 90Q60 72 78 90Q60 84 42 90z', '#4a0e0e') + line('M92 24l12 8M98 18l4 16', '#e3233b', 3) },
  { name: 'Sobbing', line: 'Why me.', move: 'sway', voice: 'cry', face: eyes((x) => line(`M${x - 8} 56Q${x} 66 ${x + 8} 56`)) + eyes((x) => path(`M${x - 4} 66Q${x - 10} 92 ${x} 94Q${x + 8} 90 ${x + 4} 66z`, '#4a9dff', '#1a5ab0', 1.6)) + line('M46 92Q60 80 74 92') },
  { name: 'Smug', line: 'As I expected.', move: 'nod', voice: 'smug', face: eyes((x) => oval(x, 58, 8, 4.5, '#fff') + circle(x + 3, 58, 3, INK, 'none', 0) + line(`M${x - 10} 52H${x + 10}`, INK, 3.4)) + line('M44 84Q66 92 80 74') },
  { name: 'Shocked', line: 'You did WHAT.', move: 'jolt', voice: 'shock', face: eyes((x) => circle(x, 56, 11, '#fff') + circle(x, 56, 3, INK, 'none', 0)) + eyes((x) => line(`M${x - 8} 38Q${x} 32 ${x + 8} 38`)) + oval(60, 89, 9, 13, '#4a0e0e') },
  { name: 'Cool', line: 'No big deal.', move: 'nod', voice: 'smug', face: path('M28 50H58L55 67Q43 74 33 67zM62 50H92L87 67Q77 74 65 67z', '#10121a') + line('M57 53h6', INK, 4) + line('M37 55l8 9M71 55l8 9', '#fff', 2.6) + line('M46 85Q60 93 76 82') },
  { name: 'Sleepy', line: 'Wake me on my turn.', move: 'float', voice: 'smug', face: eyes((x) => line(`M${x - 9} 60H${x + 9}`)) + oval(60, 86, 6, 5, '#4a0e0e') + line('M88 26h12l-12 12h12M104 6h9l-9 9h9', '#8fd0ff', 3) },
  { name: 'Smitten', line: 'That card. Wow.', move: 'pulse', voice: 'laugh', face: eyes((x) => path(`M${x} 68C${x - 16} 56 ${x - 10} 44 ${x} 52C${x + 10} 44 ${x + 16} 56 ${x} 68z`, '#ff3b6a')) + path('M44 80Q60 102 76 80z', '#4a0e0e') },
  { name: 'Deceased', line: 'It was lethal.', move: 'sway', voice: 'cry', face: eyes((x) => line(`M${x - 7} 51l14 14M${x + 7} 51l-14 14`)) + line('M44 86q8 -8 16 0t16 0') + path('M64 88q2 14 10 10q4 -4 0 -12z', '#ff6a7a', INK, 1.8) },
];

function draw(who: Character, mood: number, tier: number, key: string): string {
  const m = MOODS[mood]!;
  const head = oval(60, 62, 46, 50, who.skin, INK, 3);
  const whole = (who.back ?? '') + head + who.top + m.face;
  let body = whole;
  let defs = '';
  if (tier === 0) {
    // Shaky crayon lines.
    defs = `<filter id="w-${key}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="2" seed="${mood + 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="11"/></filter>`;
    body = `<g filter="url(#w-${key})">${whole}</g><g filter="url(#w-${key})" opacity="0.35" transform="translate(3 -2)">${line('M30 40l18 -6M34 52l20 -10M76 96l14 -12M70 100l8 -6', '#e3233b', 4)}</g>`;
  } else if (tier === 1) {
    const rules = Array.from({ length: 10 }, (_, i) => `M-2 ${4 + i * 12}H122`).join('');
    body = `<rect x="-2" y="-8" width="124" height="130" rx="6" fill="#f7f4ea"/>${line(rules, '#9fc0e8', 1)}${line('M12 -8V122', '#e2707a', 1.2)}<g opacity="0.85">${whole.replaceAll(INK, '#1d2a6b')}</g>${line('M84 96l12 -12M90 100l10 -10', '#1d2a6b', 1.4)}`;
  } else if (tier === 2) {
    body = `${whole}<ellipse cx="44" cy="34" rx="12" ry="7" fill="#ffffff" opacity="0.35" transform="rotate(-30 44 34)"/><path d="M96 40Q116 90 72 110Q104 86 96 40z" fill="#000000" opacity="0.18"/>`;
  } else if (tier === 3) {
    // Sampled once every few units and blown back up into blocks. The face is sampled finer, with
    // heavier lines, so the mood survives.
    const blocks = (id: string, cell: number): string => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-2" y="-8" width="126" height="132"><feFlood x="1" y="-5" width="1" height="1"/><feComposite width="${cell}" height="${cell}"/><feTile result="grid"/><feComposite in="SourceGraphic" in2="grid" operator="in"/><feMorphology operator="dilate" radius="${cell / 2}"/></filter>`;
    defs = blocks(`p-${key}`, 6) + blocks(`f-${key}`, 4);
    const heavy = m.face.replace(/stroke-width="([0-9.]+)"/g, (_, w: string) => `stroke-width="${Math.max(5, Number(w) * 1.5)}"`);
    body = `<g filter="url(#p-${key})">${(who.back ?? '') + head + who.top}</g><g filter="url(#f-${key})">${heavy}</g>`;
  } else {
    defs = `<radialGradient id="s-${key}" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.75"/><stop offset="0.45" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.45"/></radialGradient><radialGradient id="g-${key}"><stop offset="0.4" stop-color="${tier === 5 ? '#ffd23f' : '#ff9a2a'}" stop-opacity="0.9"/><stop offset="1" stop-color="#ff3d6e" stop-opacity="0"/></radialGradient>`;
    const glow = `<circle cx="60" cy="60" r="68" fill="url(#g-${key})"><animate attributeName="r" values="62;74;62" dur="1.6s" repeatCount="indefinite"/></circle>`;
    const rays = tier === 5 ? `<g>${Array.from({ length: 14 }, (_, i) => `<path d="M60 60L52 -28L68 -28z" fill="${i % 2 ? '#ffd23f' : '#7ad0ff'}" opacity="0.5" transform="rotate(${(i * 360) / 14} 60 60)"/>`).join('')}<animateTransform attributeName="transform" type="rotate" from="0 60 60" to="360 60 60" dur="9s" repeatCount="indefinite"/></g>` : '';
    const shade = `<ellipse cx="60" cy="62" rx="46" ry="50" fill="url(#s-${key})"/>`;
    const extras = tier === 5 ? crown('#ffd23f') : '';
    const twinkle = [[10, 20, 9], [110, 30, 7], [104, 100, 8], [14, 98, 6]].slice(0, tier === 5 ? 4 : 2).map(([x, y, r], i) => `<g>${star(x!, y!, r!, '#fff6c0')}<animate attributeName="opacity" values="1;0.15;1" dur="${0.8 + i * 0.25}s" repeatCount="indefinite"/></g>`).join('');
    body = `${rays}${glow}${who.back ?? ''}${head}${shade}${who.top}${m.face}${extras}${twinkle}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -8 124 130" class="emote emote-${m.move}" role="img" aria-label="${m.name} ${who.name}">${defs ? `<defs>${defs}</defs>` : ''}<g class="e-all">${body}</g></svg>`;
}

/** Character and mood for each of a theme's seventy, so that both are spread over the rarities. */
function cast(slot: Slot, index: number): { who: Character; mood: number } {
  return { who: CHARACTERS[slot.theme.id][index % 7]!, mood: Math.floor(index / 7) % MOODS.length };
}

export const EMOTES: readonly Emote[] = SLOTS_OF_ONE_TYPE.map((slot, i) => {
  const { who, mood } = cast(slot, i % 70);
  const id = `emote-${slot.theme.id}-${slot.tier}-${slot.n}`;
  const m = MOODS[mood]!;
  return {
    id,
    name: `${m.name} ${who.name}`,
    rarity: slot.rarity,
    blurb: `${m.line} ${QUALITY[slot.tier]}`,
    flavour: slot.theme.id,
    sound: `voice-${m.voice}`,
    svg: draw(who, mood, slot.tier, id),
  };
});
