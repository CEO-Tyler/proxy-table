import { parseCardDatabase } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { loadIndex } from '../data/cardIndex.js';
import { createMemoryStore } from '../data/kvStore.js';
import { cardsXml, codXml } from '../testing/fakeFs.js';
import { findFile, listDirectory, NotCockatriceFolderError, resolveCockatriceRoot } from './cockatriceFolder.js';
import { dirFromFileList } from './fileListFolder.js';

/** A File as `<input webkitdirectory>` gives it: with the path from the picked folder down. */
function picked(path: string, content = ''): File {
  const file = new File([content], path.slice(path.lastIndexOf('/') + 1), { lastModified: 1_000 });
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}

const parser = { parse: async (file: File) => parseCardDatabase(await file.text()), close() {} };

describe('dirFromFileList', () => {
  const files = [
    picked('Cockatrice/cards.xml', 'real'),
    picked('Cockatrice/customsets/Tupelo.xml', 'tupelo'),
    picked('Cockatrice/pics/CUSTOM/Aspen/Aspen/Art.png', 'png'),
    picked('Cockatrice/pics/CUSTOM/Tupelo/A.jpg', 'a'),
    picked('Cockatrice/decks/My Deck.cod', 'deck'),
  ];

  it('rebuilds the folder tree under the picked folder', async () => {
    const root = dirFromFileList(files);
    expect(root.name).toBe('Cockatrice');
    const top = await listDirectory(root);
    expect([...top.keys()].sort()).toEqual(['cards.xml', 'customsets', 'decks', 'pics']);
    expect(top.get('cards.xml')?.kind).toBe('file');
    expect(top.get('pics')?.kind).toBe('directory');
  });

  it('hands back the very files that were picked', async () => {
    const root = dirFromFileList(files);
    const art = await findFile(root, 'pics', 'custom', 'aspen', 'Aspen', 'art.PNG');
    expect(art?.name).toBe('Art.png');
    expect(await art!.getFile()).toBe(files[2]);
  });

  it('lists a folder again the same way the second time', async () => {
    const root = dirFromFileList(files);
    expect((await listDirectory(root)).size).toBe(4);
    expect((await listDirectory(root)).size).toBe(4);
  });

  it('works whether the data folder or the outer Cockatrice folder was picked', async () => {
    expect((await resolveCockatriceRoot(dirFromFileList(files))).name).toBe('Cockatrice');
    const outer = dirFromFileList([picked('Local/Cockatrice/cards.xml'), picked('Local/Other/x.txt')]);
    expect((await resolveCockatriceRoot(outer)).name).toBe('Cockatrice');
    await expect(resolveCockatriceRoot(dirFromFileList([picked('Photos/x.jpg')]))).rejects.toBeInstanceOf(NotCockatriceFolderError);
  });

  it('loads an index and a deck through the normal loader', async () => {
    const root = dirFromFileList([
      picked('Cockatrice/cards.xml', cardsXml([{ name: 'Real Card', sets: [['RC', '1']] }])),
      picked('Cockatrice/tokens.xml', cardsXml([{ name: 'Bird', token: true }])),
      picked('Cockatrice/customsets/Tupelo.xml', cardsXml([{ name: 'Home Brew', sets: [['Tupelo', '2']] }])),
      picked('Cockatrice/pics/CUSTOM/Tupelo/Home Brew.jpg', 'jpg'),
      picked('Cockatrice/decks/My Deck.cod', codXml('My Deck', [['Home Brew', 2, 'Tupelo', '2']])),
    ]);
    const index = await loadIndex(root, () => {}, { store: createMemoryStore(), parser, remote: null, createObjectUrl: () => 'blob:art' });
    expect(index.warnings).toEqual([]);
    expect([...index.byName.keys()].sort()).toEqual(['Bird', 'Home Brew', 'Real Card']);
    expect(await index.listDecks()).toEqual([{ file: 'My Deck.cod', name: 'My Deck' }]);
    expect((await index.loadDeck('My Deck.cod')).entries[0]?.count).toBe(2);
    expect(await index.images.customArt(['Home Brew'], ['Tupelo'])).toBe('blob:art');
  });

  it('says so when nothing was picked', () => {
    expect(() => dirFromFileList([])).toThrow(/no files/i);
  });

  it('ignores files that come without a folder path', async () => {
    const root = dirFromFileList([picked('Cockatrice/cards.xml'), new File([''], 'loose.txt')]);
    expect([...(await listDirectory(root)).keys()]).toEqual(['cards.xml']);
  });

  it('takes a list-like object such as a real FileList', async () => {
    const list: ArrayLike<File> = Object.assign(Object.fromEntries(files.entries()), { length: files.length });
    expect((await listDirectory(dirFromFileList(list))).size).toBe(4);
  });

  it('stays quick for a large picture folder', async () => {
    const many: File[] = [];
    for (let i = 0; i < 100_000; i++) {
      many.push({ name: `c${i}.jpg`, webkitRelativePath: `Cockatrice/pics/downloadedPics/SET/c${i}.jpg` } as unknown as File);
    }
    const began = performance.now();
    const root = dirFromFileList(many);
    const found = await listDirectory((await listDirectory(root)).get('pics') as never);
    const set = await listDirectory((await listDirectory(found.get('downloadedPics') as never)).get('SET') as never);
    expect(set.size).toBe(100_000);
    expect(performance.now() - began).toBeLessThan(5000);
  });
});
