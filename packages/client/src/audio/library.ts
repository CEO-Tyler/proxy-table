// The player's own sound files, kept in IndexedDB, one entry per slot.
import { defaultStore, type KeyValueStore } from '../data/kvStore.js';
import type { SlotId } from './slots.js';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_FILES_PER_SLOT = 8;

export interface SoundFile {
  name: string;
  data: ArrayBuffer;
}

/** The parts of a browser File that are needed. */
export interface Upload {
  name: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Why a file cannot be used, or null. */
export function fileProblem(file: Pick<Upload, 'name' | 'size'>): string | null {
  if (!/\.(mp3|wav|ogg)$/i.test(file.name)) return `${file.name}: only mp3, wav and ogg files.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name}: larger than 2 MB.`;
  return null;
}

export class SoundLibrary {
  private readonly cache = new Map<SlotId, Promise<SoundFile[]>>();
  private readonly listeners = new Set<(slot: SlotId) => void>();

  constructor(private readonly store: () => KeyValueStore = defaultStore) {}

  files(slot: SlotId): Promise<SoundFile[]> {
    let found = this.cache.get(slot);
    if (!found) {
      found = this.store()
        .get<SoundFile[]>(`audio:slot:${slot}`)
        .then((files) => (Array.isArray(files) ? files : []))
        .catch(() => []);
      this.cache.set(slot, found);
    }
    return found;
  }

  /** Adds what can be used and says why the rest was not. */
  async add(slot: SlotId, uploads: readonly Upload[]): Promise<string[]> {
    const problems: string[] = [];
    const files = [...(await this.files(slot))];
    try {
      for (const upload of uploads) {
        const full = files.length >= MAX_FILES_PER_SLOT;
        const problem = full ? `${upload.name}: at most ${MAX_FILES_PER_SLOT} files per sound.` : fileProblem(upload);
        if (problem) problems.push(problem);
        else files.push({ name: upload.name, data: await upload.arrayBuffer() });
      }
      await this.store().set(`audio:slot:${slot}`, files);
    } catch {
      return [...problems, 'The files could not be saved.'];
    }
    this.changed(slot, files);
    return problems;
  }

  /** Back to the built-in sound. */
  async reset(slot: SlotId): Promise<void> {
    await this.store()
      .del(`audio:slot:${slot}`)
      .catch(() => {});
    this.changed(slot, []);
  }

  onChange(fn: (slot: SlotId) => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  private changed(slot: SlotId, files: SoundFile[]): void {
    this.cache.set(slot, Promise.resolve(files));
    for (const fn of [...this.listeners]) fn(slot);
  }
}
