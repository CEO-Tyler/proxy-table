import { describe, expect, it } from 'vitest';
import { loadIndex } from '../data/cardIndex.js';
import { createMemoryStore } from '../data/kvStore.js';
import type { RescanUi } from '../data/rescan.js';
import { cardsXml, recordingParser } from '../testing/fakeFs.js';
import type { Manifest } from './cardSync.js';
import { dirHandle, memoryDisk, type Disk } from './disk.js';
import { md5 } from './md5.js';
import { desktopRescan } from './rescan.js';

const bytes = (text: string) => new TextEncoder().encode(text);
const setXml = (names: string[]) => cardsXml(names.map((name) => ({ name, sets: [['AAA', name]] })));

/** The shared folder, holding these files. */
function shared(xml: string, pictures: Record<string, string>) {
  const content = new Map<string, Uint8Array>();
  const file = (name: string, text: string) => {
    const id = 'id-' + md5(bytes(text)).slice(0, 12);
    content.set(id, bytes(text));
    return { name, id, md5: md5(bytes(text)), size: bytes(text).length };
  };
  const manifest: Manifest = { version: 1, sets: { AAA: { xml: file('AAA.xml', xml), cards: Object.entries(pictures).map(([n, t]) => file(n, t)) } }, extra: [] };
  const fetch = async (url: string) => content.get(new URL(url).searchParams.get('id')!)!;
  return { manifest, fetch };
}

function setup() {
  const disk = memoryDisk();
  const store = createMemoryStore();
  const load = (d: Disk, say: (line: string) => void) => loadIndex(dirHandle(d), say, { store, parser: recordingParser(), remote: null });
  return { disk, load };
}

const ui = (asked: string[] = [], answer = true): RescanUi => ({
  say: () => {},
  ask: async (question) => (asked.push(question), answer),
});

describe('re-scanning in the desktop app', () => {
  it('fetches what the group added, reloads, and says what changed', async () => {
    const { disk, load } = setup();
    const before = shared(setXml(['Old One']), { 'Old One.jpg': 'a' });
    const rescanWith = (s: typeof before) => desktopRescan({ disk: async () => disk, manifest: async () => s.manifest, fetch: s.fetch, load });
    const first = (await rescanWith(before)({ byName: new Map(), listDecks: async () => [] } as never, ui()))!.index;

    const after = shared(setXml(['Old One', 'Brand New']), { 'Old One.jpg': 'a', 'Brand New.jpg': 'b' });
    const result = (await rescanWith(after)(first, ui()))!;
    expect(result.index.byName.has('Brand New')).toBe(true);
    expect(result.lines).toEqual(['1 new card: Brand New', '1 new picture: Brand New']);
  });

  it('still re-reads the cards on this computer when the shared folder cannot be reached, and says so', async () => {
    const { disk, load } = setup();
    await disk.write('customsets/Mine.xml', bytes(setXml(['Old One'])));
    const first = await load(disk, () => {});
    const rescan = desktopRescan({
      disk: async () => disk,
      manifest: async () => {
        throw new Error('no network');
      },
      load,
    });
    await disk.write('customsets/Mine.xml', bytes(setXml(['Old One', 'Added By Hand'])));
    const result = (await rescan(first, ui()))!;
    expect(result.lines).toEqual(["Could not check the group's card folder (no network). Only the cards on this computer were read again.", '1 new card: Added By Hand']);
  });

  it('asks before a very large download, and leaves it for later on a no', async () => {
    const { disk, load } = setup();
    await disk.write('customsets/Mine.xml', bytes(setXml(['Old One'])));
    const first = await load(disk, () => {});
    const big = shared(setXml(['Brand New']), {});
    big.manifest.sets.AAA!.xml!.size = 400 * 1024 * 1024;
    let fetched = 0;
    const rescan = desktopRescan({ disk: async () => disk, manifest: async () => big.manifest, fetch: async (url) => (fetched++, big.fetch(url)), load });
    const asked: string[] = [];
    const result = (await rescan(first, ui(asked, false)))!;
    expect(asked).toEqual(['Cards: 1 to download (400 MB). Download now?']);
    expect(fetched).toBe(0);
    expect(result.lines).toEqual(['Not downloaded for now. Press Re-scan cards again when you are ready.']);
  });
});
