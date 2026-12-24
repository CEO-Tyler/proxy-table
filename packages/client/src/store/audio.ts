// Plays a store sound or an emote's voice, at the volume the player set for card sounds.
import { gainFor } from '../audio/volumes.js';
import { SOUNDS, VOICES, type Synth } from './content/sounds.js';

let context: AudioContext | null = null;

export function synth(ctx: BaseAudioContext, out: AudioNode): Synth {
  const start = ctx.currentTime + 0.01;
  const envelope = (at: number, long: number, gain: number): GainNode => {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0.0001, start + at);
    node.gain.linearRampToValueAtTime(gain, start + at + 0.008);
    node.gain.exponentialRampToValueAtTime(0.0001, start + at + long);
    node.connect(out);
    return node;
  };
  return {
    tone(from, to, at, long, shape = 'sine', gain = 0.3) {
      const osc = ctx.createOscillator();
      osc.type = shape;
      osc.frequency.setValueAtTime(from, start + at);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + at + long);
      osc.connect(envelope(at, long, gain));
      osc.start(start + at);
      osc.stop(start + at + long + 0.02);
    },
    noise(at, long, from, to, gain = 0.3, type = 'lowpass') {
      const frames = Math.max(1, Math.ceil(ctx.sampleRate * long));
      const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from, start + at);
      filter.frequency.exponentialRampToValueAtTime(Math.max(10, to), start + at + long);
      source.connect(filter);
      filter.connect(envelope(at, long, gain));
      source.start(start + at);
    },
  };
}

export function playSound(id: string): void {
  const make = SOUNDS.find((s) => s.id === id)?.play ?? VOICES[id];
  if (!make || typeof AudioContext === 'undefined') return;
  const volume = gainFor('cards');
  if (volume <= 0) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  const master = context.createGain();
  master.gain.value = volume * 0.7;
  master.connect(context.destination);
  make(synth(context, master));
}
