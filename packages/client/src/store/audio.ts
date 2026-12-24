// Plays a store sound or an emote's voice, at the volume the player set for card sounds.
import { gainFor } from '../audio/volumes.js';
import { SOUNDS } from './content/sounds.js';
import { Mix, RATE } from './sound/dsp.js';
import { RECIPES, VOICE_RECIPES } from './sound/recipes.js';

let context: AudioContext | null = null;
/** The last few takes, so a sound spammed in a match is only computed once. */
const takes = new Map<string, [Float32Array, Float32Array]>();
const KEEP = 24;

export function take(id: string): [Float32Array, Float32Array] | null {
  const known = takes.get(id);
  if (known) return known;
  const name = SOUNDS.find((s) => s.id === id)?.name;
  const cue = name ? RECIPES[name] : VOICE_RECIPES[id];
  if (!cue) return null;
  const mix = new Mix();
  cue(mix);
  const made = mix.render();
  takes.set(id, made);
  if (takes.size > KEEP) takes.delete(takes.keys().next().value!);
  return made;
}

export function playSound(id: string): void {
  if (typeof AudioContext === 'undefined') return;
  const volume = gainFor('cards');
  if (volume <= 0) return;
  const made = take(id);
  if (!made) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  const buffer = context.createBuffer(2, made[0].length, RATE);
  buffer.getChannelData(0).set(made[0]);
  buffer.getChannelData(1).set(made[1]);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const master = context.createGain();
  master.gain.value = volume * 0.7;
  source.connect(master).connect(context.destination);
  source.start();
}
