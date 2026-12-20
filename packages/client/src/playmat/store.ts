// The player's own mat and how they like to see mats. The choice is small and lives in prefs; an
// uploaded picture is large and lives in the key-value store. Read once, then held in memory.
import { parsePlaymat, type Playmat, type PlaymatFit } from '@proxytable/shared';
import type { KeyValueStore } from '../data/kvStore.js';
import { getPref, setPref } from '../prefs.js';

const CHOICE = 'playmat';
const DIM = 'playmat:dim';
const HIDE = 'playmat:hide';
const IMAGE_KEY = 'playmat:image';
export const DEFAULT_DIM = 0.35;
export const MAX_DIM = 0.85;

export interface PlaymatStore {
  /** Settles once the saved mat has been read. */
  readonly ready: Promise<void>;
  /** The same object until the choice changes. */
  readonly mat: Playmat | null;
  readonly fit: PlaymatFit;
  readonly dim: number;
  readonly hideOthers: boolean;
  /** Null removes the mat (and the saved picture). Throws when the value is not an acceptable mat. */
  choose(mat: Playmat | null): void;
  setFit(fit: PlaymatFit): void;
  setDim(dim: number): void;
  setHideOthers(hide: boolean): void;
  onChange(fn: () => void): () => void;
}

export function createPlaymatStore(kv: KeyValueStore): PlaymatStore {
  const listeners = new Set<() => void>();
  const saved = getPref<{ kind?: unknown; id?: unknown; fit?: unknown }>(CHOICE, {});
  let fit: PlaymatFit = saved.fit === 'contain' ? 'contain' : 'cover';
  let mat: Playmat | null = saved.kind === 'preset' ? parsePlaymat(saved) : null;
  let dim = Math.min(MAX_DIM, Math.max(0, getPref(DIM, DEFAULT_DIM)));
  let hide = getPref(HIDE, false);
  /** A choice made while the picture was still being read wins over it. */
  let chosen = false;
  /** True while the saved picture is still on its way out of storage. */
  let loading = saved.kind === 'image';

  const changed = (): void => {
    for (const fn of [...listeners]) fn();
  };
  const persist = (): void =>
    setPref(CHOICE, mat?.kind === 'preset' ? mat : { kind: mat || (loading && !chosen) ? 'image' : 'none', fit });

  const ready =
    saved.kind === 'image'
      ? kv
          .get<unknown>(IMAGE_KEY)
          .then((data) => {
            loading = false;
            if (chosen) return;
            mat = parsePlaymat({ kind: 'image', data, fit });
            changed();
          })
          .catch(() => {
            loading = false; // storage unavailable: no mat
          })
      : Promise.resolve();

  return {
    ready,
    get mat() {
      return mat;
    },
    get fit() {
      return fit;
    },
    get dim() {
      return dim;
    },
    get hideOthers() {
      return hide;
    },
    choose(next) {
      const checked = next === null ? null : parsePlaymat(next);
      if (next !== null && !checked) throw new Error('Not an acceptable playmat.');
      chosen = true;
      mat = checked;
      if (checked) fit = checked.fit;
      persist();
      // Kept only while in use; a failed write means the picture lasts as long as the page.
      void (checked?.kind === 'image' ? kv.set(IMAGE_KEY, checked.data) : kv.del(IMAGE_KEY)).catch(() => {});
      changed();
    },
    setFit(next) {
      fit = next;
      if (mat) mat = { ...mat, fit };
      persist();
      changed();
    },
    setDim(next) {
      dim = Math.min(MAX_DIM, Math.max(0, next));
      setPref(DIM, dim);
      changed();
    },
    setHideOthers(next) {
      hide = next;
      setPref(HIDE, hide);
      changed();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}
