// Test support: a real folder on disk seen as a `DirHandleLike`, for the tests that run against a
// real Cockatrice folder. Read only. Node only, so it is typechecked by tsconfig.test.json and
// never imported by app code.
import { openAsBlob } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { DirHandleLike, EntryHandle } from '../fs/cockatriceFolder.js';

/** The file as a lazily read `File` with the disk's modified time, like a browser's. */
export async function fileAt(path: string): Promise<File> {
  const { mtimeMs } = await stat(path);
  return new File([await openAsBlob(path)], basename(path), { lastModified: Math.floor(mtimeMs) });
}

export function nodeDir(path: string): DirHandleLike {
  return {
    kind: 'directory',
    name: basename(path),
    async *entries(): AsyncGenerator<[string, EntryHandle]> {
      for (const entry of await readdir(path, { withFileTypes: true })) {
        const full = join(path, entry.name);
        if (entry.isDirectory()) yield [entry.name, nodeDir(full)];
        else if (entry.isFile()) yield [entry.name, { kind: 'file', name: entry.name, getFile: () => fileAt(full) }];
      }
    },
  };
}

/** Every file under `path` as `<input webkitdirectory>` would list it. */
export async function fileListOf(path: string): Promise<File[]> {
  const files: File[] = [];
  async function walk(dir: string, relative: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) await walk(join(dir, entry.name), `${relative}/${entry.name}`);
      else if (entry.isFile()) {
        const file = await fileAt(join(dir, entry.name));
        Object.defineProperty(file, 'webkitRelativePath', { value: `${relative}/${entry.name}` });
        files.push(file);
      }
    }
  }
  await walk(path, basename(path));
  return files;
}
