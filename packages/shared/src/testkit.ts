import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCardDatabase } from './cockatriceXml.js';
import type { ManaChoice, SourceProfile } from './manaSources.js';
import type { Card } from './types.js';

/** A card with neutral fields; override what the test cares about. */
export function card(over: Partial<Card> = {}): Card {
  return {
    name: 'Test Card',
    text: '',
    typeLine: '',
    mainType: '',
    manaCost: '',
    cmc: 0,
    colors: [],
    colorIdentity: [],
    layout: 'normal',
    side: 'front',
    isToken: false,
    related: [],
    printings: [],
    ...over,
  };
}

export function known(...choices: string[][]): SourceProfile {
  return { kind: 'known', choices: choices as ManaChoice[] };
}
export const UNKNOWN: SourceProfile = { kind: 'unknown' };
export const NONE: SourceProfile = { kind: 'none' };
export const ANY_COLOR = [['W'], ['U'], ['B'], ['R'], ['G']];

/** The text of a file in packages/shared/fixtures. */
export function fixture(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), 'utf8');
}

/**
 * The player's own Cockatrice folder, when COCKATRICE_DIR points at one. Everything here is lazy:
 * describe bodies run even when a suite is skipped. Tests must stay generic: never name what is in it.
 */
export const COCKATRICE_DIR = process.env.COCKATRICE_DIR;
export const realData = {
  has: (...parts: string[]): boolean => existsSync(join(COCKATRICE_DIR ?? '', ...parts)),
  path: (...parts: string[]): string => join(COCKATRICE_DIR ?? '', ...parts),
  read: (...parts: string[]): string => readFileSync(join(COCKATRICE_DIR ?? '', ...parts), 'utf8'),
  /** Sorted file names in a folder with the given extension (empty when the folder is absent). */
  files(folder: string, ext: string): string[] {
    const where = join(COCKATRICE_DIR ?? '', folder);
    return existsSync(where) ? readdirSync(where).filter((f) => f.toLowerCase().endsWith(ext)).sort() : [];
  },
  customSets: (): string[] => realData.files('customsets', '.xml'),
  decks: (): string[] => realData.files('decks', '.cod'),
  customCards: (): { file: string; card: Card }[] =>
    realData.customSets().flatMap((file) => parseCardDatabase(realData.read('customsets', file)).map((c) => ({ file, card: c }))),
};
