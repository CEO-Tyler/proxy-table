// A Cockatrice folder chosen with `<input type="file" webkitdirectory>`, seen through the same
// `DirHandleLike` interface as the folder picker. It is the way in wherever the picker is missing
// (any plain http address but localhost) or refuses the folder (AppData). The browser words it as an
// "upload", but it only hands the page the files; nothing is sent anywhere.
//
// The list can hold every card picture the player owns, so the tree is built in one pass.
import type { DirHandleLike, EntryHandle } from './cockatriceFolder.js';

interface Folder {
  folders: Map<string, Folder>;
  files: Map<string, File>;
}

const emptyFolder = (): Folder => ({ folders: new Map(), files: new Map() });

function handleFor(name: string, folder: Folder): DirHandleLike {
  return {
    kind: 'directory',
    name,
    async *entries(): AsyncGenerator<[string, EntryHandle]> {
      for (const [childName, child] of folder.folders) yield [childName, handleFor(childName, child)];
      for (const [fileName, file] of folder.files) {
        yield [fileName, { kind: 'file', name: fileName, getFile: () => Promise.resolve(file) }];
      }
    },
  };
}

/**
 * The picked folder as a directory handle. `files` is the input's `FileList`: each file's
 * `webkitRelativePath` starts with the picked folder's name. The files are not read here.
 */
export function dirFromFileList(files: ArrayLike<File>): DirHandleLike {
  const top = emptyFolder();
  let topName: string | undefined;
  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;
    const parts = (file.webkitRelativePath ?? '').split('/');
    if (parts.length < 2) continue;
    topName ??= parts[0];
    let folder = top;
    for (let depth = 1; depth < parts.length - 1; depth++) {
      let child = folder.folders.get(parts[depth]!);
      if (!child) folder.folders.set(parts[depth]!, (child = emptyFolder()));
      folder = child;
    }
    folder.files.set(parts[parts.length - 1]!, file);
  }
  if (topName === undefined) throw new Error('The browser handed over no files. Is the folder empty?');
  return handleFor(topName, top);
}
