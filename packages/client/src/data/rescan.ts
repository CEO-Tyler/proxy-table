// "Re-scan cards": reads the card folder again while the app is open, and says what is different.
// The folder is only read. Parsed card files are kept by name, time and size (cardIndex.ts), so only
// the files that changed are parsed again.
import { findDirectory, listDirectory, resolveCockatriceRoot, type DirHandleLike } from '../fs/cockatriceFolder.js';
import type { CardIndex } from './cardIndex.js';

/** What a re-scan shows the player, and may ask them. */
export interface RescanUi {
  /** A line about what is happening now. `fraction` (0 to 1) moves the bar. */
  say(line: string, fraction?: number): void;
  ask(question: string, yes: string): Promise<boolean>;
}

export interface RescanResult {
  index: CardIndex;
  /** What changed, for the player. */
  lines: string[];
}

/**
 * Reads the cards again. `current` is the index in use now, which stays usable whatever happens.
 * Call it straight from a click: a browser may have to open its folder window. Null: the player
 * backed out.
 */
export type Rescan = (current: CardIndex, ui: RescanUi) => Promise<RescanResult | null>;

export interface Diff {
  added: string[];
  changed: string[];
  removed: string[];
}

const NOTHING: Diff = { added: [], changed: [], removed: [] };

/** The differences between two sets of named things, each with a mark of its version. */
export function diffMaps(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): Diff {
  const out: Diff = { added: [], changed: [], removed: [] };
  for (const [name, mark] of after) {
    const was = before.get(name);
    if (was === undefined) out.added.push(name);
    else if (was !== mark) out.changed.push(name);
  }
  for (const name of before.keys()) if (!after.has(name)) out.removed.push(name);
  return out;
}

export function diffCards(before: Pick<CardIndex, 'byName'>, after: Pick<CardIndex, 'byName'>): Diff {
  const marks = (index: Pick<CardIndex, 'byName'>) => new Map([...index.byName].map(([name, card]) => [name, JSON.stringify(card)]));
  return diffMaps(marks(before), marks(after));
}

/** The decks and custom pictures of a folder, each file marked with its time and size. No file is read. */
export interface Snapshot {
  decks: Map<string, string>;
  pictures: Map<string, string>;
}

export async function snapshotFolder(picked: DirHandleLike, options: { pictures: boolean } = { pictures: true }): Promise<Snapshot> {
  const root = await resolveCockatriceRoot(picked);
  const out: Snapshot = { decks: new Map(), pictures: new Map() };
  const walk = async (dir: DirHandleLike | null, into: Map<string, string>, wanted: RegExp, prefix = ''): Promise<void> => {
    if (!dir) return;
    for (const [name, entry] of await listDirectory(dir)) {
      if (entry.kind === 'directory') await walk(entry, into, wanted, `${prefix}${name}/`);
      else if (wanted.test(name)) {
        const file = await entry.getFile();
        into.set(prefix + name, `${file.lastModified}|${file.size}`);
      }
    }
  };
  await walk(await findDirectory(root, 'decks'), out.decks, /\.cod$/i);
  if (options.pictures) await walk(await findDirectory(root, 'pics', 'CUSTOM'), out.pictures, /\.(jpe?g|png|webp|gif|bmp)$/i);
  return out;
}

const NAMED = 8;

/** A deck's or picture's name: the file's, without its folders and ending. */
export const stem = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');

export function changeLines(changes: { cards: Diff; decks: Diff; pictures: Diff }): string[] {
  const lines: string[] = [];
  for (const [noun, diff] of [['card', changes.cards], ['deck', changes.decks], ['picture', changes.pictures]] as const) {
    const line = (list: string[], head: (count: string) => string): void => {
      if (list.length === 0) return;
      // A card goes by its name as it is; names may hold dots and slashes.
      const shown = list.slice(0, NAMED).map((name) => (noun === 'card' ? name : stem(name)));
      const rest = list.length > NAMED ? ` and ${list.length - NAMED} more` : '';
      lines.push(`${head(`${list.length}`)}: ${shown.join(', ')}${rest}`);
    };
    const plural = (list: string[]): string => (list.length === 1 ? noun : noun + 's');
    line(diff.added, (n) => `${n} new ${plural(diff.added)}`);
    line(diff.changed, (n) => `${n} changed ${plural(diff.changed)}`);
    line(diff.removed, (n) => `${n} ${plural(diff.removed)} removed`);
  }
  return lines;
}

export const UP_TO_DATE = 'Nothing has changed: your cards are up to date.';

export interface FolderRescanOptions {
  /** The folder the cards were loaded from. */
  folder: DirHandleLike;
  /** Whether reading `folder` again sees the files as they are now. A list from a file input does not: it is a copy. */
  live: boolean;
  /** Asks the player for the folder again (when it is not live). Null when they close the window. */
  pickAgain(): Promise<DirHandleLike | null>;
  load(folder: DirHandleLike, say: (line: string) => void): Promise<CardIndex>;
}

/** Re-scanning a Cockatrice folder. Remembers how it looked, so as to say what is different next time. */
export function folderRescan({ folder: first, live, pickAgain, load }: FolderRescanOptions): Rescan {
  let folder = first;
  const look = (of: DirHandleLike) => snapshotFolder(of).catch(() => null);
  let before = look(first);
  return async (current, ui) => {
    // Asked for before anything is awaited: a browser opens its folder window only during a click.
    const picked = live ? folder : await pickAgain();
    if (!picked) return null;
    const was = await before;
    ui.say('Reading your cards…');
    const index = await load(picked, (line) => ui.say(line));
    ui.say('Looking at your decks and pictures…');
    const now = await look(picked);
    const lines = changeLines({
      cards: diffCards(current, index),
      decks: was && now ? diffMaps(was.decks, now.decks) : NOTHING,
      pictures: was && now ? diffMaps(was.pictures, now.pictures) : NOTHING,
    });
    folder = picked;
    before = Promise.resolve(now);
    return { index, lines: lines.length > 0 ? lines : [UP_TO_DATE] };
  };
}
