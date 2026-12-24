// The few sounds the effects ask for, made in the browser so there are no files to ship.

export type FxSound = 'clank' | 'ping' | 'anvil' | 'snap' | 'zap';

/** [start frequency, end frequency, seconds, wave] for each partial. */
const VOICES: Record<FxSound, [number, number, number, OscillatorType][]> = {
  clank: [[320, 180, 0.18, 'square'], [870, 600, 0.12, 'triangle']],
  ping: [[1400, 2600, 0.22, 'sine']],
  anvil: [[1050, 1040, 0.5, 'triangle'], [2630, 2600, 0.35, 'sine']],
  snap: [[900, 90, 0.12, 'sawtooth']],
  zap: [[2200, 200, 0.16, 'sawtooth']],
};

let context: AudioContext | null = null;

export function fxSound(sound: FxSound, volume: number): void {
  if (volume <= 0 || typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  // Before the first click a browser keeps the context asleep: stay silent instead of queueing.
  if (context.state !== 'running') return void context.resume().catch(() => undefined);
  const t = context.currentTime;
  for (const [from, to, seconds, wave] of VOICES[sound]) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0.18 * Math.min(1, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(context.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }
}
