// The built-in sounds, synthesized with Web Audio so nothing needs to be downloaded or chosen.
import type { SlotId } from './slots.js';

/** One tone or noise burst: [wave, start s, length s, frequency Hz, end frequency Hz, level]. */
export type Note = readonly [OscillatorType | 'noise', number, number, number, number, number];

export const RECIPES: Readonly<Record<SlotId, readonly Note[]>> = {
  yourTurn: [['sine', 0, 0.18, 523, 523, 0.5], ['sine', 0.11, 0.18, 659, 659, 0.5], ['sine', 0.22, 0.35, 784, 784, 0.5]],
  turnEnd: [['sine', 0, 0.14, 440, 440, 0.25], ['sine', 0.12, 0.22, 330, 330, 0.25]],
  // Softer than "your turn": two bell-like notes, quiet, with a faint octave above each.
  needsYou: [['sine', 0, 0.42, 880, 880, 0.22], ['sine', 0, 0.3, 1760, 1760, 0.05], ['sine', 0.16, 0.5, 1175, 1175, 0.18], ['sine', 0.16, 0.34, 2350, 2350, 0.04]],
  // A struck bell: two bright partials that ring on.
  ding: [['sine', 0, 0.9, 1568, 1568, 0.4], ['sine', 0, 0.6, 3136, 3136, 0.12], ['sine', 0.18, 0.9, 2093, 2093, 0.3]],
  attacked: [['square', 0, 0.14, 392, 392, 0.3], ['square', 0.17, 0.14, 392, 392, 0.3], ['square', 0.34, 0.25, 311, 311, 0.3]],
  damage: [['sawtooth', 0, 0.28, 220, 70, 0.45], ['noise', 0, 0.12, 600, 200, 0.35]],
  lifeGain: [['sine', 0, 0.16, 587, 880, 0.35], ['sine', 0.12, 0.3, 880, 1175, 0.3]],
  creature: [['triangle', 0, 0.2, 165, 110, 0.6], ['triangle', 0.09, 0.2, 247, 220, 0.4]],
  instant: [['sine', 0, 0.16, 700, 1800, 0.35]],
  sorcery: [['triangle', 0, 0.22, 300, 600, 0.4], ['triangle', 0.18, 0.28, 450, 900, 0.3]],
  artifact: [['square', 0, 0.09, 1250, 1250, 0.18], ['sine', 0, 0.3, 1870, 1870, 0.2]],
  enchantment: [['sine', 0, 0.45, 740, 747, 0.25], ['sine', 0.06, 0.45, 932, 940, 0.2], ['sine', 0.12, 0.45, 1109, 1118, 0.18]],
  planeswalker: [['sawtooth', 0, 0.45, 196, 196, 0.18], ['sine', 0, 0.45, 294, 294, 0.3], ['sine', 0.15, 0.4, 392, 392, 0.3]],
  land: [['sine', 0, 0.16, 120, 70, 0.7], ['noise', 0, 0.06, 300, 150, 0.2]],
  battle: [['noise', 0, 0.1, 900, 500, 0.4], ['square', 0.05, 0.2, 147, 147, 0.25]],
  card: [['noise', 0, 0.08, 1800, 900, 0.35], ['sine', 0.03, 0.1, 330, 300, 0.25]],
  draw: [['noise', 0, 0.12, 1500, 4000, 0.35]],
  shuffle: [['noise', 0, 0.07, 2500, 1500, 0.35], ['noise', 0.09, 0.07, 3000, 1800, 0.35], ['noise', 0.18, 0.07, 2200, 1300, 0.35], ['noise', 0.27, 0.1, 2800, 1600, 0.35]],
  counter: [['triangle', 0, 0.07, 988, 988, 0.35], ['triangle', 0.06, 0.1, 1319, 1319, 0.3]],
  destroyed: [['noise', 0, 0.3, 1000, 120, 0.6], ['sawtooth', 0, 0.25, 130, 50, 0.3]],
  exiled: [['sine', 0, 0.4, 1200, 200, 0.3], ['noise', 0.05, 0.3, 500, 5000, 0.15]],
  tapW: [['sine', 0, 0.22, 1319, 1319, 0.3], ['sine', 0, 0.22, 1976, 1976, 0.12]],
  tapU: [['sine', 0, 0.2, 600, 1050, 0.35]],
  tapB: [['triangle', 0, 0.25, 196, 156, 0.55]],
  tapR: [['sawtooth', 0, 0.16, 370, 554, 0.22], ['noise', 0, 0.08, 2000, 3500, 0.15]],
  tapG: [['square', 0, 0.18, 262, 262, 0.14], ['sine', 0.04, 0.2, 392, 392, 0.3]],
  tapC: [['triangle', 0, 0.12, 660, 660, 0.3]],
};

/** Seconds the recipe lasts. */
export const recipeLength = (id: SlotId): number => Math.max(...RECIPES[id].map(([, start, length]) => start + length));

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function playRecipe(ctx: BaseAudioContext, out: AudioNode, id: SlotId, at: number): void {
  for (const [wave, start, length, from, to, level] of RECIPES[id]) {
    const t = at + start;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(level, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    env.connect(out);
    let source: AudioScheduledSourceNode;
    if (wave === 'noise') {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer(ctx, length);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + length);
      noise.connect(filter);
      filter.connect(env);
      source = noise;
    } else {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      osc.connect(env);
      source = osc;
    }
    source.start(t);
    source.stop(t + length);
  }
}
