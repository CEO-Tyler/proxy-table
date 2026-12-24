// The four flavours new cosmetics come in: their shapes, colours and the words their names use.
import type { Rarity } from '../rarity.js';
import { spread, tierOf } from '../rarity.js';
import type { Motif } from './motifs.js';

export type Flavour = 'magic' | 'scrolls' | 'hoops' | 'usa';

export const FLAVOURS: readonly Flavour[] = ['magic', 'scrolls', 'hoops', 'usa'];

export const FLAVOUR_LABEL: Record<Flavour, string> = { magic: 'Magic', scrolls: 'Elder Scrolls', hoops: 'Basketball', usa: 'America' };

/** A bright colour, a second colour and a dark one. */
export type Ink = readonly [string, string, string];

interface Pack {
  motifs: readonly Motif[];
  /** First words of names: places, powers, people of the theme. */
  words: readonly string[];
  inks: readonly Ink[];
}

export const PACKS: Record<Flavour, Pack> = {
  magic: {
    motifs: ['crystal', 'rune', 'flame', 'droplet', 'leaf', 'sun', 'skull', 'blade', 'potion', 'moon', 'orb', 'eye', 'mana', 'scroll'],
    words: ['Arcane', 'Verdant', 'Infernal', 'Tidal', 'Radiant', 'Umbral', 'Mythic', 'Planar', 'Feral', 'Sylvan', 'Necrotic', 'Celestial', 'Ember', 'Frostbound', 'Eldritch', 'Gilded', 'Stormforged', 'Wildwood', 'Ancient', 'Spectral'],
    inks: [
      ['#ffd86b', '#fff3c4', '#5a3a00'], ['#6fc3ff', '#e2f4ff', '#0d2a4a'], ['#c07bff', '#f0d8ff', '#2a0d46'], ['#ff6a4a', '#ffd0a0', '#4a0d08'], ['#6fe08a', '#d8ffd0', '#0c3a1c'],
      ['#ff8ad8', '#ffe0f4', '#4a0d38'], ['#cfd8e8', '#ffffff', '#2a3040'], ['#4dfff0', '#d8fffb', '#04343a'],
    ],
  },
  scrolls: {
    motifs: ['wyrm', 'sigil', 'helm', 'axe', 'soulgem', 'septim', 'gate', 'arrow', 'sweetroll', 'peak', 'torch', 'ironshield', 'wolf', 'cheese'],
    words: ['Whiterun', 'Solitude', 'Windhelm', 'Riften', 'Markarth', 'Winterhold', 'Dawnstar', 'Falkreath', 'Morthal', 'Dragonborn', 'Greybeard', 'Daedric', 'Nightingale', 'Companion', 'Sovngarde', 'Blackreach', 'Oblivion', 'Akatosh', 'Nord', 'Dwemer', 'Thieves Guild', 'Skyforge'],
    inks: [
      ['#d8dee8', '#8fa4c0', '#1d2430'], ['#ff5236', '#ffb060', '#2a0704'], ['#7fd6ff', '#e8fbff', '#0c2638'], ['#c9a04a', '#f4e0a0', '#2c2008'], ['#a86cff', '#e4d0ff', '#1c0a30'],
      ['#7cc47c', '#d0f0c0', '#10241a'], ['#e0e6ee', '#c4342c', '#14161c'], ['#6fffd0', '#c8fff0', '#06302a'],
    ],
  },
  hoops: {
    motifs: ['ball', 'hoop', 'jersey', 'sneaker', 'trophy', 'ring', 'whistle', 'playbook', 'dunker', 'finger', 'clock', 'crown'],
    words: ['Buzzer Beater', 'Fast Break', 'Full Court', 'Sixth Man', 'Rim Rocker', 'Splash', 'Paint', 'Alley-Oop', 'Crunch Time', 'Triple Double', 'Downtown', 'Hardwood', 'Tip-Off', 'Glass', 'Clutch', 'Overtime', 'Dynasty', 'Playground', 'Ankle Breaker', 'Heat Check', 'Lockdown', 'Banner'],
    inks: [
      ['#ff8a2a', '#ffd9a0', '#3a1a04'], ['#ffd23f', '#5a2d9a', '#1a0b30'], ['#4a9dff', '#ff6a2a', '#061c36'], ['#ff3b4a', '#ffffff', '#30050a'], ['#2fd07a', '#ffffff', '#062a18'],
      ['#ffffff', '#ff8a2a', '#101216'], ['#ff6ac1', '#6ae8ff', '#220a2a'], ['#e8c15a', '#fff2c0', '#141005'],
    ],
  },
  usa: {
    motifs: ['star', 'bell', 'eagle', 'flag', 'liberty', 'dome', 'rocket', 'cactus', 'pine', 'lighthouse', 'apple', 'stetson', 'bison', 'firework'],
    words: ['Liberty', 'Frontier', 'Yankee', 'Dixie', 'Prairie', 'Rocky Mountain', 'Great Lakes', 'Gold Rush', 'Route 66', 'Independence', 'Homestead', 'Pioneer', 'Appalachian', 'Bayou', 'Big Sky', 'Lone Star', 'Old Glory', 'Gettysburg', 'Apollo', 'Boston Harbor', 'Mississippi', 'Yellowstone'],
    inks: [
      ['#ff4a55', '#ffffff', '#0d1c48'], ['#ffffff', '#3a6ae0', '#300a12'], ['#4a8dff', '#ff5a5a', '#08122e'], ['#d9a050', '#ffe6b0', '#2e1c08'], ['#6fd0a0', '#e8fff0', '#0a2c24'],
      ['#c8884a', '#fff0d0', '#241206'], ['#ffcf3d', '#ff5a3a', '#1a1030'], ['#dfe7f2', '#8a98b0', '#141a26'],
    ],
  },
};

export interface Seed {
  flavour: Flavour;
  rarity: Rarity;
  /** 0 (Generic) to 8 (Super Epic Legendary): how much is going on. */
  tier: number;
  name: string;
  /** Kebab-case, without the kind prefix. */
  slug: string;
  motif: Motif;
  ink: Ink;
  /** A second, different motif of the same flavour. */
  other: Motif;
  /** Differs between items; picks styles and shapes the random rolls. */
  n: number;
}

export const slugOf = (name: string): string => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const WORD: Record<Motif, string> = {
  crystal: 'Crystal', rune: 'Rune', flame: 'Flame', droplet: 'Tide', leaf: 'Grove', sun: 'Sunburst', skull: 'Skull', blade: 'Blade', potion: 'Elixir', moon: 'Moon', orb: 'Orb', eye: 'Gaze', mana: 'Mana', scroll: 'Scroll',
  wyrm: 'Wyrm', sigil: 'Sigil', helm: 'Horned Helm', axe: 'War Axe', soulgem: 'Soul Gem', septim: 'Septim', gate: 'Gate', arrow: 'Arrow', sweetroll: 'Sweetroll', peak: 'Peak', torch: 'Torch', ironshield: 'Iron Shield', wolf: 'Wolf', cheese: 'Cheese Wheel',
  ball: 'Rock', hoop: 'Hoop', jersey: 'Jersey', sneaker: 'Kicks', trophy: 'Trophy', ring: 'Title Ring', whistle: 'Whistle', playbook: 'Playbook', dunker: 'Slam', finger: 'Foam Finger', clock: 'Shot Clock', crown: 'Crown',
  star: 'Star', bell: 'Bell', eagle: 'Eagle', flag: 'Banner', liberty: 'Torchlight', dome: 'Capitol', rocket: 'Rocket', cactus: 'Cactus', pine: 'Pine', lighthouse: 'Beacon', apple: 'Orchard', stetson: 'Stetson', bison: 'Bison', firework: 'Firework',
};

/**
 * `count` seeds, a quarter per flavour, with names no other seed of the same call has. `kind` shifts
 * the walk through words and motifs, so a border and an aura do not come out as twins.
 */
export function seeds(count: number, kind: number, suffixes: readonly string[]): Seed[] {
  const rarities = spread(count);
  const taken = new Set<string>();
  const made: Seed[] = [];
  for (let i = 0; i < count; i++) {
    const flavour = FLAVOURS[i % 4]!;
    const pack = PACKS[flavour];
    // Spread the tiers over the flavours: walk the sorted rarities with a stride.
    const rarity = rarities[(i * 7 + kind) % count]!;
    const nth = Math.floor(i / 4);
    let k = nth + kind * 3;
    let name = '';
    let motif = pack.motifs[0]!;
    for (;;) {
      motif = pack.motifs[k % pack.motifs.length]!;
      const word = pack.words[(k * 7 + kind + Math.floor(k / pack.words.length)) % pack.words.length]!;
      name = `${word} ${WORD[motif]} ${suffixes[(nth + kind) % suffixes.length]!}`.trim();
      if (!taken.has(name)) break;
      k += 1;
    }
    taken.add(name);
    const other = pack.motifs[(pack.motifs.indexOf(motif) + 3 + (nth % 5)) % pack.motifs.length]!;
    made.push({ flavour, rarity, tier: tierOf(rarity), name, slug: slugOf(name), motif, other, ink: pack.inks[(nth * 3 + kind + i) % pack.inks.length]!, n: i + kind * 1000 });
  }
  return made;
}
