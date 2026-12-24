// The soundboard. Every sound is synthesised when played: no files, nothing borrowed.
import { retier } from '../../cosmetics/rarity.js';
import type { Rarity } from '../types.js';
import { PACK_SOUNDS } from './soundPack.js';

export interface Sound {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  icon: string;
  play(kit: Synth): void;
}

export interface Synth {
  /** A note from `from` to `to` hertz. `at` and `long` are seconds. */
  tone(from: number, to: number, at: number, long: number, shape?: OscillatorType, gain?: number): void;
  /** Filtered noise. */
  noise(at: number, long: number, from: number, to: number, gain?: number, type?: BiquadFilterType): void;
}

const run = (s: Synth, notes: readonly number[], step: number, long: number, shape: OscillatorType = 'square', gain = 0.25): void =>
  notes.forEach((n, i) => n && s.tone(n, n, i * step, long, shape, gain));

function sound(id: string, name: string, icon: string, rarity: Rarity, blurb: string, play: (s: Synth) => void): Sound {
  return { id: `sound-${id}`, name, icon, rarity, blurb, play };
}

const BASE: readonly Sound[] = [
  sound('airhorn', 'Air Horn', '📢', 'epic', 'BWA BWA BWAAA.', (s) => [[0, 0.16], [0.2, 0.16], [0.4, 0.7]].forEach(([at, long]) => [440, 554, 660].forEach((f) => s.tone(f, f * 0.97, at!, long!, 'sawtooth', 0.14)))),
  sound('buzzer', 'Shot Clock', '🚨', 'common', 'Violation.', (s) => { s.tone(150, 150, 0, 0.9, 'square', 0.3); s.tone(157, 157, 0, 0.9, 'sawtooth', 0.3); }),
  sound('swish', 'Swish', '🏀', 'common', 'Nothing but net.', (s) => s.noise(0, 0.35, 7000, 1800, 0.5, 'bandpass')),
  sound('brick', 'Brick', '🧱', 'common', 'Clank off the iron.', (s) => { s.tone(520, 480, 0, 0.4, 'triangle', 0.4); s.tone(1340, 1290, 0, 0.25, 'square', 0.12); s.noise(0, 0.08, 3000, 500, 0.5); }),
  sound('dribble', 'Dribble', '⛹️', 'common', 'Bounce, bounce, bounce.', (s) => [0, 0.22, 0.44, 0.6].forEach((at) => { s.tone(130, 55, at, 0.14, 'sine', 0.7); s.noise(at, 0.04, 900, 200, 0.3); })),
  sound('whistle', 'Ref Whistle', '😗', 'common', 'Foul!', (s) => [0, 0.045, 0.09, 0.135, 0.18, 0.225, 0.27].forEach((at, i) => s.tone(i % 2 ? 2650 : 2900, i % 2 ? 2650 : 2900, at, 0.05, 'sine', 0.25))),
  sound('cheer', 'Home Crowd', '🙌', 'rare', 'The building goes off.', (s) => { s.noise(0, 1.8, 700, 1500, 0.35, 'bandpass'); [620, 740, 880].forEach((f, i) => s.tone(f, f * 1.25, 0.1 + i * 0.15, 0.7, 'sawtooth', 0.04)); }),
  sound('boo', 'Boo Birds', '👎', 'common', 'They did not like that.', (s) => [150, 176, 208].forEach((f) => s.tone(f, f * 0.82, 0, 1.4, 'sawtooth', 0.12))),
  sound('organ', 'Arena Organ', '🎹', 'rare', 'Da-da-da-DA-da-DA!', (s) => run(s, [392, 523, 659, 784, 0, 659, 784], 0.13, 0.22, 'square', 0.18)),
  sound('charge', 'Charge!', '🎺', 'rare', 'Everybody now.', (s) => run(s, [523, 659, 784, 1047, 0, 784, 1047], 0.11, 0.2, 'sawtooth', 0.18)),
  sound('trombone', 'Sad Trombone', '😞', 'epic', 'Wah wah wah waaah.', (s) => [[311, 0], [294, 0.35], [277, 0.7], [262, 1.05]].forEach(([f, at], i) => s.tone(f!, f! * (i === 3 ? 0.85 : 0.98), at!, i === 3 ? 0.9 : 0.32, 'sawtooth', 0.22))),
  sound('drumroll', 'Drum Roll', '🥁', 'common', 'Wait for it...', (s) => { for (let i = 0; i < 26; i++) s.noise(i * 0.045, 0.05, 900, 400, 0.15 + i * 0.012); s.noise(1.2, 0.5, 9000, 2000, 0.5, 'highpass'); }),
  sound('rimshot', 'Ba Dum Tss', '😏', 'rare', 'For your best material.', (s) => { s.tone(200, 90, 0, 0.12, 'sine', 0.7); s.tone(150, 70, 0.17, 0.14, 'sine', 0.7); s.noise(0.36, 0.55, 9000, 5000, 0.4, 'highpass'); }),
  sound('cricket', 'Crickets', '🦗', 'rare', 'Tough crowd.', (s) => [0, 0.45, 0.9].forEach((at) => [0, 0.05, 0.1].forEach((d) => s.tone(4300, 4300, at + d, 0.03, 'sine', 0.2)))),
  sound('boing', 'Boing', '🤸', 'common', 'Spring loaded.', (s) => { s.tone(140, 520, 0, 0.18, 'sine', 0.5); s.tone(520, 240, 0.18, 0.3, 'sine', 0.4); }),
  sound('slide-up', 'Slide Whistle', '⤴️', 'common', 'Going up.', (s) => s.tone(400, 1600, 0, 0.6, 'sine', 0.35)),
  sound('slide-down', 'Deflate', '⤵️', 'common', 'Going down.', (s) => s.tone(1400, 200, 0, 0.8, 'sine', 0.35)),
  sound('coin', 'Cha-Ching', '🪙', 'rare', 'Secure the bag.', (s) => { s.tone(988, 988, 0, 0.08, 'square', 0.2); s.tone(1319, 1319, 0.08, 0.4, 'square', 0.2); }),
  sound('level-up', 'Level Up', '🆙', 'rare', 'You have grown.', (s) => run(s, [523, 659, 784, 1047, 1319, 1568], 0.07, 0.14, 'square', 0.18)),
  sound('game-over', 'Game Over', '💀', 'rare', 'Insert coin.', (s) => run(s, [494, 466, 440, 0, 330, 262, 196], 0.16, 0.24, 'square', 0.2)),
  sound('victory', 'Victory Fanfare', '🏆', 'legendary', 'The full parade.', (s) => { run(s, [523, 523, 523, 698, 0, 659, 698, 0, 880], 0.14, 0.24, 'sawtooth', 0.16); run(s, [262, 0, 0, 349, 0, 0, 0, 0, 440], 0.14, 0.6, 'triangle', 0.3); }),
  sound('explosion', 'Kaboom', '💥', 'epic', 'Big one.', (s) => { s.noise(0, 1.3, 2400, 60, 0.8, 'lowpass'); s.tone(90, 30, 0, 0.9, 'sine', 0.7); }),
  sound('laser', 'Pew Pew', '🔫', 'common', 'Space rules apply.', (s) => [0, 0.18, 0.36].forEach((at) => s.tone(1700, 220, at, 0.15, 'square', 0.2))),
  sound('bruh', 'Bruh', '😐', 'epic', 'Deeply unimpressed.', (s) => { s.tone(150, 92, 0, 0.5, 'sawtooth', 0.35); s.tone(302, 186, 0, 0.5, 'triangle', 0.15); }),
  sound('oh-yeah', 'Power Chord', '🎸', 'epic', 'Turn it up.', (s) => [82, 123, 164, 247, 330].forEach((f) => s.tone(f, f, 0, 1.4, 'sawtooth', 0.13))),
  sound('bell', 'Fight Bell', '🔔', 'common', 'Round one.', (s) => [0, 0.3].forEach((at) => [880, 2210, 3300].forEach((f, i) => s.tone(f, f, at, 0.7 - i * 0.18, 'sine', 0.25 - i * 0.06)))),
  sound('heartbeat', 'Heartbeat', '💓', 'rare', 'Clutch time.', (s) => [0, 0.22, 0.9, 1.12].forEach((at) => s.tone(75, 40, at, 0.18, 'sine', 0.8))),
  sound('suspense', 'Dun Dun DUNNN', '😨', 'legendary', 'The plot thickens.', (s) => [[196, 0, 0.18], [196, 0.3, 0.18], [155, 0.65, 1.2]].forEach(([f, at, long]) => { s.tone(f!, f!, at!, long!, 'sawtooth', 0.3); s.tone(f! / 2, f! / 2, at!, long!, 'square', 0.15); })),
  sound('squeak', 'Sneaker Squeak', '👟', 'common', 'Hard cut.', (s) => [0, 0.17].forEach((at) => s.tone(2100, 3200, at, 0.09, 'sawtooth', 0.14))),
  sound('mic-drop', 'Mic Drop', '🎤', 'legendary', 'Nothing left to say.', (s) => { s.tone(2400, 2400, 0, 0.25, 'sine', 0.12); s.tone(110, 40, 0.3, 0.3, 'sine', 0.8); s.noise(0.3, 0.15, 1200, 100, 0.6); s.tone(100, 45, 0.62, 0.2, 'sine', 0.35); }),
];

export const SOUNDS: readonly Sound[] = [...retier(BASE), ...PACK_SOUNDS];

/** The voices the emotes make; not sold on their own. */
export const VOICES: Record<string, (s: Synth) => void> = {
  'voice-laugh': (s) => [0, 0.13, 0.26, 0.39, 0.52].forEach((at, i) => s.tone(520 - i * 30, 420 - i * 30, at, 0.09, 'square', 0.18)),
  'voice-cry': (s) => [0, 0.4].forEach((at) => s.tone(700, 420, at, 0.35, 'triangle', 0.3)),
  'voice-rage': (s) => { s.tone(120, 90, 0, 0.6, 'sawtooth', 0.3); s.noise(0, 0.6, 500, 200, 0.3); },
  'voice-smug': (s) => { s.tone(330, 330, 0, 0.14, 'triangle', 0.35); s.tone(247, 262, 0.18, 0.4, 'triangle', 0.35); },
  'voice-shock': (s) => s.tone(300, 1100, 0, 0.25, 'square', 0.22),
};
