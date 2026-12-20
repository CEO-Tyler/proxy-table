// Test support: in-memory stand-ins for File System Access handles and small Cockatrice XML builders.
// Not imported by app code.
import { parseCardDatabase } from '@proxytable/shared';
import type { FileParser } from '../data/workerParser.js';
import type { DirHandleLike, EntryHandle, FileHandleLike } from '../fs/cockatriceFolder.js';

/** A fake file. Mutate `lastModified` or `content` to simulate the file changing on disk. */
export class FakeFile {
  constructor(
    public content: string | Uint8Array,
    public lastModified = 1_000,
  ) {}
}

/** A directory: names to sub-directories, `FakeFile`s, or plain strings (a file with that content). */
export interface FakeTree {
  [name: string]: FakeTree | FakeFile | string;
}

function fileHandle(name: string, spec: FakeFile): FileHandleLike {
  return {
    kind: 'file',
    name,
    async getFile() {
      return new File([spec.content as BlobPart], name, { lastModified: spec.lastModified });
    },
  };
}

/** A directory handle over `tree`. Reads the tree on every call, so later mutations are seen. */
export function fakeDir(tree: FakeTree, name = 'root'): DirHandleLike {
  return {
    kind: 'directory',
    name,
    async *entries(): AsyncGenerator<[string, EntryHandle]> {
      for (const [entryName, value] of Object.entries(tree)) {
        if (typeof value === 'string') yield [entryName, fileHandle(entryName, new FakeFile(value))];
        else if (value instanceof FakeFile) yield [entryName, fileHandle(entryName, value)];
        else yield [entryName, fakeDir(value, entryName)];
      }
    },
  };
}

/** Views a fake as the real handle type, for APIs typed with `FileSystemDirectoryHandle`. */
export function asRealHandle(dir: DirHandleLike): FileSystemDirectoryHandle {
  return dir as unknown as FileSystemDirectoryHandle;
}

export interface FakeCardSpec {
  name: string;
  text?: string;
  type?: string;
  manaCost?: string;
  layout?: string;
  side?: 'front' | 'back';
  token?: boolean;
  /** Printings as `[set, collectorNumber]`. */
  sets?: [string, string][];
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** A minimal Cockatrice card database (v4) holding `cards`. Names keep their spaces. */
export function cardsXml(cards: FakeCardSpec[]): string {
  const body = cards
    .map((card) => {
      const type = card.type ?? 'Creature';
      const sets = (card.sets ?? []).map(([set, num]) => `<set num="${num}">${set}</set>`).join('');
      return (
        `<card><name>${escapeXml(card.name)}</name><text>${escapeXml(card.text ?? '')}</text>` +
        `<prop><layout>${card.layout ?? 'normal'}</layout><side>${card.side ?? 'front'}</side>` +
        `<type>${type}</type><maintype>${type.split(' ')[0]}</maintype>` +
        `<manacost>${card.manaCost ?? ''}</manacost><cmc>0</cmc></prop>${sets}` +
        `${card.token ? '<token>1</token>' : ''}</card>`
      );
    })
    .join('\n');
  return `<?xml version="1.0"?><cockatrice_carddatabase version="4"><cards>\n${body}\n</cards></cockatrice_carddatabase>`;
}

/** A Cockatrice deck file with the given `[name, count, set, num]` lines in the main zone. */
export function codXml(name: string, lines: [string, number, string, string][]): string {
  const cards = lines
    .map(
      ([cardName, count, set, num]) =>
        `<card number="${count}" name="${escapeXml(cardName)}"` +
        `${set ? ` setShortName="${set}"` : ''}${num ? ` collectorNumber="${num}"` : ''}/>`,
    )
    .join('\n');
  return `<?xml version="1.0"?><cockatrice_deck version="1"><deckname>${name}</deckname><zone name="main">\n${cards}\n</zone></cockatrice_deck>`;
}

/** A card-file parser that runs inline and lists the paths it was asked to parse. */
export function recordingParser(): FileParser & { parsed: string[] } {
  const parsed: string[] = [];
  return {
    parsed,
    async parse(file, path, onProgress) {
      parsed.push(path);
      onProgress?.(1);
      return parseCardDatabase(await file.text());
    },
    close() {},
  };
}
