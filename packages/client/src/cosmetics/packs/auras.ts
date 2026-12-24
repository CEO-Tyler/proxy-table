// A hundred and fifty themed auras: ten ideas for each theme in its theme's colourways, named for
// both. The higher the tier, the more layers an idea is given.
import * as art from '../art/things.js';
import { star, type C } from '../art/kit.js';
import { aura, lookOf } from '../auras/base.js';
import * as L from '../auras/layers.js';
import type { Layer } from '../auras/layers.js';
import { WAYS } from '../moves/pack.js';
import type { AuraCosmetic } from '../types.js';
import { seeds, slugOf, type Flavour } from './themes.js';

interface Idea {
  name: string;
  blurb: string;
  /** What flows behind, and what drifts: always worn. */
  base: Layer[];
  /** The set piece, from Rare up. */
  piece: Layer;
  /** A second, from Epic up. */
  extra: Layer;
}

const idea = (name: string, blurb: string, base: Layer[], piece: Layer, extra: Layer): Idea => ({ name, blurb, base, piece, extra });
const drift = (motion: L.Motion, bit: keyof typeof L.BITS, size = 5, count = 18): Layer => L.particles(motion, L.BITS[bit], size, count);
const ring = (draw: (c: C) => void, size = 15, n = 4): Layer => L.orbit((c) => draw(c), size, n);
const over = (draw: (c: C, s: number) => void, size = 17): Layer => L.crest((c, _look, s) => draw(c, s), size);

const IDEAS: Record<Flavour, readonly Idea[]> = {
  magic: [
    idea('Inferno', 'Living fire pours off the card.', [L.flames, drift('rise', 'ember', 4.5, 22)], L.floor('runes'), L.wings('flame')),
    idea('Tempest', 'A storm with your card at its eye.', [L.arcs, drift('swarm', 'rune', 4, 8)], L.pulse, ring((c) => art.soulGem(c, '#8ad8ff'), 11)),
    idea('Glacier', 'Frozen air and falling snow.', [L.mist, drift('fall', 'snow', 5, 22)], ring((c) => art.iceShard(c), 17, 5), L.aurora),
    idea('Wildwood', 'Vines of green light and turning leaves.', [L.ribbons, drift('fall', 'leaf', 5.5)], L.floor('runes'), drift('swarm', 'firefly', 4, 12)),
    idea('Archmage', 'Circles within circles, all of them working.', [L.rays, drift('rise', 'rune', 4.5, 10)], L.floor('runes'), ring((c) => art.soulGem(c, '#c88aff'), 13, 5)),
    idea('Phoenix', 'Wings of flame that never burn out.', [L.flames, drift('rise', 'ember', 4, 20)], L.wings('flame'), over((c, s) => art.phoenix(c, Math.sin(s * 6)), 18)),
    idea('Abyss', 'Things look out of the dark at you.', [L.mist, drift('rise', 'soul', 6, 12)], ring((c) => art.skullWraith(c, 0), 15, 3), L.ribbons),
    idea('Seraph', 'Wide wings of clean light.', [L.rays, drift('fall', 'feather', 5, 14)], L.wings('light'), drift('rise', 'glitter', 4.5, 14)),
    idea('Tidecaller', 'The sea rises round you and stays.', [L.tide, drift('rise', 'bubble', 4.5, 20)], L.pulse, drift('burst', 'glitter', 4, 10)),
    idea('Starweaver', 'A night sky, spun close.', [L.aurora, drift('swarm', 'star', 3.5, 16)], ring((c) => art.meteor(c), 12, 4), drift('fall', 'glitter', 5, 14)),
  ],
  scrolls: [
    idea('Dragon Wings', 'The wings of something very old unfold behind you.', [L.mist, drift('rise', 'ash', 4, 22)], L.wings('dragon'), L.floor('runes')),
    idea('Voice of the Peak', 'The air still shakes with the word you said.', [L.pulse, drift('burst', 'rune', 5, 12)], over((c) => art.dragonHead(c, 0.3, '#5a6478', '#1a1e28', '#ffd23f'), 19), L.ribbons),
    idea('Sovngarde', 'The lights of the hall of heroes.', [L.aurora, drift('rise', 'soul', 5, 14)], L.floor('runes'), over((c) => art.hornedHelm(c), 16)),
    idea('Daedric Shroud', 'A bargain you can see.', [L.mist, drift('rise', 'ash', 4.5, 24)], ring((c) => art.ebonyBlade(c, '#ff3a2a'), 22, 3), L.wings('bone')),
    idea('Companion’s Fury', 'Axes and fire from the mead hall.', [L.flames, drift('burst', 'spark', 4.5, 20)], ring((c) => art.nordAxe(c), 18, 3), L.floor('runes')),
    idea('Winterhold', 'The college weather follows you out.', [L.mist, drift('fall', 'snow', 5, 24)], ring((c) => art.iceShard(c), 17, 5), L.aurora),
    idea('Dwemer Engine', 'Brass turns, steam hisses, nobody knows why.', [L.arcs, drift('burst', 'spark', 4, 16)], L.floor('gear'), ring((c) => art.dwemerGear(c, 0), 15, 5)),
    idea('Night Hunt', 'The pack walks with you.', [L.mist, drift('swarm', 'firefly', 4, 14)], ring((c) => art.wolfHead(c, '#c8d4e4', '#1a2030'), 15, 3), drift('rise', 'soul', 5, 8)),
    idea('Soul Harvest', 'Every soul you take, circling.', [L.ribbons, drift('rise', 'soul', 6, 16)], over((c) => art.soulGem(c, '#c87aff'), 15), L.floor('runes')),
    idea('Jarl’s Honor', 'Gold, a helm and a long title.', [L.rays, drift('fall', 'coin', 5, 16)], over((c) => art.hornedHelm(c), 17), ring((c) => art.sweetroll(c), 12, 4)),
  ],
  hoops: [
    idea('On Fire', 'Three straight and the rim is smoking.', [L.flames, drift('rise', 'ember', 4.5, 22)], over((c) => art.basketball(c), 15), ring((c) => art.basketball(c), 12, 4)),
    idea('Showtime', 'Spotlights, confetti and the rock in orbit.', [L.rays, drift('fall', 'confetti', 4, 24)], ring((c) => art.basketball(c), 14, 4), L.floor('court')),
    idea('Hall of Fame', 'The hardware, under lights.', [L.rays, drift('rise', 'glitter', 5, 16)], over((c) => art.trophy(c), 18), L.floor('court')),
    idea('Buzzer', 'Zero on the clock and the arena erupts.', [L.pulse, drift('burst', 'spark', 4.5, 18)], over((c) => art.shotClock(c, '0.0'), 18), drift('fall', 'confetti', 4, 20)),
    idea('Home Court', 'Your floor, your shoes, your rules.', [L.mist, drift('fall', 'confetti', 4, 14)], L.floor('court'), ring((c) => art.sneaker(c, '#ffffff', '#c8102e'), 17, 3)),
    idea('Splash Zone', 'Every one of them finds water.', [L.tide, drift('fall', 'ball', 4, 8)], over((c) => art.hoop(c), 18), drift('rise', 'bubble', 4, 16)),
    idea('Crowd Roar', 'Every seat is on its feet.', [L.pulse, drift('fall', 'confetti', 4.5, 26)], ring((c) => art.foamFinger(c, '#ffd23f'), 16, 4), L.rays),
    idea('Crossover', 'Too quick to follow.', [L.arcs, drift('swarm', 'spark', 4, 12)], ring((c) => art.basketball(c), 14, 3), L.floor('court')),
    idea('Ice Water', 'Never once rattled.', [L.mist, drift('fall', 'snow', 5, 22)], over((c) => art.basketball(c), 14), L.aurora),
    idea('Above the Rim', 'You live up there now.', [L.ribbons, drift('rise', 'glitter', 4.5, 14)], ring((c) => art.dunkArm(c, '#c8844a', '#ffd23f'), 17, 3), over((c) => art.hoop(c), 18)),
  ],
  usa: [
    idea('Eagle Wings', 'Spread wide, as is only right.', [L.rays, drift('fall', 'feather', 5.5, 14)], L.wings('feather'), over((c, s) => art.eagle(c, Math.sin(s * 4)), 18)),
    idea('Fourth of July', 'The display never ends.', [L.pulse, drift('burst', 'glitter', 6, 22)], ring((c) => art.firework(c, '#d4172a'), 14, 5), drift('rise', 'spark', 5, 14)),
    idea('Old Glory', 'The colors, the stars and a salute.', [L.ribbons, drift('rise', 'star', 4, 14)], over((c, s) => art.flag(c, s), 19), L.floor('stars')),
    idea('Liberty', 'A torch held high over the harbor.', [L.rays, drift('rise', 'ember', 4, 16)], over((c, s) => art.libertyTorch(c, s), 17), L.floor('stars')),
    idea('Frontier Dust', 'Hats, tumbleweed country, long shadows.', [L.mist, drift('swarm', 'leaf', 4, 14)], ring((c) => art.stetson(c), 16, 3), over((c) => star(c, 0, 0, 44, '#ffd23f', '#5a3a00', 6, 0.55), 12)),
    idea('Stampede', 'The ground shakes and the dust rises.', [L.mist, drift('burst', 'ash', 4.5, 24)], over((c) => art.bisonHead(c), 18), L.flames),
    idea('Bell Toll', 'Ringing, and not stopping.', [L.pulse, drift('rise', 'star', 4, 14)], over((c) => art.libertyBell(c), 17), L.rays),
    idea('Gold Rush', 'You struck it.', [L.rays, drift('fall', 'coin', 5, 22)], drift('burst', 'glitter', 5, 14), L.floor('stars')),
    idea('Lone Star', 'One big one and the sky to itself.', [L.aurora, drift('fall', 'star', 3.5, 16)], over((c) => star(c, 0, 0, 48, '#ffffff', '#c8102e', 5, 0.42), 15), L.floor('stars')),
    idea('Cannon Smoke', 'The smoke of an opening volley.', [L.mist, drift('burst', 'spark', 4.5, 18)], ring((c) => art.cannonball(c), 12, 5), over((c) => art.cannon(c), 16)),
  ],
};

const counts: Record<Flavour, number> = { magic: 0, scrolls: 0, hoops: 0, usa: 0 };

export const PACK_AURAS: readonly AuraCosmetic[] = seeds(150, 1, ['Aura']).map(({ flavour, rarity, tier }) => {
  const nth = counts[flavour]++;
  const ideas = IDEAS[flavour];
  const made = ideas[nth % ideas.length]!;
  const ways = WAYS[flavour];
  const [word, a, b, d] = ways[(Math.floor(nth / ideas.length) + (nth % ideas.length) + 3) % ways.length]!;
  const name = `${word} ${made.name}`;
  const layers: Layer[] = [L.bloom, ...made.base];
  if (tier >= 3) layers.push(made.piece);
  if (tier >= 4) layers.push(made.extra);
  if (tier >= 6) layers.push(L.pulse);
  if (tier >= 8) layers.push(L.prism);
  return aura(slugOf(name), name, rarity, made.blurb, lookOf(a, b, d, tier), layers);
});
