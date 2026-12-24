// The match emotes: fifty original characters, each its own face, drawn as SVG and moved with CSS.
import { svgMotif, type Motif } from '../../cosmetics/packs/motifs.js';
import type { Flavour } from '../../cosmetics/packs/themes.js';
import { spread, type Rarity } from '../../cosmetics/rarity.js';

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

const O = '#1b1420';
const circle = (x: number, y: number, r: number, fill: string, stroke = O, width = 3): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const path = (d: string, fill = 'none', stroke = O, width = 3): string => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const poly = (points: string, fill: string, stroke = O, width = 3): string => `<polygon points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>`;
const group = (cls: string, inner: string): string => `<g class="${cls}">${inner}</g>`;
const word = (value: string, x: number, y: number, size: number, fill: string): string => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" font-family="Arial Black, sans-serif" text-anchor="middle" fill="${fill}" stroke="${O}" stroke-width="1.6">${value}</text>`;

const HEADS = {
  round: (f: string) => circle(60, 66, 36, f),
  wide: (f: string) => `<ellipse cx="60" cy="70" rx="44" ry="34" fill="${f}" stroke="${O}" stroke-width="3"/>`,
  tall: (f: string) => `<ellipse cx="60" cy="66" rx="31" ry="42" fill="${f}" stroke="${O}" stroke-width="3"/>`,
  square: (f: string) => `<rect x="24" y="32" width="72" height="70" rx="14" fill="${f}" stroke="${O}" stroke-width="3"/>`,
  jaw: (f: string) => path('M28 52 C28 28 92 28 92 52 L88 86 L72 106 H48 L32 86z', f),
  ghost: (f: string) => path('M24 108 V56 C24 34 40 24 60 24 C80 24 96 34 96 56 V108 L84 98 L72 108 L60 98 L48 108 L36 98z', f),
  drop: (f: string) => path('M60 18 C74 40 98 54 98 72 C98 94 80 106 60 106 C40 106 22 94 22 72 C22 54 46 40 60 18z', f),
} as const;

/** Eyes at (60 ± 14, 60). */
const EYES = {
  dot: (x: number) => circle(x, 60, 7, '#fff') + circle(x, 61, 3.5, O, 'none', 0),
  happy: (x: number) => path(`M${x - 8} 63 Q${x} 51 ${x + 8} 63`, 'none', O, 4),
  shut: (x: number) => path(`M${x - 8} 60 Q${x} 66 ${x + 8} 60`, 'none', O, 4),
  angry: (x: number) => circle(x, 62, 6.5, '#fff') + circle(x, 63, 3, O, 'none', 0) + path(x < 60 ? `M${x - 10} 46 L${x + 9} 55` : `M${x + 10} 46 L${x - 9} 55`, 'none', O, 6),
  wide: (x: number) => group('e-pop', circle(x, 60, 11, '#fff') + circle(x, 60, 2.6, O, 'none', 0)),
  shades: (x: number) => poly(`${x - 13},52 ${x + 13},52 ${x + 8},68 ${x - 8},68`, '#111') + path(`M${x - 6} 56 l6 8`, 'none', '#fff', 2.5),
  heart: (x: number) => group('e-pop', path(`M${x} 69 C${x - 17} 57 ${x - 9} 46 ${x} 55 C${x + 9} 46 ${x + 17} 57 ${x} 69z`, '#ff3b6b', O, 2)),
  star: (x: number) => group('e-twinkle', poly(`${x},49 ${x + 3},57 ${x + 11},57 ${x + 5},63 ${x + 7},71 ${x},66 ${x - 7},71 ${x - 5},63 ${x - 11},57 ${x - 3},57`, '#ffd23f', O, 2)),
  dead: (x: number) => path(`M${x - 6} 54 L${x + 6} 66 M${x + 6} 54 L${x - 6} 66`, 'none', O, 4),
  wink: (x: number) => (x < 60 ? circle(x, 60, 7, '#fff') + circle(x, 61, 3.5, O, 'none', 0) : path(`M${x - 8} 61 Q${x} 55 ${x + 8} 61`, 'none', O, 4)),
  tired: (x: number) => circle(x, 62, 7, '#fff') + circle(x, 64, 3, O, 'none', 0) + path(`M${x - 9} 58 H${x + 9}`, 'none', O, 5),
  glow: (x: number) => group('e-twinkle', circle(x, 60, 7, '#7ff6ff', '#d8fffb', 2)),
} as const;

/** Mouths around (60, 84). */
const MOUTHS = {
  grin: group('e-mouth', path('M42 78 H78 Q74 100 60 100 Q46 100 42 78z', '#5c1020') + path('M50 95 Q60 87 70 95', '#ff7d93', '#ff7d93', 3)),
  smile: path('M46 82 Q60 96 74 82', 'none', O, 4),
  frown: path('M46 92 Q60 78 74 92', 'none', O, 4),
  smirk: path('M46 88 Q64 96 78 80', 'none', O, 5),
  teeth: path('M44 80 H76 V92 H44z M52 80 V92 M60 80 V92 M68 80 V92', '#fff'),
  oh: group('e-mouth', `<ellipse cx="60" cy="88" rx="10" ry="13" fill="#5c1020" stroke="${O}" stroke-width="3"/>`),
  tongue: path('M46 82 H74', 'none', O, 4) + path('M54 83 Q54 100 62 98 Q70 96 66 83z', '#ff7d93'),
  flat: path('M46 87 H74', 'none', O, 4),
  fangs: path('M44 80 Q60 90 76 80 Q72 96 60 96 Q48 96 44 80z', '#5c1020') + poly('49,82 54,84 51,91', '#fff', O, 1) + poly('71,82 66,84 69,91', '#fff', O, 1),
  wavy: path('M44 88 q5 -7 10 0 t10 0 t10 0', 'none', O, 4),
} as const;

const hat = {
  none: '',
  crown: poly('32,36 28,6 46,20 60,2 74,20 92,6 88,36', '#ffd23f') + circle(60, 26, 4.5, '#e0143c'),
  wizard: poly('24,42 68,-2 72,20 96,42', '#4a46b8') + `<ellipse cx="60" cy="42" rx="42" ry="8" fill="#5a55d0" stroke="${O}" stroke-width="3"/>` + svgMotif('star', 62, 24, 7, '#ffd23f', '#fff'),
  horns: poly('32,42 8,30 10,4 24,24 44,32', '#e8e0cc') + poly('88,42 112,30 110,4 96,24 76,32', '#e8e0cc'),
  helm: path('M26 52 C24 14 96 14 94 52 L86 46 H66 L60 62 L54 46 H34z', '#9aa4b4') + poly('30,30 4,22 2,2 18,16 38,20', '#efe6d0') + poly('90,30 116,22 118,2 102,16 82,20', '#efe6d0'),
  hood: path('M18 98 C6 30 38 8 60 8 C82 8 114 30 102 98 L90 92 C96 46 80 34 60 34 C40 34 24 46 30 92z', '#2a2436'),
  band: `<rect x="24" y="34" width="72" height="12" rx="5" fill="#fff" stroke="${O}" stroke-width="3"/>` + path('M30 40 H90', 'none', '#e0143c', 3),
  cap: path('M28 46 C28 14 92 14 92 46z', '#e0323c') + path('M70 44 Q104 40 112 52 Q92 54 70 50z', '#e0323c'),
  cowboy: path('M10 40 Q60 58 110 40 Q96 36 86 40 C86 6 72 14 60 16 C48 14 34 6 34 40 Q24 36 10 40z', '#a8702e') + path('M35 35 Q60 44 85 35', 'none', '#3a2208', 5),
  tophat: `<rect x="36" y="0" width="48" height="38" fill="#1c1c24" stroke="${O}" stroke-width="3"/>` + `<rect x="36" y="24" width="48" height="10" fill="#c8232c"/>` + `<ellipse cx="60" cy="38" rx="40" ry="7" fill="#1c1c24" stroke="${O}" stroke-width="3"/>`,
  tricorn: path('M14 40 Q30 4 60 8 Q90 4 106 40 Q60 24 14 40z', '#23305a') + circle(60, 22, 5, '#ffd23f'),
  ears: poly('26,50 22,6 58,30', '#c98a45') + poly('94,50 98,6 62,30', '#c98a45'),
  elf: poly('28,62 0,40 32,80', '#8fd47a') + poly('92,62 120,40 88,80', '#8fd47a'),
  halo: `<ellipse cx="60" cy="14" rx="28" ry="7" fill="none" stroke="#ffd23f" stroke-width="6"/>`,
  flames: group('e-twinkle', path('M30 40 Q22 12 40 22 Q40 0 54 16 Q62 -6 70 16 Q84 0 82 24 Q100 14 90 40z', '#ff7a1f')),
  leaves: svgMotif('leaf', 42, 24, 14, '#4fae4a', '#2c6b3a', ' opacity="1"') + svgMotif('leaf', 64, 16, 17, '#6fd05a', '#2c6b3a') + svgMotif('leaf', 84, 26, 13, '#4fae4a', '#2c6b3a'),
  antenna: path('M60 32 V10', 'none', O, 5) + circle(60, 9, 7, '#ff4d4d'),
  mohawk: poly('44,36 40,2 54,20 60,-2 66,20 80,2 76,36', '#ff3b8a'),
  liberty: poly('34,38 18,16 42,28 36,2 54,26 60,0 66,26 84,2 78,28 102,16 86,38', '#7fc9a8') + path('M32 38 Q60 26 88 38', '#7fc9a8'),
  bun: circle(60, 24, 16, '#e8e8f0') + path('M30 50 C32 22 88 22 90 50', '#e8e8f0'),
} as const;

const EXTRAS = {
  none: '',
  tears: group('e-stream', `<rect x="41" y="66" width="10" height="40" rx="5" fill="#59c8ff" opacity="0.85"/><rect x="69" y="66" width="10" height="40" rx="5" fill="#59c8ff" opacity="0.85"/>`),
  sweat: group('e-drop', path('M96 40 q11 14 2 20 q-11 -4 -2 -20z', '#59c8ff', O, 2)),
  zzz: group('e-float', word('z', 94, 40, 18, '#cfe0ff') + word('Z', 108, 24, 26, '#cfe0ff')),
  bang: group('e-twinkle', word('!?', 102, 32, 30, '#ffd23f')),
  hearts: group('e-float', path('M102 40 C84 28 94 14 102 24 C110 14 120 28 102 40z', '#ff3b6b', O, 2) + path('M16 30 C4 22 10 12 16 19 C22 12 28 22 16 30z', '#ff3b6b', O, 2)),
  steam: group('e-puff', circle(14, 34, 9, '#e9e9f0', O, 2) + circle(106, 34, 9, '#e9e9f0', O, 2)),
  sparks: group('e-twinkle', svgMotif('sun', 14, 30, 11, '#ffe45e', '#fff') + svgMotif('sun', 106, 90, 9, '#ffe45e', '#fff')),
  notes: group('e-float', word('♪', 102, 36, 28, '#7ff6ff') + word('♫', 16, 30, 22, '#ff9ac4')),
  gg: group('e-pop', word('GG', 96, 112, 28, '#7dff8a')),
  money: group('e-float', word('$', 102, 34, 28, '#7dff8a') + word('$', 16, 46, 20, '#7dff8a')),
} as const;

const prop = (motif: Motif, a: string, b: string): string => group('e-prop', svgMotif(motif, 96, 98, 18, O, O) + svgMotif(motif, 96, 98, 15.5, a, b));

type Motion = 'bounce' | 'shake' | 'nod' | 'jolt' | 'sway' | 'pulse' | 'float' | 'hop';

interface Look {
  name: string;
  line: string;
  head: keyof typeof HEADS;
  skin: string;
  hat: keyof typeof hat;
  eyes: keyof typeof EYES;
  mouth: keyof typeof MOUTHS;
  move: Motion;
  extra?: keyof typeof EXTRAS;
  prop?: [Motif, string, string];
  beard?: string;
  voice: 'laugh' | 'cry' | 'rage' | 'smug' | 'shock';
}

const L = (name: string, line: string, head: Look['head'], skin: string, top: Look['hat'], eyes: Look['eyes'], mouth: Look['mouth'], move: Motion, voice: Look['voice'], more: Partial<Look> = {}): Look => ({ name, line, head, skin, hat: top, eyes, mouth, move, voice, ...more });

const CAST: Record<Flavour, readonly Look[]> = {
  magic: [
    L('Counterspell Carl', 'Nope.', 'round', '#8fb8ff', 'wizard', 'tired', 'smirk', 'nod', 'smug', { beard: '#dfe8ff' }),
    L('Top Deck Tessa', 'The one card I needed!', 'round', '#f4c195', 'leaves', 'star', 'grin', 'bounce', 'laugh', { extra: 'sparks' }),
    L('Mana Screwed Mo', 'One land. One.', 'tall', '#c9d6a8', 'none', 'shut', 'wavy', 'sway', 'cry', { extra: 'tears' }),
    L('Board Wipe Bella', 'Everything goes.', 'jaw', '#f0b08a', 'flames', 'angry', 'teeth', 'shake', 'rage'),
    L('Lifegain Lou', 'Forty-seven life and climbing.', 'wide', '#ffd0d8', 'halo', 'happy', 'smile', 'float', 'laugh', { extra: 'hearts' }),
    L('Goblin Guide Gus', 'Follow me! Probably safe!', 'round', '#7fd44c', 'elf', 'wide', 'grin', 'hop', 'laugh'),
    L('Lich Please', 'I have been dead longer than this turn.', 'jaw', '#d8d4c4', 'crown', 'glow', 'flat', 'float', 'smug'),
    L('Slime Time', 'Blorp.', 'drop', '#6fe08a', 'none', 'dot', 'tongue', 'pulse', 'laugh'),
    L('Vampire Vic', 'Lifelink, darling.', 'tall', '#e8d8e8', 'none', 'wink', 'fangs', 'nod', 'smug', { prop: ['potion', '#e0323c', '#fff'] }),
    L('Sleepy Dragon', 'Wake me on your turn.', 'wide', '#ff7a5a', 'horns', 'shut', 'oh', 'pulse', 'cry', { extra: 'zzz' }),
    L('Mimic Mike', 'Surprise.', 'square', '#b8763a', 'none', 'angry', 'fangs', 'jolt', 'shock'),
    L('Phantom Pat', 'Did you see that?', 'ghost', '#e8ecff', 'none', 'wide', 'oh', 'float', 'shock', { extra: 'bang' }),
    L('Salty Merfolk', 'That was a misplay and you know it.', 'round', '#4ac4c4', 'mohawk', 'angry', 'frown', 'shake', 'rage', { extra: 'steam' }),
  ],
  scrolls: [
    L('Sweetroll Thief', 'Someone stole it? Who would do that?', 'round', '#f4c195', 'hood', 'wink', 'smirk', 'nod', 'smug', { prop: ['sweetroll', '#d9a050', '#fff4dc'] }),
    L('Arrow to the Knee', 'I used to block, once.', 'square', '#e8b08a', 'helm', 'tired', 'frown', 'sway', 'cry', { prop: ['arrow', '#c8884a', '#dfe7f2'], beard: '#8a5a2b' }),
    L('Fus Ro Dude', 'FUS! RO! DAH!', 'jaw', '#f0b890', 'helm', 'angry', 'oh', 'jolt', 'rage', { beard: '#c9a04a', extra: 'steam' }),
    L('Cheese Lord', 'Cheese. For everyone.', 'round', '#f6d0a8', 'tophat', 'wide', 'grin', 'bounce', 'laugh', { prop: ['cheese', '#ffcf3d', '#c8881a'] }),
    L('Lydia Sighs', 'I am sworn to carry your burdens.', 'tall', '#eab892', 'helm', 'tired', 'flat', 'sway', 'smug'),
    L('Curious Khajiit', 'This one has wares.', 'round', '#c8a06a', 'ears', 'dot', 'smirk', 'nod', 'smug', { prop: ['septim', '#ffd23f', '#a87810'], extra: 'money' }),
    L('Argonian Grin', 'Tail up, spirits up.', 'jaw', '#6fae6a', 'mohawk', 'happy', 'teeth', 'hop', 'laugh'),
    L('Guard of the Hold', 'Stop right there.', 'square', '#b9c4d8', 'helm', 'angry', 'flat', 'shake', 'rage', { prop: ['torch', '#8a5a2b', '#ff9a3c'] }),
    L('Daedric Deal', 'Sign here. It is fine.', 'jaw', '#c9363f', 'horns', 'glow', 'fangs', 'float', 'smug'),
    L('Greybeard Hush', '...', 'tall', '#e8c8a8', 'hood', 'shut', 'flat', 'pulse', 'smug', { beard: '#c8ccd4' }),
    L('Skeever Scare', 'Get it away!', 'wide', '#9a8a7a', 'ears', 'wide', 'wavy', 'shake', 'shock', { extra: 'sweat' }),
    L('Draugr Morning', 'Five more centuries.', 'jaw', '#8fa08a', 'horns', 'glow', 'oh', 'sway', 'cry', { extra: 'zzz' }),
    L('Mead Hall Bard', 'This one is about you.', 'round', '#f4c195', 'leaves', 'happy', 'oh', 'sway', 'laugh', { extra: 'notes' }),
  ],
  hoops: [
    L('Buckets Benny', 'Cash. Again.', 'round', '#c88a5a', 'band', 'shades', 'grin', 'bounce', 'laugh', { prop: ['ball', '#ff8a2a', '#5a2a08'] }),
    L('Brick City', 'That rim is crooked.', 'square', '#c0603a', 'none', 'shut', 'frown', 'shake', 'cry', { extra: 'sweat' }),
    L('Ankle Breaker', 'Sit down.', 'tall', '#8a5a3a', 'band', 'wink', 'tongue', 'sway', 'smug', { prop: ['sneaker', '#ffffff', '#e0323c'] }),
    L('Coach Losing It', 'ARE YOU KIDDING ME?', 'jaw', '#f0a890', 'none', 'angry', 'teeth', 'shake', 'rage', { extra: 'steam', prop: ['playbook', '#f4f0e0', '#c8232c'] }),
    L('Ref Is Blind', 'I saw nothing.', 'round', '#f4c195', 'cap', 'shades', 'flat', 'nod', 'smug', { prop: ['whistle', '#c9d3e2', '#444'] }),
    L('Ring Counter', 'Count them.', 'round', '#b87a4a', 'crown', 'shades', 'smirk', 'nod', 'smug', { prop: ['ring', '#ffd23f', '#bafaff'] }),
    L('Mascot Mayhem', 'T-shirt cannon loaded!', 'wide', '#ff9a2a', 'mohawk', 'star', 'grin', 'hop', 'laugh', { extra: 'sparks' }),
    L('Bench Mob', 'Towel waving intensifies.', 'round', '#e8b08a', 'band', 'wide', 'oh', 'jolt', 'shock', { extra: 'bang' }),
    L('Airball Ahmed', 'Wind took it.', 'tall', '#a87048', 'none', 'dead', 'wavy', 'sway', 'cry', { extra: 'sweat' }),
    L('Good Game Gigi', 'Well played.', 'round', '#f0b890', 'cap', 'happy', 'smile', 'bounce', 'laugh', { extra: 'gg' }),
    L('Triple Double Dee', 'Points, boards, dimes.', 'round', '#9a6a44', 'band', 'star', 'smirk', 'pulse', 'smug', { prop: ['trophy', '#ffd23f', '#a87810'] }),
    L('Flop Artist', 'He touched me!', 'drop', '#ffc9a0', 'band', 'dead', 'oh', 'jolt', 'shock', { extra: 'tears' }),
  ],
  usa: [
    L('Uncle Stan', 'I want YOU to concede.', 'tall', '#f4c195', 'tophat', 'angry', 'flat', 'nod', 'smug', { beard: '#f4f4fa' }),
    L('Lady Liberty Lol', 'Give me your tired hands.', 'round', '#8fd4b4', 'liberty', 'happy', 'grin', 'float', 'laugh', { prop: ['liberty', '#d9a050', '#ffb22e'] }),
    L('Howdy Hank', 'Yeehaw, partner.', 'square', '#e8b08a', 'cowboy', 'wink', 'smile', 'hop', 'laugh', { beard: '#8a5a2b' }),
    L('Eagle Eye', 'SCREEEE.', 'round', '#ffffff', 'none', 'angry', 'oh', 'jolt', 'rage', { prop: ['eagle', '#8a5a2b', '#ffd23f'] }),
    L('Founding Grandpa', 'Read the card.', 'round', '#f6d0b0', 'tricorn', 'tired', 'frown', 'nod', 'smug', { prop: ['scroll', '#f4ead0', '#8a6a3a'] }),
    L('Grandma Apple Pie', 'You did your best, sweetie.', 'round', '#f8d4c0', 'bun', 'happy', 'smile', 'sway', 'laugh', { extra: 'hearts', prop: ['apple', '#e0323c', '#4fae4a'] }),
    L('Florida Man', 'Watch this.', 'jaw', '#ff9a7a', 'cap', 'shades', 'grin', 'shake', 'laugh'),
    L('Lone Star Larry', 'Everything is bigger here.', 'wide', '#eab078', 'cowboy', 'happy', 'teeth', 'bounce', 'laugh', { prop: ['star', '#ffffff', '#bf0a30'] }),
    L('Bison Stare', 'Do not pet.', 'jaw', '#6a4424', 'horns', 'dot', 'flat', 'pulse', 'rage', { beard: '#3a2410' }),
    L('Moon Walker', 'One small step.', 'square', '#dfe7f2', 'antenna', 'star', 'oh', 'float', 'shock', { prop: ['rocket', '#ffffff', '#e0323c'] }),
    L('Fireworks Franny', 'Ooooh. Aaaah.', 'round', '#f0b890', 'none', 'star', 'oh', 'jolt', 'shock', { extra: 'sparks', prop: ['firework', '#ff4a55', '#ffd23f'] }),
    L('Tea Party Tom', 'Overboard with it.', 'tall', '#d89a70', 'tricorn', 'angry', 'smirk', 'shake', 'rage', { extra: 'steam' }),
  ],
};

function draw(look: Look): string {
  const eyes = EYES[look.eyes](46) + EYES[look.eyes](74);
  const beard = look.beard ? path('M32 80 Q60 96 88 80 Q84 118 60 118 Q36 118 32 80z', look.beard) : '';
  // Ears sit behind the head; hats over it.
  const behind = look.hat === 'ears' || look.hat === 'elf';
  const body = (behind ? hat[look.hat] : '') + HEADS[look.head](look.skin) + beard + eyes + MOUTHS[look.mouth] + (behind ? '' : hat[look.hat]) + EXTRAS[look.extra ?? 'none'] + (look.prop ? prop(...look.prop) : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 120 124" class="emote emote-${look.move}" role="img" aria-label="${look.name}">${group('e-all', body)}</svg>`;
}

const rarities = spread(50);

export const EMOTES: readonly Emote[] = (Object.keys(CAST) as Flavour[])
  .flatMap((flavour) => CAST[flavour].map((look) => ({ flavour, look })))
  .map(({ flavour, look }, i) => ({
    id: `emote-${look.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: look.name,
    // A stride through the sorted tiers, so every theme has some of each.
    rarity: rarities[(i * 13 + 5) % 50]!,
    blurb: look.line,
    flavour,
    sound: `voice-${look.voice}`,
    svg: draw(look),
  }));
