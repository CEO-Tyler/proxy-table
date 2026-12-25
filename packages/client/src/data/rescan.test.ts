import { describe, expect, it } from 'vitest';
import { cardsXml, codXml, fakeDir, FakeFile, recordingParser, type FakeTree } from '../testing/fakeFs.js';
import { loadIndex } from './cardIndex.js';
import { createMemoryStore } from './kvStore.js';
import { changeLines, folderRescan, type RescanUi } from './rescan.js';

const card = (name: string, text = '') => ({ name, text, sets: [['AAA', name]] as [string, string][] });
const setFile = (cards: ReturnType<typeof card>[], at: number) => new FakeFile(cardsXml(cards), at);

function tree(): FakeTree & { customsets: FakeTree; decks: FakeTree; pics: { CUSTOM: { AAA: FakeTree } } } {
  return {
    'cards.xml': new FakeFile(cardsXml([card('Stock Card')]), 10),
    customsets: { 'AAA.xml': setFile([card('Old One'), card('Old Two'), card('Old Three')], 10) },
    decks: { 'First.cod': new FakeFile(codXml('First', [['Old One', 1, 'AAA', '1']]), 10) },
    pics: { CUSTOM: { AAA: { 'Old One.jpg': new FakeFile('a', 10), 'Old Two.jpg': new FakeFile('b', 10) } } },
  };
}

const quiet: RescanUi = { say: () => {}, ask: async () => true };

const loader = () => {
  const store = createMemoryStore();
  return (folder: ReturnType<typeof fakeDir>, say: (line: string) => void) => loadIndex(folder, say, { store, parser: recordingParser(), remote: null });
};

describe('re-scanning a Cockatrice folder', () => {
  it('loads what is new or changed and says what that was', async () => {
    const files = tree();
    const folder = fakeDir(files);
    const load = loader();
    const first = await load(folder, () => {});
    const rescan = folderRescan({ folder, live: true, pickAgain: async () => null, load });
    // The first look at the folder runs in the background; let it finish before the files change.
    await new Promise((resolve) => setTimeout(resolve, 0));

    files.customsets['AAA.xml'] = setFile([card('Old One'), card('Old Two', 'Now with text.'), card('Brand New')], 20);
    files.decks['Second.cod'] = new FakeFile(codXml('Second', [['Old One', 1, 'AAA', '1']]), 20);
    files.decks['First.cod'] = new FakeFile(codXml('First', [['Old One', 2, 'AAA', '1']]), 20);
    files.pics.CUSTOM.AAA['Brand New.jpg'] = new FakeFile('c', 20);
    files.pics.CUSTOM.AAA['Old Two.jpg'] = new FakeFile('bb', 20);
    delete files.pics.CUSTOM.AAA['Old One.jpg'];

    const result = (await rescan(first, quiet))!;
    expect(result.index.byName.has('Brand New')).toBe(true);
    expect(result.index.byName.has('Old Three')).toBe(false);
    expect(result.lines).toEqual([
      '1 new card: Brand New',
      '1 changed card: Old Two',
      '1 card removed: Old Three',
      '1 new deck: Second',
      '1 changed deck: First',
      '1 new picture: Brand New',
      '1 changed picture: Old Two',
      '1 picture removed: Old One',
    ]);

    // A second look compares with the first, not with how things were at the start.
    expect((await rescan(result.index, quiet))!.lines).toEqual(['Nothing has changed: your cards are up to date.']);
  });

  it('asks for the folder again when the browser only handed over a copy of its file list, at once, while the click still counts', async () => {
    const load = loader();
    const first = await load(fakeDir(tree()), () => {});
    const changed = tree();
    changed.customsets['BBB.xml'] = setFile([card('From Another Set')], 20);
    let asked = 0;
    const rescan = folderRescan({ folder: fakeDir(tree()), live: false, load, pickAgain: async () => (asked++, fakeDir(changed)) });
    const running = rescan(first, quiet);
    expect(asked).toBe(1);
    expect((await running)!.lines).toEqual(['1 new card: From Another Set']);
  });

  it('changes nothing when the player closes the folder window', async () => {
    const load = loader();
    const first = await load(fakeDir(tree()), () => {});
    const rescan = folderRescan({ folder: fakeDir(tree()), live: false, load, pickAgain: async () => null });
    expect(await rescan(first, quiet)).toBeNull();
  });
});

describe('what changed, in words', () => {
  it('names the first few and counts the rest', () => {
    const none = { added: [], changed: [], removed: [] };
    const many = Array.from({ length: 11 }, (_, i) => 'Card ' + (i + 1));
    expect(changeLines({ cards: { ...none, added: many }, decks: none, pictures: none })).toEqual([
      '11 new cards: Card 1, Card 2, Card 3, Card 4, Card 5, Card 6, Card 7, Card 8 and 3 more',
    ]);
  });
});
