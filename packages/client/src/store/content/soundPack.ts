// Two hundred more soundboard effects, fifty per theme. Each names a family of sound; its place in
// the list sets pitch and pace, and its tier adds layers. All synthesised: no recordings.
import type { Flavour } from '../../cosmetics/packs/themes.js';
import { spread, tierOf, type Rarity } from '../../cosmetics/rarity.js';
import type { Sound, Synth } from './sounds.js';

/** `f` is a pitch factor, `d` a length factor, `v` a variant number. */
type Family = (s: Synth, f: number, d: number, v: number) => void;

const notes = (s: Synth, list: readonly number[], f: number, step: number, long: number, shape: OscillatorType, gain: number): void =>
  list.forEach((n, i) => n && s.tone(n * f, n * f, i * step, long, shape, gain));

const TUNES = [[0, 4, 7, 12], [0, 0, 7, 0, 12], [0, 3, 7, 10, 12], [12, 7, 4, 0], [0, 5, 7, 12, 7, 12], [0, 2, 4, 5, 7], [7, 7, 7, 3], [0, 12, 7, 12, 16]];
const tune = (v: number, base: number): number[] => TUNES[v % TUNES.length]!.map((semi) => base * 2 ** (semi / 12));

const FAMILIES = {
  shout: (s, f, d) => [0, 0.28 * d, 0.56 * d].forEach((at, i) => {
    const long = i === 2 ? 0.9 * d : 0.22 * d;
    s.tone(110 * f * (1 + i * 0.12), 62 * f, at, long, 'sawtooth', 0.3);
    s.noise(at, long, 1500 * f, 250, 0.35, 'bandpass');
  }),
  roar: (s, f, d) => {
    s.tone(95 * f, 48 * f, 0, 1.3 * d, 'sawtooth', 0.3);
    s.tone(143 * f, 70 * f, 0.05, 1.2 * d, 'square', 0.12);
    s.noise(0, 1.3 * d, 900 * f, 160, 0.4);
  },
  drums: (s, f, d, v) => [0, 0.18, 0.36, 0.46, 0.64].slice(0, 3 + (v % 3)).forEach((at) => {
    s.tone(120 * f, 48 * f, at * d, 0.2, 'sine', 0.75);
    s.noise(at * d, 0.05, 1200, 200, 0.25);
  }),
  fanfare: (s, f, d, v) => notes(s, tune(v, 392), f, 0.13 * d, 0.3 * d, 'sawtooth', 0.17),
  jingle: (s, f, d, v) => notes(s, tune(v + 2, 660), f, 0.08 * d, 0.16 * d, 'square', 0.16),
  lute: (s, f, d, v) => tune(v + 4, 262).forEach((n, i) => {
    s.tone(n * f, n * f, i * 0.17 * d, 0.5 * d, 'triangle', 0.32);
    s.tone(n * f * 2, n * f * 2, i * 0.17 * d, 0.2 * d, 'sine', 0.1);
  }),
  organ: (s, f, d, v) => tune(v, 294).forEach((n, i) => {
    s.tone(n * f, n * f, i * 0.15 * d, 0.22 * d, 'square', 0.16);
    s.tone(n * f / 2, n * f / 2, i * 0.15 * d, 0.22 * d, 'triangle', 0.2);
  }),
  choir: (s, f, d) => [220, 277, 330, 440].forEach((n, i) => s.tone(n * f * 0.99, n * f * 1.01, i * 0.04, 1.6 * d, 'sine', 0.13)),
  sting: (s, f, d) => [[196, 0, 0.16], [196, 0.22, 0.16], [156, 0.48, 0.9]].forEach(([n, at, long]) => s.tone(n! * f, n! * f, at! * d, long! * d, 'sawtooth', 0.28)),
  chime: (s, f, d, v) => tune(v, 1047).forEach((n, i) => s.tone(n * f, n * f, i * 0.07 * d, 0.8 * d, 'sine', 0.16)),
  magic: (s, f, d, v) => {
    for (let i = 0; i < 10; i++) s.tone((500 + ((i * (v + 3) * 137) % 1400)) * f, (900 + i * 90) * f, i * 0.055 * d, 0.14, 'sine', 0.16);
    s.noise(0, 0.6 * d, 6000, 9000, 0.12, 'highpass');
  },
  bell: (s, f, d, v) => [0, 0.34, 0.68].slice(0, 1 + (v % 3)).forEach((at) => [660, 1660, 2480].forEach((n, i) => s.tone(n * f, n * f, at * d, (0.9 - i * 0.25) * d, 'sine', 0.24 - i * 0.06))),
  horn: (s, f, d, v) => [[0, 0.18], [0.24, 0.6]].forEach(([at, long]) => [233, 294, 349].forEach((n) => s.tone(n * f * (1 + (v % 3) * 0.06), n * f, at! * d, long! * d, 'sawtooth', 0.14))),
  buzz: (s, f, d, v) => {
    for (let i = 0; i < 1 + (v % 3); i++) {
      s.tone(160 * f, 155 * f, i * 0.4 * d, 0.3 * d, 'square', 0.28);
      s.tone(168 * f, 163 * f, i * 0.4 * d, 0.3 * d, 'sawtooth', 0.25);
    }
  },
  crowd: (s, f, d, v) => {
    s.noise(0, 1.7 * d, 600 * f, (v % 2 ? 1800 : 350) * f, 0.4, 'bandpass');
    [420, 530, 610].forEach((n, i) => s.tone(n * f, n * f * (v % 2 ? 1.3 : 0.78), i * 0.1, 1.2 * d, 'sawtooth', 0.045));
  },
  swish: (s, f, d) => {
    s.noise(0, 0.32 * d, 8000 * f, 1600, 0.5, 'bandpass');
    s.tone(1900 * f, 600 * f, 0.02, 0.2 * d, 'sine', 0.08);
  },
  bounce: (s, f, d, v) => [0, 0.24, 0.42, 0.56, 0.67, 0.75].slice(0, 3 + (v % 4)).forEach((at, i) => s.tone(150 * f, 60 * f, at * d, 0.13, 'sine', 0.75 - i * 0.07)),
  squeak: (s, f, d, v) => [0, 0.15, 0.3].slice(0, 1 + (v % 3)).forEach((at) => s.tone(1900 * f, 3100 * f, at * d, 0.09 * d, 'sawtooth', 0.14)),
  whistle: (s, f, d, v) => {
    for (let i = 0; i < 3 + (v % 5); i++) s.tone((i % 2 ? 2500 : 2800) * f, (i % 2 ? 2500 : 2800) * f, i * 0.05 * d, 0.06, 'sine', 0.24);
  },
  slam: (s, f, d) => {
    s.noise(0, 0.5 * d, 3000, 90, 0.75);
    s.tone(110 * f, 34 * f, 0, 0.6 * d, 'sine', 0.8);
    s.tone(420 * f, 390 * f, 0.08, 0.45 * d, 'triangle', 0.2);
  },
  whoosh: (s, f, d, v) => s.noise(0, 0.6 * d, (v % 2 ? 4000 : 300) * f, (v % 2 ? 300 : 4000) * f, 0.55, 'bandpass'),
  thunder: (s, f, d) => {
    s.noise(0, 0.12, 6000, 2000, 0.5, 'highpass');
    s.noise(0.08, 1.8 * d, 500 * f, 50, 0.8);
    s.tone(60 * f, 30 * f, 0.1, 1.4 * d, 'sine', 0.55);
  },
  clink: (s, f, d, v) => [0, 0.09, 0.21].slice(0, 1 + (v % 3)).forEach((at, i) => {
    s.tone((2100 + i * 240) * f, (2050 + i * 240) * f, at * d, 0.18 * d, 'square', 0.1);
    s.tone((3300 + i * 110) * f, (3300 + i * 110) * f, at * d, 0.3 * d, 'sine', 0.16);
  }),
  screech: (s, f, d) => {
    s.tone(2600 * f, 1500 * f, 0, 0.7 * d, 'sawtooth', 0.13);
    s.tone(2750 * f, 1600 * f, 0.02, 0.6 * d, 'square', 0.07);
    s.noise(0, 0.5 * d, 4000, 2500, 0.15, 'bandpass');
  },
  howl: (s, f, d) => {
    s.tone(300 * f, 620 * f, 0, 0.5 * d, 'triangle', 0.3);
    s.tone(620 * f, 560 * f, 0.5 * d, 0.6 * d, 'triangle', 0.3);
    s.tone(560 * f, 340 * f, 1.1 * d, 0.5 * d, 'triangle', 0.24);
  },
  firework: (s, f, d, v) => {
    for (let i = 0; i < 2 + (v % 3); i++) {
      const at = i * 0.42 * d;
      s.tone(500 * f, 1900 * f, at, 0.25, 'sine', 0.14);
      s.noise(at + 0.27, 0.45 * d, 7000 * f, 300, 0.5);
    }
  },
  train: (s, f, d) => [0, 0.55].forEach((at) => [311, 370, 466].forEach((n) => s.tone(n * f, n * f, at * d, 0.45 * d, 'triangle', 0.18))),
  boing: (s, f, d, v) => {
    s.tone(140 * f, (480 + (v % 4) * 90) * f, 0, 0.18 * d, 'sine', 0.5);
    s.tone(500 * f, 220 * f, 0.18 * d, 0.34 * d, 'sine', 0.4);
  },
  march: (s, f, d, v) => {
    for (let i = 0; i < 12; i++) s.noise(i * 0.09 * d, 0.05, 1500, 600, i % 4 ? 0.2 : 0.45);
    notes(s, tune(v + 1, 880), f, 0.22 * d, 0.14 * d, 'square', 0.1);
  },
} satisfies Record<string, Family>;

type Kind = keyof typeof FAMILIES;

const ICON: Record<Kind, string> = {
  shout: '🗣️', roar: '🐉', drums: '🥁', fanfare: '🎺', jingle: '✨', lute: '🪕', organ: '🎹', choir: '🎼', sting: '🎭', chime: '🔮', magic: '🪄', bell: '🔔', horn: '📯', buzz: '🚨', crowd: '👥', swish: '🏀', bounce: '⛹️', squeak: '👟', whistle: '😗', slam: '💥', whoosh: '💨', thunder: '⛈️', clink: '🪙', screech: '🦅', howl: '🐺', firework: '🎆', train: '🚂', boing: '🤸', march: '🥾',
};

/** "Name/family" */
const LISTS: Record<Flavour, string> = {
  magic: 'Tap the Lands/clink,Counterspell/whoosh,Lightning Bolt/thunder,Planeswalk/magic,Summon Sickness/boing,Dragon Spark/roar,Mana Flood/swish,Card Draw/chime,Board Wipe/slam,Topdeck Miracle/choir,Graveyard Call/howl,Trample/drums,Flying In/whoosh,Deathtouch/sting,Lifelink/chime,Enter the Battlefield/fanfare,Exile Zone/whoosh,Scry Glimmer/magic,Combat Phase/march,Goblin Giggle/jingle,Elf Harp/lute,Angel Choir/choir,Demon Pact/sting,Wolf Token/howl,Treasure Token/clink,Island Tide/whoosh,Mountain Rumble/thunder,Forest Flute/lute,Swamp Dread/organ,Plains Bell/bell,Mulligan/boing,Land Drop/drums,Critical Hit/slam,Sacrifice/bell,Proliferate/jingle,Storm Count/thunder,Shuffle Up/swish,Victory Sigil/fanfare,Defeat Knell/bell,Phoenix Cry/screech,Kraken Wake/roar,Portal Hum/magic,Curse Laid/organ,Blessing/choir,Ambush/sting,War Horn/horn,Arcane Alarm/buzz,Fairy Dust/chime,Golem Step/slam,Final Spell/fanfare',
  scrolls: 'Unrelenting Force/shout,Fire Breath Shout/roar,Whirlwind Sprint/whoosh,Clear Skies/shout,Become Ethereal/magic,Storm Call/thunder,Dragon Overhead/roar,Word Wall/choir,Sweetroll Stolen/sting,Level Up Skyward/fanfare,Quest Added/bell,Quest Complete/fanfare,Lockpick Snap/clink,Septim Purse/clink,Tavern Lute/lute,Mead Toast/clink,Guard Halt/horn,Arrow Loosed/whoosh,Knee Shot/boing,Giant Club/slam,Mammoth Trumpet/horn,Skeever Squeal/screech,Wolf of the Pale/howl,Draugr Rise/howl,Daedric Laugh/organ,Oblivion Opens/thunder,Soul Trap/magic,Shrine Blessing/choir,Forge Hammer/clink,Fort Drums/drums,Dwemer Gears/buzz,Centurion Stomp/slam,Sneak Attack/sting,Hidden Then Detected/sting,Cheese Summoned/jingle,Fast Travel/whoosh,Wagon Ride/bounce,Greybeard Summons/shout,Sovngarde Hall/choir,Companions March/march,Nightingale Call/chime,Atronach Spark/magic,Frost Spell/chime,Flame Spell/whoosh,Healing Hands/chime,Iron War Horn/horn,Steel Unsheathed/clink,Temple Bell/bell,Bard Encore/lute,Dragon Soul Taken/choir',
  hoops: 'Pure Swish/swish,Rim Rattle/slam,Backboard Shatter/slam,Shot Clock Expired/buzz,Halftime Horn/horn,Tip Off/whistle,Technical Foul/whistle,Travel Call/whistle,Sneaker Screech/squeak,Crossover/squeak,Between the Legs/bounce,Hard Dribble/bounce,Alley Oop/whoosh,Poster Dunk/slam,Tomahawk/slam,Three from Downtown/jingle,Buzzer Beater/buzz,And One/drums,Defense Chant/drums,Arena Organ Charge/organ,Organ Riff/organ,Crowd Eruption/crowd,Road Boos/crowd,Road Silence Ooh/crowd,Home Court Roar/crowd,Airball Chant/crowd,Clank City/clink,Off the Glass/bounce,Ankles Gone/boing,Splash Zone/swish,Heat Check/whoosh,Ice Cold/chime,MVP Chant/choir,Banner Raising/fanfare,Ring Night/fanfare,Parade Day/march,Trophy Lift/choir,Draft Pick/bell,Lineup Intro/organ,Lights Down/sting,Game Seven/sting,Overtime/buzz,Timeout/horn,Sub Buzzer/buzz,Free Throw Hush/chime,Stepback/squeak,No Look Pass/swish,Block Party/slam,Full Court Press/drums,Mascot Spring/boing',
  usa: 'Liberty Bell/bell,Eagle Screech/screech,Fourth of July/firework,Grand Finale/firework,Bottle Rocket/firework,Marching Band/march,Fife and Drum/march,Yankee Tune/jingle,Reveille/horn,Taps at Dusk/horn,Cavalry Charge/horn,Steam Train/train,Golden Spike/clink,Gold Panned/clink,Saloon Piano/organ,Banjo Breakdown/lute,Front Porch Pickin/lute,Coyote Night/howl,Prairie Thunder/thunder,Bison Stampede/drums,Rodeo Buzzer/buzz,Bull Loose/roar,Grizzly Growl/roar,Bayou Frogs/boing,Cicada Summer/buzz,Church Social/choir,Gospel Lift/choir,Town Crier/shout,Auctioneer Hey/shout,Cattle Drive/shout,Rocket Launch/roar,Moon Landing Beep/jingle,Mission Control/buzz,Route 66 Roll By/whoosh,Muscle Car/roar,Diner Order Up/bell,Jukebox/jingle,Ballgame Organ/organ,Crack of the Bat/slam,Stadium Wave/crowd,Election Night/crowd,Gavel Bang/slam,Quill Signature/swish,Tea Overboard/swish,Minuteman Alert/whistle,Lighthouse Horn/horn,Old Faithful/whoosh,Canyon Echo/howl,Snowbird Chime/chime,Stars and Sparkle/magic',
};

const rarities = spread(200);
const PLACE = ['spellbook', 'northern holds', 'arena', 'heartland'];

export const PACK_SOUNDS: readonly Sound[] = (Object.keys(LISTS) as Flavour[])
  .flatMap((flavour) => LISTS[flavour].split(',').map((entry) => entry.split('/') as [string, Kind]))
  .map(([name, kind], i) => {
    const rarity: Rarity = rarities[(i * 7 + 3) % 200]!;
    const tier = tierOf(rarity);
    // Its place among the sounds of its family decides how it differs from them.
    const v = Math.floor(i / 3) + i;
    const pitch = 0.8 + ((i * 37) % 11) * 0.045;
    const pace = 0.82 + ((i * 53) % 7) * 0.065;
    return {
      id: `sound-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name,
      icon: ICON[kind],
      rarity,
      blurb: `A ${kind} from the ${PLACE[Math.floor(i / 50)]}.`,
      play(s: Synth) {
        FAMILIES[kind](s, pitch, pace, v);
        if (tier >= 5) (FAMILIES.chime as Family)(s, pitch * 1.5, pace, v);
        if (tier >= 7) (FAMILIES.slam as Family)(s, pitch * 0.8, pace, v);
      },
    };
  });
