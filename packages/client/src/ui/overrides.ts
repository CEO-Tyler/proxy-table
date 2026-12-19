// Mana source overrides: what a card the parser cannot read produces, set by the player in the
// sources panel. Kept per card NAME in IndexedDB (through an injectable store) and exportable as JSON.
import type { ManaChoice, SourceProfile } from '@proxytable/shared';
import type { KeyValueStore } from '../data/kvStore.js';

/** An override is a profile the solver understands: known choices, or "makes no mana". */
export type OverrideProfile = Extract<SourceProfile, { kind: 'known' } | { kind: 'none' }>;

type Mana = ManaChoice[number];
const MANA: readonly Mana[] = ['W', 'U', 'B', 'R', 'G', 'C'];
const ANY: readonly Mana[] = ['W', 'U', 'B', 'R', 'G'];
const STORE_KEY = 'source-overrides';
const EXPORT_VERSION = 1;
/** The most mana one tap may produce in an override; more is not credible. */
const MAX_PER_TAP = 20;

type OverrideStore = Pick<KeyValueStore, 'get' | 'set'>;

function cleanProfile(value: unknown): OverrideProfile | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as { kind?: unknown; choices?: unknown };
  if (v.kind === 'none') return { kind: 'none' };
  if (v.kind !== 'known' || !Array.isArray(v.choices) || v.choices.length === 0 || v.choices.length > 32) return null;
  const choices: ManaChoice[] = [];
  for (const choice of v.choices) {
    if (!Array.isArray(choice) || choice.length === 0 || choice.length > MAX_PER_TAP) return null;
    if (!choice.every((m): m is Mana => typeof m === 'string' && (MANA as readonly string[]).includes(m))) return null;
    choices.push([...choice]);
  }
  return { kind: 'known', choices };
}

function cleanName(name: unknown): string | null {
  return typeof name === 'string' && name.trim() !== '' && name.length <= 200 ? name : null;
}

export class Overrides {
  private readonly map = new Map<string, OverrideProfile>();
  private readonly listeners = new Set<() => void>();

  /** `store` null keeps overrides in memory only (tests, demo). */
  constructor(
    private readonly store: OverrideStore | null,
    initial: Record<string, unknown> = {},
  ) {
    this.absorb(initial);
  }

  /** Reads the saved overrides. A store that fails to read gives an empty set (and still saves later). */
  static async load(store: OverrideStore): Promise<Overrides> {
    let saved: Record<string, unknown> | undefined;
    try {
      saved = await store.get<Record<string, unknown>>(STORE_KEY);
    } catch {
      saved = undefined;
    }
    return new Overrides(store, saved ?? {});
  }

  get(name: string): OverrideProfile | undefined {
    return this.map.get(name);
  }

  names(): string[] {
    return [...this.map.keys()];
  }

  /** Sets (or with null clears) the override for a card name, then saves. */
  async set(name: string, profile: OverrideProfile | null): Promise<void> {
    if (profile === null) this.map.delete(name);
    else {
      const clean = cleanProfile(profile);
      if (clean === null) throw new Error('Not a valid mana override.');
      this.map.set(name, clean);
    }
    await this.save();
  }

  /** JSON text with every override, for the player to keep or share. */
  export(): string {
    return JSON.stringify({ version: EXPORT_VERSION, overrides: Object.fromEntries(this.map) }, null, 2);
  }

  /**
   * Merges overrides from exported JSON (or a bare name-to-profile object); invalid entries are
   * skipped. Returns how many were taken. Throws when the text is not JSON or has no overrides.
   */
  async import(json: string): Promise<number> {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== 'object' || parsed === null) throw new Error('Not an overrides file.');
    const body = (parsed as { overrides?: unknown }).overrides ?? parsed;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('Not an overrides file.');
    const count = this.absorb(body as Record<string, unknown>);
    await this.save();
    return count;
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private absorb(entries: Record<string, unknown>): number {
    let count = 0;
    for (const [rawName, rawProfile] of Object.entries(entries)) {
      const name = cleanName(rawName);
      const profile = cleanProfile(rawProfile);
      if (name === null || profile === null) continue;
      this.map.set(name, profile);
      count++;
    }
    return count;
  }

  private async save(): Promise<void> {
    try {
      await this.store?.set(STORE_KEY, Object.fromEntries(this.map));
    } finally {
      for (const listener of this.listeners) listener();
    }
  }
}

/**
 * The profile the sources panel builds: each picked mana type is one choice ("any" = the five
 * colors), each choice making `amount` mana. No picks means the card makes no mana.
 */
export function overrideFromPicks(picks: readonly Mana[] | 'any', amount: number): OverrideProfile {
  const types = picks === 'any' ? ANY : picks;
  const n = Math.max(1, Math.min(MAX_PER_TAP, Math.floor(amount) || 1));
  if (types.length === 0) return { kind: 'none' };
  return { kind: 'known', choices: types.map((m) => new Array<Mana>(n).fill(m)) };
}

/** Short text for a profile: "{W} or {U}", "{C}{C}", "any color", "no mana". */
export function describeProfile(profile: SourceProfile): string {
  if (profile.kind === 'none') return 'no mana';
  if (profile.kind === 'unknown') return 'unknown';
  const singles = profile.choices.filter((c) => c.length === 1).map((c) => c[0]);
  if (profile.choices.length === 5 && ANY.every((m) => singles.includes(m))) return 'any color';
  return profile.choices.map((choice) => choice.map((m) => `{${m}}`).join('')).join(' or ');
}
