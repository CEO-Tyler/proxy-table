// A hundred more card backs, twenty-five per theme, including state flags, state outlines, a map of
// the northern province and a few landmarks. All drawn here; nothing is copied from a picture.
import { svgMotif, type Motif } from '../../cosmetics/packs/motifs.js';
import { PACKS, type Flavour } from '../../cosmetics/packs/themes.js';
import { spread, type Rarity } from '../../cosmetics/rarity.js';
import { PATTERNS, type CardBack } from './backKit.js';

const circle = (x: number, y: number, r: number, fill: string, extra = ''): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ''): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const poly = (points: string, fill: string, extra = ''): string => `<polygon points="${points}" fill="${fill}" ${extra}/>`;
const path = (d: string, stroke: string, width: number, fill = 'none'): string => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const label = (value: string, x: number, y: number, size: number, fill: string, extra = ''): string => `<text x="${x}" y="${y}" font-family="Georgia, serif" font-weight="bold" font-size="${size}" text-anchor="middle" fill="${fill}" ${extra}>${value}</text>`;
const star = (x: number, y: number, r: number, fill: string, points = 5, inner = 0.42): string =>
  poly(
    Array.from({ length: points * 2 }, (_, i) => {
      const a = (i * Math.PI) / points - Math.PI / 2;
      const d = i % 2 ? r * inner : r;
      return `${(x + Math.cos(a) * d).toFixed(1)},${(y + Math.sin(a) * d).toFixed(1)}`;
    }).join(' '),
    fill,
  );
const each = (n: number, make: (i: number) => string): string => Array.from({ length: n }, (_, i) => make(i)).join('');

interface Drawn {
  name: string;
  blurb: string;
  edge: string;
  /** Everything inside a 200 by 280 card. */
  body: string;
}

const banner = (text: string, fill: string, ink: string): string => rect(14, 240, 172, 26, ink, 'opacity="0.86" rx="6"') + label(text, 100, 258, text.length > 14 ? 12 : 15, fill === '#ffffff' ? fill : '#fff6e0');
const frame = (color: string): string => rect(7, 7, 186, 266, 'none', `stroke="${color}" stroke-width="4" rx="10"`);
const art = (name: string, blurb: string, edge: string, body: string, caption = name.toUpperCase(), ink = '#101018'): Drawn => ({ name, blurb, edge, body: body + banner(caption, edge, ink) + frame(edge) });

// ---- state flags, simplified -----------------------------------------------------------------
const flags: Drawn[] = [
  art('Texas Flag', 'The Lone Star State.', '#ffffff', rect(0, 0, 200, 140, '#ffffff') + rect(0, 140, 200, 140, '#bf0a30') + rect(0, 0, 72, 280, '#002868') + star(36, 140, 26, '#ffffff')),
  art('California Flag', 'The Golden State.', '#ba0c2f', rect(0, 0, 200, 280, '#fbf7ee') + rect(0, 210, 200, 70, '#ba0c2f') + star(36, 44, 18, '#ba0c2f') + path('M52 160 q8 -34 46 -32 q22 -24 42 -10 q22 4 20 22 q-14 -2 -12 12 l6 26 h-12 l-6 -18 q-18 8 -36 2 l-8 16 h-12 l4 -22 q-24 4 -32 4z', '#4a2a12', 2, '#8a5a2b') + rect(46, 180, 112, 8, '#4a7a3a')),
  art('Colorado Flag', 'The Centennial State.', '#ffd700', rect(0, 0, 200, 280, '#ffffff') + rect(0, 0, 200, 93, '#002868') + rect(0, 187, 200, 93, '#002868') + path('M132 98 A52 52 0 1 0 132 182', '#bf0a30', 30) + circle(92, 140, 24, '#ffd700')),
  art('Arizona Flag', 'The Grand Canyon State.', '#ffc72c', rect(0, 0, 200, 140, '#bf0a30') + each(6, (i) => { const a = Math.PI + ((i * 2 + 1) * Math.PI) / 13; const b = a + Math.PI / 13; return poly(`100,140 ${(100 + Math.cos(a) * 240).toFixed(0)},${(140 + Math.sin(a) * 240).toFixed(0)} ${(100 + Math.cos(b) * 240).toFixed(0)},${(140 + Math.sin(b) * 240).toFixed(0)}`, '#ffc72c'); }) + rect(0, 140, 200, 140, '#002868') + star(100, 140, 52, '#b87333')),
  art('New Mexico Flag', 'Land of Enchantment.', '#bf0a30', rect(0, 0, 200, 280, '#ffd700') + circle(100, 130, 22, 'none', 'stroke="#bf0a30" stroke-width="9"') + each(4, (i) => `<g transform="rotate(${i * 90} 100 130)">${each(4, (j) => path(`M${88 + j * 8} 102 V${j === 0 || j === 3 ? 62 : 52}`, '#bf0a30', 5))}</g>`)),
  art('Alaska Flag', 'The Last Frontier.', '#ffb612', rect(0, 0, 200, 280, '#0f204b') + [[40, 190], [62, 172], [82, 160], [88, 132], [116, 112], [120, 82], [138, 92]].map(([x, y]) => star(x!, y!, 9, '#ffb612', 8, 0.45)).join('') + star(162, 44, 17, '#ffb612', 8, 0.45)),
  art('Ohio Flag', 'The Buckeye State.', '#ffffff', rect(0, 0, 200, 280, '#bf0a30') + rect(0, 0, 200, 56, '#bf0a30') + rect(0, 62, 200, 40, '#ffffff') + rect(0, 178, 200, 40, '#ffffff') + poly('0,0 130,140 0,280', '#002868') + circle(46, 140, 26, '#ffffff') + circle(46, 140, 13, '#bf0a30') + [[18, 100], [22, 180], [70, 108], [70, 172]].map(([x, y]) => star(x!, y!, 7, '#ffffff')).join('')),
  art('Maryland Flag', 'The Old Line State.', '#eaab00', rect(0, 0, 100, 140, '#eaab00') + rect(100, 140, 100, 140, '#eaab00') + each(3, (i) => poly(`${i * 34},0 ${i * 34 + 17},0 ${i * 34 + 17},140 ${i * 34},140`, '#1c1c1c') + poly(`${100 + i * 34},140 ${117 + i * 34},140 ${117 + i * 34},280 ${100 + i * 34},280`, '#1c1c1c')) + rect(100, 0, 100, 140, '#ffffff') + rect(0, 140, 100, 140, '#ffffff') + rect(136, 0, 28, 140, '#c8102e') + rect(100, 56, 100, 28, '#c8102e') + rect(36, 140, 28, 140, '#c8102e') + rect(0, 196, 100, 28, '#c8102e')),
  art('South Carolina Flag', 'The Palmetto State.', '#ffffff', rect(0, 0, 200, 280, '#1d2a58') + path('M52 24 A28 28 0 1 0 74 66 A23 23 0 0 1 52 24z', '#ffffff', 1, '#ffffff') + rect(93, 132, 14, 98, '#ffffff') + each(7, (i) => path(`M100 134 q${(i - 3) * 20} -42 ${(i - 3) * 30} ${Math.abs(i - 3) * 10 - 16}`, '#ffffff', 9))),
  art('Tennessee Flag', 'The Volunteer State.', '#ffffff', rect(0, 0, 200, 280, '#cc0000') + rect(170, 0, 8, 280, '#ffffff') + rect(178, 0, 22, 280, '#002d65') + circle(92, 140, 58, '#002d65', 'stroke="#ffffff" stroke-width="7"') + star(92, 108, 19, '#ffffff') + star(66, 158, 19, '#ffffff') + star(118, 158, 19, '#ffffff')),
  art('Alabama Flag', 'The Heart of Dixie.', '#9e1b32', rect(0, 0, 200, 280, '#ffffff') + path('M0 0 L200 280 M200 0 L0 280', '#9e1b32', 36)),
  art('Florida Flag', 'The Sunshine State.', '#f4a300', rect(0, 0, 200, 280, '#ffffff') + path('M0 0 L200 280 M200 0 L0 280', '#bf0a30', 28) + circle(100, 140, 46, '#f4a300', 'stroke="#2e6b3a" stroke-width="6"') + star(100, 140, 30, '#2e6b3a', 12, 0.7)),
  art('Mississippi Flag', 'The Magnolia State.', '#eaaa00', rect(0, 0, 200, 280, '#bf0a30') + rect(36, 0, 128, 280, '#eaaa00') + rect(42, 0, 116, 280, '#00205b') + each(5, (i) => `<ellipse cx="100" cy="110" rx="17" ry="34" fill="#ffffff" transform="rotate(${i * 72} 100 140)"/>`) + circle(100, 140, 13, '#eaaa00')),
  art('Indiana Flag', 'The Hoosier State.', '#eeba30', rect(0, 0, 200, 280, '#002868') + path('M100 204 V128 M88 204 H112', '#eeba30', 10) + path('M100 130 q-16 -18 0 -38 q16 20 0 38z', '#eeba30', 2, '#eeba30') + each(13, (i) => { const a = Math.PI + (i / 12) * Math.PI; return star(100 + Math.cos(a) * 68, 132 + Math.sin(a) * 68, 7, '#eeba30'); })),
  art('Hawaii Flag', 'The Aloha State.', '#ffffff', each(8, (i) => rect(0, i * 35, 200, 35, ['#ffffff', '#c8102e', '#012169'][i % 3]!)) + rect(0, 0, 100, 140, '#012169') + path('M0 0 L100 140 M100 0 L0 140', '#ffffff', 16) + path('M0 0 L100 140 M100 0 L0 140', '#c8102e', 6) + path('M50 0 V140 M0 70 H100', '#ffffff', 26) + path('M50 0 V140 M0 70 H100', '#c8102e', 14)),
  art('North Carolina Flag', 'The Tar Heel State.', '#f1b434', rect(0, 0, 200, 140, '#bf0a30') + rect(0, 140, 200, 140, '#ffffff') + rect(0, 0, 76, 280, '#002868') + star(38, 140, 22, '#ffffff') + rect(8, 92, 60, 12, '#f1b434') + rect(8, 176, 60, 12, '#f1b434')),
  art('Delaware Flag', 'The First State.', '#ffdfa0', rect(0, 0, 200, 280, '#76a5af') + poly('100,54 172,140 100,226 28,140', '#ffdfa0') + star(100, 140, 40, '#bf0a30') + label('DEC. 7, 1787', 100, 222, 13, '#1c2a3a')),
];

// ---- state outlines, rough -------------------------------------------------------------------
const outline = (name: string, blurb: string, ground: string, fill: string, edge: string, points: string, mark: [number, number]): Drawn =>
  art(name, blurb, edge, rect(0, 0, 200, 280, ground) + PATTERNS.grid('#ffffff14') + poly(points, fill, `stroke="${edge}" stroke-width="3" stroke-linejoin="round"`) + star(mark[0], mark[1], 9, edge), name.replace(' Outline', '').toUpperCase());

const outlines: Drawn[] = [
  outline('Texas Outline', 'Drawn from the Red River to the Rio Grande.', '#2a1408', '#bf0a30', '#ffd9a0', '70,50 104,50 104,96 132,104 160,106 172,118 176,150 162,170 138,186 126,200 128,226 110,220 92,190 76,178 66,190 52,176 30,152 20,134 70,134', [118, 158]),
  outline('Florida Outline', 'Panhandle and all.', '#06303a', '#f4a300', '#e8fbff', '22,76 96,72 100,82 140,80 148,74 160,108 176,140 180,180 170,212 156,214 144,194 130,168 132,148 112,128 90,110 68,116 52,108 22,108', [138, 112]),
  outline('California Outline', 'The long coast.', '#0d1c48', '#ffc72c', '#ffffff', '44,44 100,44 100,108 160,196 156,214 160,230 114,234 110,218 86,200 62,188 56,158 46,140 40,112 34,88 44,66', [66, 110]),
  outline('Nevada Outline', 'The Silver State.', '#14181f', '#c9d3e2', '#ffd23f', '48,56 156,56 156,186 148,192 144,226 48,126', [78, 100]),
  outline('Oklahoma Outline', 'Where the wind sweeps.', '#24030a', '#d9a050', '#fff0d0', '20,108 180,108 186,184 160,180 140,188 112,182 90,176 80,168 80,128 20,128', [130, 140]),
  outline('Idaho Outline', 'Famous for more than potatoes.', '#0c2415', '#8fd08a', '#f4f0c0', '76,36 96,36 96,72 108,90 106,112 122,134 132,128 140,138 158,138 158,220 58,220 58,160 68,142 68,130 76,118', [96, 188]),
];

// ---- landmarks and Americana -----------------------------------------------------------------
const marks: Drawn[] = [
  art('Mount Faces', 'Four very patient heads.', '#e8e0d0', rect(0, 0, 200, 280, '#5a9ae0') + poly('0,280 0,170 34,80 62,110 96,70 128,100 160,74 200,150 200,280', '#8a8478') + [46, 84, 122, 160].map((x, i) => circle(x, 130 + (i % 2) * 10, 17, '#b8b0a2') + path(`M${x - 8} ${126 + (i % 2) * 10} h5 M${x + 3} ${126 + (i % 2) * 10} h5 M${x} ${128 + (i % 2) * 10} v10 M${x - 6} ${143 + (i % 2) * 10} h12`, '#5a544a', 2.4)).join('') + poly('0,280 0,206 200,190 200,280', '#2f5a34'), 'THE MOUNTAIN'),
  art('Golden Gate', 'Fog rolls in at five.', '#ff6a3a', rect(0, 0, 200, 280, '#2a4a7a') + circle(150, 62, 24, '#ffd090') + rect(0, 180, 200, 100, '#123456') + each(2, (i) => rect(46 + i * 100, 60, 12, 150, '#c0362c') + path(`M${46 + i * 100} 90 h12 M${46 + i * 100} 130 h12`, '#8a241c', 4)) + path('M0 150 Q26 140 52 62 Q102 200 152 62 Q176 140 200 150', '#c0362c', 5) + each(13, (i) => path(`M${58 + i * 7.3} ${(104 + Math.sin((i / 12) * Math.PI) * 56).toFixed(0)} V172`, '#c0362c', 1.4)) + rect(0, 170, 200, 9, '#c0362c'), 'THE BRIDGE'),
  art('Grand Canyon Rim', 'Do not lean over.', '#ffb060', rect(0, 0, 200, 280, '#ffcf90') + circle(100, 80, 30, '#fff2c0') + poly('0,110 40,108 60,150 70,200 96,240 0,280', '#a8401f') + poly('200,116 156,114 140,160 126,208 104,240 200,280', '#8a2f18') + poly('0,160 44,166 70,200 96,240 0,280', '#c86030') + poly('0,280 96,240 104,240 200,280', '#5a3a6a') + path('M100 244 q-8 14 6 36', '#5ad0e0', 5)),
  art('Gateway Arch', 'Door to the West.', '#e8ecf4', rect(0, 0, 200, 280, '#141a3a') + each(30, (i) => circle((i * 67) % 200, (i * 41) % 170, 1.2, '#ffffff')) + path('M34 232 C46 30 154 30 166 232', '#c9d3e2', 13) + path('M34 232 C46 30 154 30 166 232', '#ffffff', 3) + rect(0, 228, 200, 52, '#0a3340')),
  art('Lady of the Harbor', 'She holds it up all night.', '#7fc9a8', rect(0, 0, 200, 280, '#0d1c48') + each(14, (i) => { const a = (i / 14) * Math.PI * 2; return path(`M134 66 l${(Math.cos(a) * 90).toFixed(0)} ${(Math.sin(a) * 90).toFixed(0)}`, '#ffffff14', 8); }) + poly('66,240 76,150 92,118 112,118 130,240', '#7fc9a8') + circle(100, 104, 17, '#7fc9a8') + each(5, (i) => path(`M100 92 l${(i - 2) * 13} ${-22 + Math.abs(i - 2) * 6}`, '#7fc9a8', 5)) + path('M108 128 L134 84', '#7fc9a8', 11) + poly('126,82 142,82 138,92 130,92', '#d9a050') + path('M134 80 q-14 -18 0 -36 q16 20 0 36z', '#ffb22e', 2, '#ffd23f'), 'LIBERTY'),
  art('Thirteen Stars', 'Where it started.', '#ffffff', each(13, (i) => rect(0, i * 21.6, 200, 21.6, i % 2 ? '#ffffff' : '#b22234')) + rect(0, 0, 200, 151, '#3c3b6e') + each(13, (i) => { const a = (i / 13) * Math.PI * 2 - Math.PI / 2; return star(100 + Math.cos(a) * 52, 76 + Math.sin(a) * 52, 9, '#ffffff'); }), '1776'),
];

// ---- the northern province -------------------------------------------------------------------
const HOLDS: [string, number, number][] = [['Solitude', 62, 62], ['Winterhold', 140, 54], ['Windhelm', 154, 98], ['Dawnstar', 104, 62], ['Markarth', 38, 140], ['Whiterun', 100, 134], ['Morthal', 72, 96], ['Riften', 160, 190], ['Falkreath', 70, 184]];
const provinceMap = (name: string, blurb: string, paper: string, ink: string, sea: string, edge: string): Drawn =>
  art(
    name,
    blurb,
    edge,
    rect(0, 0, 200, 280, sea) +
      path('M20 60 Q44 30 70 40 Q96 26 120 42 Q160 30 178 60 Q192 100 176 130 Q190 172 172 206 Q132 228 100 210 Q62 228 36 204 Q14 170 22 140 Q8 96 20 60z', ink, 3, paper) +
      each(16, (i) => { const x = 36 + ((i * 47) % 128); const y = 76 + ((i * 71) % 122); return path(`M${x - 8} ${y + 5} L${x} ${y - 7} L${x + 8} ${y + 5} M${x - 2} ${y - 3} L${x + 3} ${y + 5}`, ink, 1.6); }) +
      path('M100 134 Q120 150 130 176 T160 190 M100 134 Q80 118 72 96 T62 62 M100 134 Q130 120 154 98 M100 134 Q66 146 38 140', ink, 1) +
      HOLDS.map(([hold, x, y]) => circle(x, y, 3.6, ink) + label(hold, x, y + 13, 8.5, ink)).join('') +
      star(182, 224, 11, edge, 4, 0.3),
    'THE NORTHERN HOLDS',
  );

const maps: Drawn[] = [
  provinceMap('Map of the North', 'Nine holds, one very long walk.', '#e8d8b0', '#4a3418', '#6a8a9a', '#e8c890'),
  provinceMap('Night Map', 'Read by torchlight.', '#1c2438', '#c8d8f4', '#0a0e1a', '#9ab0ff'),
  provinceMap('War Map', 'Someone has been sticking pins in it.', '#d8b88a', '#7a1a14', '#3a1a10', '#ff6a4a'),
];

// ---- jerseys ---------------------------------------------------------------------------------
const jersey = (name: string, number: number, body: string, trim: string, ground: string, team: string): Drawn =>
  art(
    name,
    `Number ${number}, hung where it belongs.`,
    trim,
    rect(0, 0, 200, 280, ground) + PATTERNS.court('#ffffff12') +
      poly('56,44 80,44 100,66 120,44 144,44 140,100 164,116 156,224 44,224 36,116 60,100', body, `stroke="${trim}" stroke-width="6" stroke-linejoin="round"`) +
      label(team, 100, 106, 16, trim) + label(String(number), 100, 184, 64, '#ffffff', `stroke="${trim}" stroke-width="2"`),
  );

const jerseys: Drawn[] = [
  jersey('Retired 23', 23, '#c8102e', '#ffffff', '#1a0a0c', 'GOAT'),
  jersey('Retired 24', 24, '#552583', '#fdb927', '#14081f', 'MAMBA'),
  jersey('Retired 30', 30, '#1d428a', '#ffc72c', '#08122e', 'SPLASH'),
  jersey('Retired 33', 33, '#007a33', '#ffffff', '#04180c', 'LEGEND'),
  jersey('Retired 34', 34, '#00471b', '#eee1c6', '#061408', 'FREAK'),
  jersey('Retired 41', 41, '#00538c', '#b8c4ca', '#061828', 'FADEAWAY'),
  jersey('Retired 0', 0, '#007ac1', '#ef3b24', '#08182a', 'MOTOR'),
  jersey('Retired 3', 3, '#000000', '#e56020', '#201008', 'ANSWER'),
];

// ---- sigils and patterns ---------------------------------------------------------------------
type Look = [name: string, pattern: keyof typeof PATTERNS, motif: Motif, ink: number];
const LOOKS: Record<'magic' | 'scrolls' | 'hoops' | 'usa', Look[]> = {
  magic: [
    ['Library Seal', 'diamonds', 'scroll', 0], ['Blue Deep', 'waves', 'droplet', 1], ['Void Sigil', 'rings', 'eye', 2], ['Fire Adept', 'burst', 'flame', 3], ['Wild Heart', 'scales', 'leaf', 4], ['Fae Mirror', 'sparkles', 'moon', 5], ['Silver Ward', 'hexes', 'blade', 6], ['Aether Lens', 'grid', 'orb', 7],
    ['Five Colours', 'rays', 'mana', 0], ['Crystal Court', 'diamonds', 'crystal', 1], ['Rune Circle', 'rings', 'rune', 2], ['Bone Ledger', 'checks', 'skull', 3], ['Alchemist', 'dots', 'potion', 4], ['Sun Temple', 'burst', 'sun', 0], ['Star Charter', 'sparkles', 'crystal', 5], ['Planar Gate', 'rings', 'orb', 7],
    ['Grave Moon', 'sparkles', 'skull', 6], ['Ember Script', 'diagonal', 'rune', 3], ['Verdant Seal', 'hexes', 'leaf', 4], ['Tide Glyph', 'waves', 'rune', 1], ['Oracle', 'rays', 'eye', 2], ['Blademaster', 'chevrons', 'blade', 6], ['Mythic Sun', 'rays', 'sun', 0], ['Soul Lantern', 'dots', 'flame', 7], ['Grand Grimoire', 'diamonds', 'scroll', 2],
  ],
  scrolls: [
    ['Dragonborn Seal', 'burst', 'wyrm', 1], ['Iron Guard', 'checks', 'ironshield', 0], ['Soul Trapped', 'hexes', 'soulgem', 4], ['Septim Hoard', 'dots', 'septim', 3], ['Gate of Oblivion', 'rings', 'gate', 1], ['Throat of the World', 'sparkles', 'peak', 2], ['Companion Axe', 'chevrons', 'axe', 0], ['Nine Divines', 'rays', 'sigil', 3],
    ['Helm of the North', 'diagonal', 'helm', 6], ['Sweetroll Royal', 'dots', 'sweetroll', 3], ['Moonlit Hunt', 'sparkles', 'wolf', 2], ['Cheese Sigil', 'hexes', 'cheese', 3], ['Ranger Mark', 'diagonal', 'arrow', 5], ['Watchfire', 'burst', 'torch', 1], ['Daedric Mark', 'scales', 'sigil', 1], ['Ancient Wyrm', 'scales', 'wyrm', 7],
  ],
  hoops: [
    ['Hardwood Classic Back', 'court', 'ball', 0], ['Royal Court Floor', 'court', 'crown', 1], ['Blue Chip', 'court', 'hoop', 2], ['Red Zone Ball', 'burst', 'ball', 3], ['Mint Condition', 'court', 'trophy', 4], ['Clean Sheet', 'grid', 'playbook', 5], ['Night Slam', 'rays', 'dunker', 6], ['Gold Ring', 'sparkles', 'ring', 7],
    ['Fresh Pair', 'checks', 'sneaker', 3], ['Ref Room', 'diagonal', 'whistle', 5], ['Twenty Four Seconds', 'grid', 'clock', 2], ['Number One Fan', 'dots', 'finger', 0], ['Jersey Wall', 'diamonds', 'jersey', 1], ['Above the Rim', 'burst', 'hoop', 0], ['Dunk Contest', 'rays', 'dunker', 3], ['Banner Season', 'chevrons', 'trophy', 7], ['Playground Legend', 'waves', 'ball', 4],
  ],
  usa: [
    ['Bald Eagle Seal', 'burst', 'eagle', 2], ['Bell of Freedom', 'rings', 'bell', 3],
  ],
};

const sigil = (flavour: keyof typeof LOOKS, [name, pattern, motif, at]: Look): Drawn => {
  const [bright, second, dark] = PACKS[flavour].inks[at]!;
  return {
    name,
    blurb: `${name} on a ${pattern === 'court' ? 'hardwood' : 'patterned'} field.`,
    edge: bright,
    body:
      rect(0, 0, 200, 280, dark) + `<g opacity="0.3">${PATTERNS[pattern](bright)}</g>` + frame(bright) + rect(16, 16, 168, 248, 'none', `stroke="${second}" stroke-width="1.5" rx="6"`) +
      `<ellipse cx="100" cy="140" rx="62" ry="70" fill="${dark}" opacity="0.92" stroke="${bright}" stroke-width="2.5"/>` + svgMotif(motif, 100, 140, 46, bright, second) +
      [[100, 42], [100, 238]].map(([x, y]) => svgMotif(motif, x!, y!, 13, second, bright)).join(''),
  };
};

const of = (flavour: Flavour, list: Drawn[]) => list.map((drawn) => ({ ...drawn, flavour }));

const CAST: (Drawn & { flavour?: Flavour })[] = [
  ...of('magic', LOOKS.magic.map((l) => sigil('magic', l))),
  ...of('scrolls', [...maps, ...LOOKS.scrolls.map((l) => sigil('scrolls', l))]),
  ...of('hoops', [...jerseys, ...LOOKS.hoops.map((l) => sigil('hoops', l))]),
  ...of('usa', [...flags, ...outlines, ...marks, ...LOOKS.usa.map((l) => sigil('usa', l))]),
];

const rarities = spread(CAST.length);

export const PACK_BACKS: readonly CardBack[] = CAST.map((drawn, i) => {
  const rarity: Rarity = rarities[(i * 7 + 4) % CAST.length]!;
  return {
    id: `back-${drawn.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: drawn.name,
    flavour: drawn.flavour!,
    rarity,
    blurb: drawn.blurb,
    edge: drawn.edge,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" preserveAspectRatio="none">${drawn.body}</svg>`,
  };
});
