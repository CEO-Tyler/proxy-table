// Plays sound slots: the player's files when there are any, the built-in cue otherwise. Without
// Web Audio (tests, old browsers) every call does nothing.
import { playRecipe, recipeLength } from './defaults.js';
import { SoundLibrary } from './library.js';
import { pickIndex, Throttle } from './policy.js';
import { slotInfo, type SlotId } from './slots.js';
import { gainFor } from './volumes.js';

/** Sounds of one change start this far apart, so each can be heard. */
const STAGGER_S = 0.13;
/** A file longer than this is cut off. */
const MAX_PLAY_S = 6;

export class AudioManager {
  private context: AudioContext | null = null;
  private readonly throttle = new Throttle();
  private readonly lastPick = new Map<SlotId, number>();
  private readonly decoded = new Map<SlotId, Promise<AudioBuffer[]>>();

  constructor(
    readonly library: SoundLibrary = new SoundLibrary(),
    private readonly create: () => AudioContext | null = () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
  ) {
    library.onChange((slot) => {
      this.decoded.delete(slot);
      this.lastPick.delete(slot);
    });
  }

  /** Call from a user gesture: browsers keep audio off until then. True once it is running. */
  unlock(): boolean {
    const ctx = this.ensure();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
    return ctx?.state === 'running';
  }

  play(slots: readonly SlotId[]): void {
    slots.forEach((slot, i) => void this.start(slot, i * STAGGER_S, false));
  }

  /** The settings button: no cooldown, and the click itself unlocks audio. */
  test(slot: SlotId): void {
    this.unlock();
    void this.start(slot, 0, true);
  }

  private ensure(): AudioContext | null {
    try {
      return (this.context ??= this.create());
    } catch {
      return null;
    }
  }

  private async start(slot: SlotId, delay: number, forced: boolean): Promise<void> {
    try {
      const gain = gainFor(slotInfo(slot).group);
      const ctx = this.ensure();
      if (!ctx || gain <= 0) return;
      // Nothing is queued while audio is locked: it would all sound at once on the first click.
      if (!forced && ctx.state !== 'running') return;
      const buffers = await this.buffers(ctx, slot);
      const index = pickIndex(buffers.length, this.lastPick.get(slot));
      const buffer = buffers[index];
      const seconds = buffer ? Math.min(MAX_PLAY_S, buffer.duration) : recipeLength(slot);
      if (!forced && !this.throttle.take(slot, Date.now() + delay * 1000, seconds * 1000)) return;

      const out = ctx.createGain();
      // Squared, so the slider sounds even across its range.
      out.gain.value = gain * gain;
      out.connect(ctx.destination);
      const at = ctx.currentTime + delay;
      if (!buffer) return playRecipe(ctx, out, slot, at);
      this.lastPick.set(slot, index);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(out);
      source.start(at);
      source.stop(at + seconds);
    } catch {
      // Sound is a nicety: never let it disturb the game.
    }
  }

  private buffers(ctx: AudioContext, slot: SlotId): Promise<AudioBuffer[]> {
    let found = this.decoded.get(slot);
    if (!found) {
      found = this.library.files(slot).then(async (files) => {
        // decodeAudioData empties the buffer it is given, hence the copy. A bad file is skipped.
        const all = await Promise.all(files.map((f) => ctx.decodeAudioData(f.data.slice(0)).catch(() => null)));
        return all.filter((b): b is AudioBuffer => b !== null);
      });
      this.decoded.set(slot, found);
    }
    return found;
  }
}

let shared: AudioManager | undefined;

export function audio(): AudioManager {
  return (shared ??= new AudioManager());
}
