// What this tab remembers so a refresh returns to the same seat: the seat key of each room it has
// joined, and the room it is in. It lives in sessionStorage, which belongs to one tab, so two tabs
// never overwrite each other's seats. All of this works over plain http.
import type { CardRef } from '@proxytable/shared';

/** The part of `Storage` used here. */
export interface StringStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** What is needed to walk back into a room after a page refresh. */
export interface SavedSession {
  room: string;
  name: string;
  deckFile: string | null;
  commanders: CardRef[];
}

/** A room this tab is watching, and the side it watches from (left out: the default; null: the whole table). */
export interface SavedWatch {
  room: string;
  side?: number | null;
}

export interface SeatStore {
  watching(): SavedWatch | null;
  saveWatch(watch: SavedWatch): void;
  clearWatch(): void;
  seatKey(room: string): string | undefined;
  setSeatKey(room: string, seatKey: string): void;
  /** The seat was given up. */
  forgetSeatKey(room: string): void;
  session(): SavedSession | null;
  saveSession(session: SavedSession): void;
  clearSession(): void;
}

const seatKeyName = (room: string): string => `proxytable:seat:${room.toUpperCase()}`;
const SESSION_KEY = 'proxytable:session';

export function memoryStrings(): StringStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

/** The named browser storage, or a page-lifetime stand-in where the browser blocks it. */
export function browserStrings(which: 'sessionStorage' | 'localStorage'): StringStore {
  try {
    const storage = (globalThis as unknown as Record<string, StringStore | undefined>)[which];
    if (storage) return storage;
  } catch {
    // Reading the property itself throws when storage is disabled.
  }
  return memoryStrings();
}

/** Never throws: what cannot be written to `storage` is still remembered while the page lives. */
function safely(storage: StringStore): StringStore {
  const fallback = memoryStrings();
  return {
    getItem(key) {
      try {
        return storage.getItem(key) ?? fallback.getItem(key);
      } catch {
        return fallback.getItem(key);
      }
    },
    setItem(key, value) {
      fallback.setItem(key, value);
      try {
        storage.setItem(key, value);
      } catch {
        // Full or blocked.
      }
    },
    removeItem(key) {
      fallback.removeItem(key);
      try {
        storage.removeItem(key);
      } catch {
        // Blocked.
      }
    },
  };
}

function asRef(value: unknown): CardRef | null {
  if (typeof value !== 'object' || value === null) return null;
  const { name, set, num } = value as Record<string, unknown>;
  return typeof name === 'string' && typeof set === 'string' && typeof num === 'string' ? { name, set, num } : null;
}

function parseSession(text: string | null): SavedSession | null {
  let value: unknown;
  try {
    value = JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { room, name, deckFile, commanders } = value as Record<string, unknown>;
  if (typeof room !== 'string' || !/^[A-Z]{4}$/.test(room) || typeof name !== 'string') return null;
  return {
    room,
    name,
    deckFile: typeof deckFile === 'string' ? deckFile : null,
    commanders: Array.isArray(commanders) ? commanders.map(asRef).filter((r): r is CardRef => r !== null) : [],
  };
}

const WATCH_KEY = 'proxytable:watch';

function parseWatch(text: string | null): SavedWatch | null {
  let value: unknown;
  try {
    value = JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { room, side } = value as Record<string, unknown>;
  if (typeof room !== 'string' || !/^[A-Z]{4}$/.test(room)) return null;
  return side === null || (typeof side === 'number' && Number.isInteger(side) && side >= 0) ? { room, side } : { room };
}

export function createSeatStore(storage: StringStore = browserStrings('sessionStorage')): SeatStore {
  const store = safely(storage);
  return {
    seatKey: (room) => store.getItem(seatKeyName(room)) ?? undefined,
    setSeatKey: (room, seatKey) => store.setItem(seatKeyName(room), seatKey),
    forgetSeatKey: (room) => store.removeItem(seatKeyName(room)),
    session: () => parseSession(store.getItem(SESSION_KEY)),
    saveSession: (session) => store.setItem(SESSION_KEY, JSON.stringify(session)),
    clearSession: () => store.removeItem(SESSION_KEY),
    watching: () => parseWatch(store.getItem(WATCH_KEY)),
    saveWatch: (watch) => store.setItem(WATCH_KEY, JSON.stringify(watch)),
    clearWatch: () => store.removeItem(WATCH_KEY),
  };
}
