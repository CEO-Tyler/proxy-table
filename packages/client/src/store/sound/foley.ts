// The instruments and objects the soundboard is made from. Each adds itself to a take at a time.
import { rng } from '../../cosmetics/fx.js';
import { drive, env, filter, gainCurve, Mix, modal, noise, osc, path, pluck, sum, voice, type Vowel, type VoiceOptions, type Wave } from './dsp.js';

export type Cue = (m: Mix) => void;

export const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

// ---- impacts -------------------------------------------------------------------------------
/** A deep hit: the chest thump under anything big. */
export const boom = (m: Mix, at: number, gain = 1, pitch = 55, long = 0.9): void => {
  m.add(env(osc(long, path([0, pitch * 2.4], [0.05, pitch], [long, pitch * 0.55])), 0.002, 4), at, gain);
  m.add(env(filter(noise(long * 0.7, 'brown', 2), 'low', path([0, 900], [long * 0.6, 120])), 0.002, 5), at, gain * 0.7);
  m.add(env(filter(noise(0.05, 'white', 4), 'band', 1800, 0.7), 0.001, 5), at, gain * 0.35);
};
export const thud = (m: Mix, at: number, gain = 1, pitch = 90): void => {
  m.add(env(osc(0.22, path([0, pitch * 1.8], [0.04, pitch], [0.22, pitch * 0.7])), 0.002, 5), at, gain);
  m.add(env(filter(noise(0.09, 'pink', 6), 'low', 700), 0.001, 6), at, gain * 0.9);
};
/** Splinters and pebbles: many tiny bright grains. */
export const debris = (m: Mix, at: number, long: number, count: number, low = 1500, high = 7000, gain = 0.25, seed = 1): void => {
  const random = rng(seed * 101 + count);
  for (let i = 0; i < count; i++) {
    const when = random() ** 1.7 * long;
    const f = low + random() * (high - low);
    m.add(env(filter(noise(0.008 + random() * 0.03, 'white', seed + i), 'band', f, 3 + random() * 8), 0.0005, 6), at + when, gain * (1 - when / (long * 1.2)) * (0.4 + random()), random() * 1.6 - 0.8);
  }
};
export const glass = (m: Mix, at: number, gain = 0.7): void => {
  const random = rng(91);
  m.add(env(filter(noise(0.18, 'white', 8), 'high', 2600), 0.001, 7), at, gain);
  for (let i = 0; i < 34; i++) {
    const f = 1900 + random() * 7000;
    m.add(modal([[f, 1, 0.05 + random() * 0.25], [f * 1.51, 0.5, 0.05]], 0, i), at + random() ** 2 * 0.7, gain * 0.14 * random(), random() * 1.6 - 0.8);
  }
};

// ---- metal, wood, coin ---------------------------------------------------------------------
export const bell = (m: Mix, at: number, f = 440, gain = 0.5, ring = 2.4): void => {
  const ratios: [number, number, number][] = [[0.5, 0.35, 1], [1, 1, 0.8], [1.19, 0.6, 0.65], [1.56, 0.35, 0.5], [2, 0.55, 0.45], [2.66, 0.3, 0.3], [3.01, 0.22, 0.25], [4.1, 0.14, 0.18], [5.43, 0.08, 0.12]];
  m.add(modal(ratios.map(([r, a, d]) => [f * r, a, ring * d] as const), 0.5), at, gain * 0.5);
  // The slow beat of a real casting.
  m.add(modal([[f * 1.004, 0.6, ring * 0.7], [f * 2.011, 0.3, ring * 0.4]], 0), at, gain * 0.35, 0.3);
};
export const iron = (m: Mix, at: number, f = 520, gain = 0.6, ring = 0.7): void => {
  m.add(modal([[f, 1, ring], [f * 1.47, 0.7, ring * 0.8], [f * 2.09, 0.55, ring * 0.6], [f * 2.93, 0.4, ring * 0.45], [f * 4.21, 0.25, ring * 0.3], [f * 5.7, 0.18, ring * 0.2]], 0.9), at, gain * 0.4);
};
export const anvil = (m: Mix, at: number, gain = 0.7): void => {
  iron(m, at, 940, gain, 1.1);
  thud(m, at, gain * 0.6, 120);
  debris(m, at, 0.25, 14, 4000, 9000, gain * 0.18, 5);
};
export const wood = (m: Mix, at: number, f = 320, gain = 0.7): void => {
  m.add(modal([[f, 1, 0.14], [f * 2.57, 0.5, 0.07], [f * 4.3, 0.25, 0.04]], 0.6), at, gain * 0.7);
  thud(m, at, gain * 0.35, 130);
};
export const coins = (m: Mix, at: number, count = 9, gain = 0.4, spread = 0.5): void => {
  const random = rng(count * 7 + 3);
  for (let i = 0; i < count; i++) {
    const f = 2600 + random() * 2600;
    m.add(modal([[f, 1, 0.22], [f * 1.32, 0.7, 0.18], [f * 2.14, 0.4, 0.1]], 0.35, i), at + random() * spread, gain * (0.25 + random() * 0.45), random() * 1.4 - 0.7);
  }
};
export const sword = (m: Mix, at: number, gain = 0.6): void => {
  // The scrape out of the scabbard, then the steel singing.
  m.add(env(filter(noise(0.4, 'white', 11), 'band', path([0, 1800], [0.38, 7200]), 5), 0.05, 1.5, 0.2), at, gain * 1.2);
  m.add(env(filter(noise(0.4, 'white', 12), 'band', path([0, 3000], [0.38, 9000]), 9), 0.08, 1.5, 0.2), at, gain * 0.7);
  m.add(modal([[2310, 1, 1.4], [3470, 0.6, 1.1], [5230, 0.4, 0.8], [2322, 0.8, 1.2]], 0), at + 0.3, gain * 0.22);
};
export const clash = (m: Mix, at: number, gain = 0.7): void => {
  iron(m, at, 1380, gain, 0.9);
  iron(m, at + 0.006, 1710, gain * 0.7, 0.6);
  debris(m, at, 0.15, 16, 3000, 10000, gain * 0.3, 9);
};
export const chain = (m: Mix, at: number, long = 0.8, gain = 0.4): void => {
  const random = rng(17);
  for (let t = 0; t < long; t += 0.035 + random() * 0.04) iron(m, at + t, 900 + random() * 1600, gain * (0.3 + random() * 0.6), 0.12);
};

// ---- air -----------------------------------------------------------------------------------
export const whoosh = (m: Mix, at: number, long = 0.5, gain = 0.7, from = 250, to = 2600, pan = 0): void => {
  const peak = long * 0.62;
  const shape = path([0, 0], [peak, 1], [long, 0]);
  m.add(gainCurve(filter(noise(long, 'pink', 21), 'band', path([0, from], [peak, to], [long, from * 1.4]), 1.6), shape), at, gain * 2.2, -pan);
  m.add(gainCurve(filter(noise(long, 'white', 22), 'band', path([0, from * 2], [peak, to * 2.2], [long, from * 2]), 5), shape), at, gain * 0.8, pan);
};
export const wind = (m: Mix, at: number, long: number, gain = 0.4, f = 500): void => {
  for (const [seed, pan, rate] of [[31, -0.6, 0.7], [32, 0.6, 1.1]] as const) {
    const gust = (t: number): number => f * (1 + 0.5 * Math.sin(t * rate * 3 + seed) + 0.25 * Math.sin(t * rate * 7.3));
    m.add(gainCurve(filter(noise(long, 'pink', seed), 'band', gust, 3.5), path([0, 0], [long * 0.3, 1], [long, 0])), at, gain * 2, pan);
  }
};
export const fire = (m: Mix, at: number, long: number, gain = 0.6): void => {
  const shape = path([0, 0], [Math.min(0.15, long / 4), 1], [long * 0.7, 0.8], [long, 0]);
  const flicker = (t: number): number => shape(t) * (0.75 + 0.25 * Math.sin(t * 61) * Math.sin(t * 17));
  m.add(gainCurve(filter(noise(long, 'brown', 41), 'low', path([0, 500], [long * 0.3, 1400], [long, 400])), flicker), at, gain);
  m.add(gainCurve(filter(noise(long, 'pink', 42), 'band', 2400, 0.6), flicker), at, gain * 0.35, 0.3);
  debris(m, at, long * 0.9, Math.round(long * 40), 1200, 6000, gain * 0.35, 43);
};
export const zap = (m: Mix, at: number, long = 0.35, gain = 0.6): void => {
  const random = rng(55);
  const steps = Array.from({ length: 64 }, () => 700 + random() * 4200);
  m.add(env(filter(noise(long, 'white', 51), 'band', (t) => steps[Math.floor(t * 130) % 64]!, 6), 0.001, 3), at, gain * 2);
  m.add(env(drive(osc(long, (t) => steps[Math.floor(t * 90) % 64]! / 14, 'square'), 3), 0.001, 4), at, gain * 0.18);
};
export const thunder = (m: Mix, at: number, gain = 1): void => {
  // The crack overhead, then the roll coming back off the hills.
  zap(m, at, 0.09, gain * 0.8);
  m.add(env(filter(noise(0.25, 'white', 61), 'high', 900), 0.001, 6), at + 0.03, gain);
  boom(m, at + 0.07, gain * 0.9, 48, 1.4);
  const roll = path([0, 0.2], [0.15, 1], [0.45, 0.35], [0.7, 0.8], [1.2, 0.25], [1.6, 0.45], [2.4, 0]);
  m.add(gainCurve(filter(noise(2.4, 'brown', 62), 'low', path([0, 700], [2.4, 90])), roll), at + 0.1, gain * 1.2, -0.2);
};
export const water = (m: Mix, at: number, long = 1.4, gain = 0.6): void => {
  m.add(gainCurve(filter(noise(long, 'pink', 71), 'low', path([0, 300], [long * 0.45, 3800], [long, 500])), path([0, 0], [long * 0.45, 1], [long, 0])), at, gain * 1.4);
  const random = rng(72);
  for (let i = 0; i < long * 30; i++) {
    const f = 400 + random() * 1800;
    m.add(env(osc(0.03 + random() * 0.05, path([0, f], [0.06, f * 1.8])), 0.004, 4), at + long * 0.3 + random() * long * 0.7, gain * 0.1 * random(), random() * 1.6 - 0.8);
  }
};

// ---- throats -------------------------------------------------------------------------------
export const speak = (m: Mix, at: number, long: number, pitch: Parameters<typeof voice>[1], vowels: readonly Vowel[], gain = 0.6, o: VoiceOptions = {}, pan = 0): void => {
  m.add(env(voice(long, pitch, vowels, o), 0.025, 2.2, long * 0.5), at, gain, pan);
};

/** One word of the Voice: several throats at once, a chest underneath and the air it pushes. */
export const shoutWord = (m: Mix, at: number, long: number, f: number, vowels: readonly Vowel[], gain: number, onset: number, seed = 1): void => {
  const contour = path([0, f * 0.92], [0.06, f * 1.06], [long, f * 0.86]);
  const layers: [number, number, number, number][] = [[1, 0.9, 0.82, 0], [1.006, 0.6, 0.8, -0.5], [0.994, 0.6, 0.84, 0.5], [0.5, 0.7, 0.72, 0], [1.5, 0.22, 0.9, 0.2]];
  layers.forEach(([ratio, level, tract, pan], i) => {
    const throat = voice(long, (t) => contour(t) * ratio, vowels, { tract, rough: 0.35, breath: 0.25, vibrato: 0.006, seed: seed + i });
    m.add(env(drive(throat, 1.8), 0.018, 2.4, long * 0.55), at, gain * level, pan);
  });
  // The consonant that starts it.
  m.add(env(filter(noise(0.09, 'white', seed + 20), 'band', onset, 1.4), 0.002, 4), Math.max(0, at - 0.02), gain * 0.9);
  boom(m, at, gain * 0.75, f * 0.5, long * 0.9);
  m.add(env(filter(noise(long, 'pink', seed + 30), 'band', path([0, 1500], [long, 500]), 0.8), 0.01, 3), at, gain * 0.8);
};

/** A great beast: a huge throat, shaking, with its breath. */
export const roar = (m: Mix, at: number, long = 1.6, f = 75, gain = 0.9, seed = 9): void => {
  const contour = path([0, f * 0.8], [long * 0.25, f * 1.45], [long * 0.6, f * 1.1], [long, f * 0.6]);
  const shape = path([0, 0], [0.12, 1], [long * 0.65, 0.85], [long, 0]);
  for (const [ratio, tract, pan] of [[1, 0.62, -0.25], [1.51, 0.75, 0.3], [0.5, 0.55, 0]] as const) {
    const throat = drive(voice(long, (t) => contour(t) * ratio, ['o', 'a', 'a', 'uh'], { tract, rough: 0.9, breath: 0.45, vibrato: 0.05, seed: seed + Math.round(ratio * 7) }), 3);
    m.add(gainCurve(throat, (t) => shape(t) * (0.72 + 0.28 * Math.sin(t * 190))), at, gain * 0.7, pan);
  }
  m.add(gainCurve(filter(noise(long, 'brown', seed), 'low', 650), shape), at, gain * 0.9);
  m.add(gainCurve(filter(noise(long, 'pink', seed + 1), 'band', 1500, 0.7), shape), at, gain * 0.5);
};
export const howl = (m: Mix, at: number, f = 330, long = 1.9, gain = 0.6, pan = 0): void => {
  const contour = path([0, f * 0.7], [long * 0.22, f * 1.5], [long * 0.6, f * 1.42], [long, f * 0.82]);
  speak(m, at, long, contour, ['u', 'o', 'u', 'u'], gain, { vibrato: 0.018, breath: 0.12, tract: 1.05, seed: Math.round(f) }, pan);
};
/** An eagle or hawk: thin, raw and falling. */
export const screech = (m: Mix, at: number, gain = 0.6, f = 2700): void => {
  for (const [delay, long, k] of [[0, 0.55, 1], [0.62, 0.3, 0.94], [0.95, 0.5, 0.9]] as const) {
    const fall = path([0, f * k], [0.06, f * 1.22 * k], [long, f * 0.62 * k]);
    const cry = sum([osc(long, (t) => fall(t) * (1 + 0.035 * Math.sin(t * 610)), 'saw'), 0.6], [filter(noise(long, 'white', 81), 'band', fall, 7), 2.4]);
    m.add(env(filter(cry, 'band', (t) => fall(t) * 1.15, 1.6), 0.02, 2, long * 0.45), at + delay, gain * 0.9);
  }
};

// ---- crowds --------------------------------------------------------------------------------
export const crowd = (m: Mix, at: number, long: number, gain: number, mood: 'cheer' | 'boo' | 'ooh' | 'murmur', seed = 1): void => {
  const random = rng(seed * 409 + 7);
  const shape = path([0, 0], [long * (mood === 'ooh' ? 0.2 : 0.16), 1], [long * 0.7, 0.8], [long, 0]);
  const vowels: Record<typeof mood, Vowel[]> = { cheer: ['e', 'a', 'a'], boo: ['u', 'u', 'u'], ooh: ['o', 'u', 'o'], murmur: ['uh', 'o', 'e'] };
  for (let i = 0; i < 18; i++) {
    const base = (mood === 'boo' ? 110 : mood === 'cheer' ? 230 : 160) * (0.75 + random() * 0.9);
    const bend = mood === 'cheer' ? 1.35 : mood === 'ooh' ? 0.72 : 0.92;
    const delay = random() * long * 0.12;
    const own = long - delay;
    const w = voice(own, path([0, base], [own * 0.35, base * (mood === 'murmur' ? 1 + random() * 0.4 : 1.15)], [own, base * bend]), vowels[mood], { breath: 0.35, rough: 0.25, vibrato: 0.02, tract: 0.9 + random() * 0.3, seed: seed * 40 + i });
    m.add(gainCurve(w, (t) => shape(t + delay)), at + delay, gain * 0.13, random() * 1.8 - 0.9);
  }
  const bed = mood === 'boo' ? 500 : 1300;
  for (const pan of [-0.7, 0.7]) m.add(gainCurve(filter(noise(long, 'pink', seed + (pan > 0 ? 5 : 6)), 'band', bed, 0.6), shape), at, gain * (mood === 'cheer' ? 0.85 : 0.4), pan);
  if (mood === 'cheer') {
    // Claps and whistles.
    for (let i = 0; i < long * 34; i++) m.add(env(filter(noise(0.018, 'white', i), 'band', 1100 + random() * 1800, 1.4), 0.001, 5), at + random() * long * 0.9, gain * 0.14 * random(), random() * 1.8 - 0.9);
    for (let i = 0; i < 2; i++) m.add(env(osc(0.5, path([0, 1700], [0.18, 2900], [0.5, 2400])), 0.05, 2), at + long * (0.2 + i * 0.3), gain * 0.05, i ? 0.7 : -0.7);
  }
};
export const clap = (m: Mix, at: number, gain = 0.6): void => {
  const random = rng(Math.round(at * 100) + 3);
  for (let i = 0; i < 9; i++) m.add(env(filter(noise(0.05, 'white', i + 3), 'band', 1000 + random() * 900, 1.2), 0.001, 6), at + random() * 0.022, gain * 0.55, random() * 1.6 - 0.8);
};

// ---- the gym -------------------------------------------------------------------------------
/** Leather on hardwood: the slap, the air inside ringing, the floor answering. */
export const bounce = (m: Mix, at: number, gain = 1, pitch = 1): void => {
  m.add(env(filter(noise(0.03, 'white', 91), 'band', 1500 * pitch, 0.9), 0.0004, 6), at, gain * 1.1);
  m.add(env(osc(0.2, path([0, 190 * pitch], [0.03, 105 * pitch], [0.2, 80 * pitch])), 0.001, 5), at, gain);
  m.add(modal([[238 * pitch, 0.6, 0.22], [613 * pitch, 0.18, 0.09]], 0), at, gain * 0.6);
  m.add(env(filter(noise(0.07, 'brown', 92), 'low', 500), 0.001, 6), at, gain * 0.8);
};
export const squeak = (m: Mix, at: number, gain = 0.5, f = 2100, long = 0.11): void => {
  // Rubber catching and letting go hundreds of times a second.
  const slip = path([0, f * 0.82], [long * 0.3, f * 1.18], [long, f * 1.02]);
  const tone = sum([osc(long, slip, 'square'), 0.35], [osc(long, (t) => slip(t) * 2.02, 'sine'), 0.3], [filter(noise(long, 'white', 95), 'band', slip, 12), 2]);
  m.add(env(gainCurve(tone, (t) => 0.6 + 0.4 * Math.sign(Math.sin(t * 2 * Math.PI * 190))), 0.008, 1.5, long * 0.5), at, gain * 0.6);
};
export const net = (m: Mix, at: number, gain = 0.9): void => {
  const shape = path([0, 0], [0.03, 1], [0.1, 0.35], [0.16, 0.8], [0.42, 0]);
  m.add(gainCurve(filter(noise(0.42, 'white', 101), 'band', path([0, 5200], [0.4, 1700]), 1.1), shape), at, gain * 1.5);
  m.add(gainCurve(filter(noise(0.42, 'pink', 102), 'band', 900, 1), shape), at, gain * 0.7);
  debris(m, at + 0.02, 0.25, 30, 2500, 8000, gain * 0.14, 103);
};
export const rim = (m: Mix, at: number, gain = 0.8): void => {
  m.add(modal([[412, 1, 0.9], [447, 0.7, 0.8], [1043, 0.55, 0.55], [1698, 0.35, 0.3], [2710, 0.2, 0.18]], 0.8), at, gain * 0.45);
  thud(m, at, gain * 0.5, 110);
  m.add(env(filter(noise(0.4, 'white', 105), 'band', 3200, 6), 0.002, 5), at, gain * 0.2);
};
export const backboard = (m: Mix, at: number, gain = 0.9): void => {
  wood(m, at, 190, gain);
  m.add(modal([[131, 1, 0.5], [296, 0.5, 0.35], [704, 0.25, 0.2]], 0.3), at, gain * 0.7);
};
export const buzzer = (m: Mix, at: number, long = 1.1, gain = 0.7, f = 233): void => {
  // Two electric horns not quite in tune, rattling the steel they hang from.
  const raw = sum(osc(long, f, 'square'), osc(long, f * 1.013, 'saw'), [osc(long, f * 2.01, 'square'), 0.45], [filter(noise(long, 'white', 111), 'band', 2400, 1), 0.5]);
  const horn = sum([filter(raw, 'band', 620, 1.4), 1.5], [filter(raw, 'band', 1900, 2), 0.8], [raw, 0.18]);
  m.add(gainCurve(drive(horn, 1.6), path([0, 0], [0.02, 1], [long - 0.05, 1], [long, 0])), at, gain * 0.55);
};
export const whistle = (m: Mix, at: number, long = 0.45, gain = 0.5): void => {
  // A pea in a chamber: two near pitches, chopped as the pea rolls.
  const roll = (t: number): number => 0.55 + 0.45 * Math.sin(t * 2 * Math.PI * 34);
  const tone = sum(osc(long, 2870), [osc(long, 2930), 0.8], [osc(long, 5800), 0.12], [filter(noise(long, 'white', 121), 'band', 2900, 6), 2.2]);
  m.add(gainCurve(gainCurve(tone, roll), path([0, 0], [0.015, 1], [long - 0.04, 0.9], [long, 0])), at, gain * 0.4);
};
export const hooves = (m: Mix, at: number, long: number, gain = 0.6, rate = 0.14): void => {
  for (let t = 0, i = 0; t < long; t += rate * (i % 3 === 2 ? 1.7 : 0.72), i++) wood(m, at + t, 150 + (i % 3) * 30, gain * (0.5 + 0.5 * Math.sin((t / long) * Math.PI)));
};
export const step = (m: Mix, at: number, gain = 0.6, pitch = 1): void => {
  thud(m, at, gain, 80 * pitch);
  m.add(env(filter(noise(0.1, 'white', 131), 'band', 2100 * pitch, 0.8), 0.004, 5), at + 0.012, gain * 0.45);
};

// ---- instruments ---------------------------------------------------------------------------
export const brass = (m: Mix, at: number, note: number, long: number, gain = 0.4, pan = 0): void => {
  const f = midi(note);
  const lips = (t: number): number => f * (1 - 0.03 * Math.exp(-t * 40)) * (1 + (t > 0.18 ? 0.006 * Math.sin(t * 34) : 0));
  const raw = sum(osc(long, lips, 'saw'), [osc(long, (t) => lips(t) * 1.004, 'saw', 0.3), 0.7], [filter(noise(long, 'pink', 141), 'band', f * 6, 1), 0.3]);
  // The bell opens as the note is blown harder.
  const toned = sum(filter(raw, 'low', path([0, f * 1.4], [0.07, f * 7], [long, f * 3.2]), 0.9), [filter(raw, 'band', 1250, 2.5), 0.4]);
  m.add(gainCurve(toned, path([0, 0], [0.035, 1], [0.12, 0.82], [Math.max(0.13, long - 0.07), 0.75], [long, 0])), at, gain * 0.55, pan);
};
export const strings = (m: Mix, at: number, note: number, long: number, gain = 0.3): void => {
  const f = midi(note);
  for (const [detune, pan] of [[0.995, -0.7], [1, 0], [1.006, 0.7]] as const) {
    const raw = osc(long, (t) => f * detune * (1 + 0.004 * Math.sin(t * 33 + pan * 9)), 'saw', pan);
    m.add(gainCurve(filter(raw, 'low', Math.min(6000, f * 6), 0.6), path([0, 0], [long * 0.25, 1], [long * 0.75, 0.9], [long, 0])), at, gain * 0.4, pan);
  }
};
export const choir = (m: Mix, at: number, note: number, long: number, gain = 0.4, vowel: Vowel = 'a'): void => {
  for (const [detune, pan, i] of [[0.996, -0.8, 0], [1.003, 0.8, 1], [1, -0.2, 2], [1.008, 0.3, 3]] as const) {
    const f = midi(note) * detune;
    const w = voice(long, f, [vowel, vowel], { breath: 0.14, vibrato: 0.012 + i * 0.002, seed: note + i });
    m.add(gainCurve(w, path([0, 0], [long * 0.3, 1], [long * 0.75, 0.85], [long, 0])), at, gain * 0.45, pan);
  }
};
/** Drawbar organ with the wobble of a spinning speaker. */
export const organ = (m: Mix, at: number, note: number, long: number, gain = 0.3): void => {
  const f = midi(note);
  const spin = (t: number): number => 1 + 0.006 * Math.sin(t * 40);
  const tone = sum(...([[0.5, 0.7], [1, 1], [1.5, 0.5], [2, 0.7], [3, 0.4], [4, 0.45], [6, 0.2], [8, 0.18]] as const).map(([h, a]): [Wave, number] => [osc(long, (t) => f * h * spin(t)), a]));
  const shaped = gainCurve(drive(tone.map((x) => x * 0.3) as Wave, 1.4), path([0, 0], [0.008, 1], [Math.max(0.01, long - 0.03), 1], [long, 0]));
  m.add(gainCurve(shaped, (t) => 0.85 + 0.15 * Math.sin(t * 40)), at, gain * 0.7, -0.3);
  m.add(gainCurve(shaped.slice() as Wave, (t) => 0.85 - 0.15 * Math.sin(t * 40)), at + 0.004, gain * 0.5, 0.4);
};
export const lute = (m: Mix, at: number, note: number, long = 1.1, gain = 0.6, pan = 0): void => {
  const string = pluck(midi(note), long, 0.45, note);
  m.add(sum(string, [filter(string, 'band', 210, 3), 1.4], [filter(string, 'band', 450, 4), 0.8]), at, gain * 0.55, pan);
};
export const banjo = (m: Mix, at: number, note: number, gain = 0.5, pan = 0): void => {
  const string = pluck(midi(note), 0.55, 0.9, note);
  m.add(sum(filter(string, 'high', 300), [filter(string, 'band', 1500, 3), 1.2]), at, gain * 0.5, pan);
};
export const piano = (m: Mix, at: number, note: number, long = 0.9, gain = 0.45): void => {
  const f = midi(note);
  // A saloon upright: each key has strings that disagree a little.
  for (const d of [1, 1.0065]) {
    m.add(modal([[f * d, 1, long], [f * d * 2.002, 0.5, long * 0.6], [f * d * 3.01, 0.3, long * 0.4], [f * d * 4.03, 0.18, long * 0.25], [f * d * 5.06, 0.1, long * 0.18]], 0.25), at, gain * 0.28, d > 1 ? 0.25 : -0.25);
  }
};
export const flute = (m: Mix, at: number, note: number, long: number, gain = 0.4): void => {
  const f = midi(note);
  const breathy = (t: number): number => f * (1 + (t > 0.1 ? 0.008 * Math.sin(t * 31) : 0));
  const tone = sum(osc(long, breathy), [osc(long, (t) => breathy(t) * 2), 0.18], [osc(long, (t) => breathy(t) * 3), 0.07], [filter(noise(long, 'white', 151), 'band', f * 2, 8), 0.9]);
  m.add(gainCurve(tone, path([0, 0], [0.06, 1], [Math.max(0.07, long - 0.08), 0.85], [long, 0])), at, gain * 0.5);
};
export const chime = (m: Mix, at: number, note: number, gain = 0.3, ring = 1.6, pan = 0): void => {
  const f = midi(note);
  m.add(modal([[f, 1, ring], [f * 2.76, 0.45, ring * 0.45], [f * 5.4, 0.2, ring * 0.2], [f * 1.003, 0.5, ring * 0.8]], 0.12), at, gain * 0.45, pan);
};
export const taiko = (m: Mix, at: number, gain = 1, f = 70): void => {
  m.add(env(osc(0.7, path([0, f * 2], [0.035, f], [0.7, f * 0.86])), 0.002, 5), at, gain);
  m.add(modal([[f * 1.59, 0.35, 0.3], [f * 2.3, 0.2, 0.2]], 0.5), at, gain * 0.6);
  m.add(env(filter(noise(0.12, 'pink', 161), 'low', 1100), 0.001, 6), at, gain * 0.8);
};
export const snare = (m: Mix, at: number, gain = 0.6, seed = 1): void => {
  m.add(env(filter(noise(0.16, 'white', seed), 'high', 1400), 0.001, 6), at, gain);
  m.add(modal([[188, 1, 0.09], [331, 0.6, 0.07]], 0.2), at, gain * 0.7);
};
export const cymbal = (m: Mix, at: number, gain = 0.5, long = 1.4): void => {
  m.add(env(filter(noise(long, 'white', 171), 'high', 5200), 0.002, 4), at, gain * 0.8);
  m.add(modal([[3140, 0.5, long], [4270, 0.4, long * 0.8], [5630, 0.4, long * 0.7], [7440, 0.3, long * 0.5]], 0.4), at, gain * 0.2);
};
/** A run of notes on one instrument: [midi note, start, length]. */
export const play = (m: Mix, instrument: (m: Mix, at: number, note: number, long: number, gain?: number) => void, notes: readonly (readonly [number, number, number])[], gain: number, at = 0, shift = 0): void => {
  for (const [note, start, long] of notes) instrument(m, at + start, note + shift, long, gain);
};
