// Small per-browser preferences (layout sizes, volumes, toggles) in localStorage. Large data such as
// audio files and images belongs in the IndexedDB store (data/kvStore.ts).
const PREFIX = 'proxytable:pref:';
const listeners = new Map<string, Set<() => void>>();
/** Used when localStorage is blocked: preferences then last as long as the page. */
const fallbackValues = new Map<string, string>();

/** The stored value merged over nothing: callers validate fields they care about. */
export function getPref<T>(key: string, fallback: T): T {
  let raw: string | null | undefined;
  try {
    raw = localStorage.getItem(PREFIX + key);
  } catch {
    raw = fallbackValues.get(key);
  }
  if (raw === null || raw === undefined) return fallback;
  try {
    const value = JSON.parse(raw) as unknown;
    return value === null || typeof value !== typeof fallback ? fallback : (value as T);
  } catch {
    return fallback;
  }
}

/** Stores the value (undefined removes it) and tells the listeners of this key. */
export function setPref(key: string, value: unknown): void {
  const raw = value === undefined ? undefined : JSON.stringify(value);
  try {
    if (raw === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, raw);
  } catch {
    if (raw === undefined) fallbackValues.delete(key);
    else fallbackValues.set(key, raw);
  }
  for (const fn of [...(listeners.get(key) ?? [])]) fn();
}

export function onPref(key: string, fn: () => void): () => void {
  const set = listeners.get(key) ?? new Set();
  listeners.set(key, set);
  set.add(fn);
  return () => void set.delete(fn);
}
