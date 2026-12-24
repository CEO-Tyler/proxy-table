// The keyword effects: which keywords have one, how each is found on a card, and what to show as its
// example. The looks are in fx.css and idle.ts, the combat and targeting effects in actions.ts.

export const FX_IDS = [
  'deathtouch', 'defender', 'doubleStrike', 'enchant', 'firstStrike', 'flash', 'flying', 'haste',
  'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance',
  'protection', 'banding', 'fear', 'intimidate', 'landwalk', 'shroud',
] as const;

export type FxId = (typeof FX_IDS)[number];

export interface FxSpec {
  name: string;
  group: 'Evergreen' | 'Deciduous and retired';
  icon: string;
  /** The resting look. */
  idle: string;
  /** What happens on action or impact. */
  action: string;
  /** The label of the gallery button that plays it. */
  play: string;
}

const e = (name: string, icon: string, idle: string, action: string, play: string): FxSpec => ({ name, group: 'Evergreen', icon, idle, action, play });
const r = (name: string, icon: string, idle: string, action: string, play: string): FxSpec => ({ name, group: 'Deciduous and retired', icon, idle, action, play });

export const FX: Readonly<Record<FxId, FxSpec>> = {
  deathtouch: e('Deathtouch', '☠', 'Green-black venom seeps from the bottom edge.', 'The card it damages is splashed with venom, then decays.', 'Deal damage'),
  defender: e('Defender', '🛡', 'A stone wall braces the bottom edge.', 'Trying to attack with it hits an invisible barrier with a clank.', 'Try to attack'),
  doubleStrike: e('Double strike', '⚔', 'A golden shimmer and crossed blades on the frame.', 'Two lunges: a crimson slash, then a heavier golden one.', 'Attack'),
  enchant: e('Enchant', '⛓', 'Arcane chains wrap the enchanted card.', 'The chains shoot out as it attaches, and snap with sparks when the card leaves.', 'Attach, then remove'),
  firstStrike: e('First strike', '🗡', 'A silver glint sweeps across the art.', 'It snaps forward and hits before the other card moves.', 'Fight'),
  flash: e('Flash', '⚡', 'Nothing while it rests.', 'It arrives in a crackle of lightning with a shockwave.', 'Enter'),
  flying: e('Flying', '🕊', 'Wings at both sides; it hovers with a deeper shadow.', 'It attacks in a high arc; a ground blocker bounces off the air.', 'Attack over a blocker'),
  haste: e('Haste', '🔥', 'A ready, ember-lit border.', 'It enters in speed lines that burn the sickness away, and trails fire.', 'Enter and attack'),
  hexproof: e('Hexproof', '⬡', 'A faint hexagon grid pulses over the card.', 'An opponent’s targeting arrow ricochets off.', 'Target it'),
  indestructible: e('Indestructible', '💠', 'Heavy gold trim with rising forge sparks.', 'Lethal damage cracks it; it fuses back with an anvil clang.', 'Destroy it'),
  lifelink: e('Lifelink', '✚', 'A warm heartbeat glow.', 'Orbs of light fly to its controller’s life total.', 'Deal damage'),
  menace: e('Menace', '👁', 'Shadow wisps and two glowing eyes.', 'Two blocker slots light up; a single blocker is warned.', 'Attack'),
  reach: e('Reach', '🏹', 'Vines and arrows rise from the top edge.', 'Tethers shoot up and pull a flyer down.', 'Block a flyer'),
  trample: e('Trample', '🐾', 'Dust and tremor rings under the card.', 'It smashes through the blocker into the player, shaking the screen.', 'Attack through'),
  vigilance: e('Vigilance', '☼', 'A compass halo turns behind the card.', 'It lunges upright and snaps back, ready.', 'Attack'),
  protection: r('Protection', '✦', 'A barrier in the protected color hums around it.', 'A matching attack or spell splashes off and fizzles.', 'Target it'),
  banding: r('Banding', '∞', 'Gold links on both sides.', 'The band locks together and lunges as one.', 'Attack as a band'),
  fear: r('Fear', '🌑', 'Black smoke drips around the border.', 'Waves of shadow make ineligible blockers recoil and gray out.', 'Attack'),
  intimidate: r('Intimidate', '💢', 'An aura in the card’s own color flares.', 'A shockwave of that color locks out other colors.', 'Attack'),
  landwalk: r('Landwalk', '🌊', 'Terrain particles drift around the base.', 'It sinks into a portal and surfaces in front of the opponent.', 'Walk past'),
  shroud: r('Shroud', '🌫', 'A purple-silver fog veils the edges.', 'Any targeting arrow dissolves in the fog.', 'Target it'),
};

/** What a card's effects need to know about it. */
export interface FxCard {
  ids: FxId[];
  /** The colors protected from, for the barrier's tint. */
  protection: string[];
  /** The land type walked, for the particles and the portal. */
  land: string | null;
}

const WORDS: readonly [FxId, RegExp][] = [
  ['deathtouch', /^deathtouch$/],
  ['defender', /^defender$/],
  ['doubleStrike', /^double strike$/],
  ['enchant', /^enchant /],
  ['firstStrike', /^first strike$/],
  ['flash', /^flash$/],
  ['flying', /^flying$/],
  ['haste', /^haste$/],
  ['hexproof', /^hexproof( from .+)?$/],
  ['indestructible', /^indestructible$/],
  ['lifelink', /^lifelink$/],
  ['menace', /^menace$/],
  ['reach', /^reach$/],
  ['trample', /^trample( over planeswalkers)?$/],
  ['vigilance', /^vigilance$/],
  ['protection', /^protection from .+$/],
  ['banding', /^(banding|bands with other .+)$/],
  ['fear', /^fear$/],
  ['intimidate', /^intimidate$/],
  ['landwalk', /^(\w+ )?(plains|island|swamp|mountain|forest|land|desert)walk$/],
  ['shroud', /^shroud$/],
];

const COLOR_WORDS = ['white', 'blue', 'black', 'red', 'green'];

/**
 * The keywords a card has printed on it. Only a line made of keywords counts, so "creatures you
 * control gain flying" or "target creature with flying" give the card nothing.
 */
export function keywordsFromText(text: string): FxCard {
  const found = new Set<FxId>();
  const protection = new Set<string>();
  let land: string | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\([^)]*\)/g, '').trim().replace(/\.$/, '').toLowerCase();
    if (line === '') continue;
    const parts = line.split(/[,;] */).map((p) => p.trim()).filter(Boolean);
    const ids = parts.map((p) => WORDS.find(([, re]) => re.test(p))?.[0]);
    // "protection from black and from red" stays one part; anything unknown means it is a sentence.
    if (ids.some((id) => id === undefined)) continue;
    parts.forEach((part, i) => {
      found.add(ids[i]!);
      if (ids[i] === 'protection') for (const c of COLOR_WORDS) if (part.includes(c)) protection.add(c);
      if (ids[i] === 'landwalk') land = /(plains|island|swamp|mountain|forest|desert)/.exec(part)?.[1] ?? 'land';
    });
  }
  return { ids: FX_IDS.filter((id) => found.has(id)), protection: [...protection], land };
}

/**
 * A card in a rules game: the engine's keywords (which include granted and lost ones), plus what
 * only the printed text says.
 */
export function mergeKeywords(engine: readonly string[], printed: FxCard): FxCard {
  const found = new Set<string>(engine);
  // The engine does not track these, so the card's own text decides.
  for (const id of ['enchant', 'banding', 'landwalk', 'fear', 'intimidate', 'shroud', 'protection', 'flash'] as const) {
    if (printed.ids.includes(id)) found.add(id);
  }
  return { ids: FX_IDS.filter((id) => found.has(id)), protection: printed.protection, land: printed.land };
}
