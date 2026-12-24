// Two hundred more soundboard effects, fifty per theme, each with the picture of its family.
import type { Flavour } from '../../cosmetics/packs/themes.js';
import { spread } from '../../cosmetics/rarity.js';
import type { Sound } from './sounds.js';

type Kind = 'shout' | 'roar' | 'drums' | 'fanfare' | 'jingle' | 'lute' | 'organ' | 'choir' | 'sting' | 'chime' | 'magic' | 'bell' | 'horn' | 'buzz' | 'crowd' | 'swish' | 'bounce' | 'squeak' | 'whistle' | 'slam' | 'whoosh' | 'thunder' | 'clink' | 'screech' | 'howl' | 'firework' | 'train' | 'boing' | 'march';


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
  .map(([name, kind], i) => ({
    id: `sound-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    icon: ICON[kind],
    rarity: rarities[(i * 7 + 3) % 200]!,
    blurb: `A ${kind} from the ${PLACE[Math.floor(i / 50)]}.`,
  }));
