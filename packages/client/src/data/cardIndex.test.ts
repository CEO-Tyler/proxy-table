import { parseCardDatabase, parseCod } from '@proxytable/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardsXml, codXml, fakeDir, FakeFile, type FakeTree } from '../testing/fakeFs.js';
import { cacheKey, cardRefForEntry, DeckLoadError, loadIndex, setNumKey, type LoadIndexDeps } from './cardIndex.js';
import { imageUrl } from './imageResolver.js';
import { createMemoryStore } from './kvStore.js';
import type { FileParser } from './workerParser.js';

/** A parser that runs inline and records which files it was asked to parse. */
function recordingParser(): { parser: FileParser; parsed: string[] } {
  const parsed: string[] = [];
  const parser: FileParser = {
    async parse(file, path, onProgress) {
      parsed.push(path);
      onProgress?.(1);
      return parseCardDatabase(await file.text());
    },
    close() {},
  };
  return { parser, parsed };
}

const TUPELO_XML = cardsXml([
  { name: 'Sol Ring', type: 'Artifact', text: '{T}: Add {C}{C}.', sets: [['Tupelo', '232']] },
  { name: 'Bridge Keeper_ Final Crossing', sets: [['Tupelo', '51']] },
  { name: 'Spacey Card  ', sets: [['Tupelo', '60']] },
  { name: 'Tagged As Maple', sets: [['Maple', '7']] },
]);
const MAPLE_XML = cardsXml([
  { name: 'General Thistle', sets: [['Maple', '100']] },
  { name: 'Soldier', token: true, sets: [['Maple', '8']] },
]);
const REAL_XML = cardsXml([
  { name: 'Sol Ring', type: 'Artifact', text: '{T}: Add {C}{C}.', sets: [['TRC', '232'], ['C21', '263']] },
  { name: 'Plains', type: 'Basic Land', sets: [['10E', '365']] },
  { name: 'Delver of Secrets', layout: 'transform', sets: [['ISD', '51']] },
  { name: 'Insectile Aberration', layout: 'transform', side: 'back', sets: [['ISD', '51']] },
]);
const TOKENS_XML = cardsXml([
  { name: 'Soldier', token: true, sets: [['TTRC', '2']] },
  { name: 'Treasure', token: true, sets: [['TACR', '19']] },
]);

function cockatriceTree(extra: FakeTree = {}): FakeTree {
  return {
    'cards.xml': new FakeFile(REAL_XML, 5_000),
    'tokens.xml': new FakeFile(TOKENS_XML, 5_001),
    customsets: {
      'Tupelo.xml': new FakeFile(TUPELO_XML, 6_000),
      'Maple.xml': new FakeFile(MAPLE_XML, 6_001),
      'notes.txt': 'not a card file',
    },
    decks: {
      'First Deck.cod': codXml('SGA', [
        ['Sol Ring', 1, 'TRC', '232'],
        ['Plains', 4, '', ''],
      ]),
      'Empty.cod': '<?xml version="1.0"?><cockatrice_deck version="1"><deckname>Cut off',
      'readme.txt': 'ignore me',
    },
    ...extra,
  };
}

async function load(tree: FakeTree, deps: LoadIndexDeps = {}, progress: string[] = []) {
  const { parser, parsed } = recordingParser();
  const index = await loadIndex(fakeDir(tree), (line) => progress.push(line), {
    store: createMemoryStore(),
    parser,
    ...deps,
  });
  return { index, parsed };
}

describe('cacheKey', () => {
  const signature = { lastModified: 1_700_000_000_000, size: 60_077_350 };

  it('is stable for the same file and signature', () => {
    expect(cacheKey('cards.xml', signature)).toBe(cacheKey('cards.xml', { ...signature }));
  });

  it('changes when lastModified changes', () => {
    expect(cacheKey('cards.xml', { ...signature, lastModified: signature.lastModified + 1 })).not.toBe(
      cacheKey('cards.xml', signature),
    );
  });

  it('changes when the size changes or the file differs', () => {
    expect(cacheKey('cards.xml', { ...signature, size: signature.size + 1 })).not.toBe(cacheKey('cards.xml', signature));
    expect(cacheKey('tokens.xml', signature)).not.toBe(cacheKey('cards.xml', signature));
  });
});

describe('setNumKey', () => {
  it('ignores case and leading zeros', () => {
    expect(setNumKey('TRC', '0232')).toBe(setNumKey('trc', '232'));
    expect(setNumKey('TRC', '232')).not.toBe(setNumKey('TRC', '233'));
  });
});

describe('loadIndex', () => {
  it('indexes custom sets, cards.xml and tokens.xml, and flags custom cards', async () => {
    const { index } = await load(cockatriceTree());
    expect(index.byName.get('General Thistle')?.isCustom).toBe(true);
    expect(index.byName.get('Plains')?.isCustom).toBe(false);
    expect(index.byName.get('Treasure')?.isCustom).toBe(false);
    expect(index.byName.get('Treasure')?.isToken).toBe(true);
    expect([...index.customSets].sort()).toEqual(['maple', 'tupelo']);
  });

  it('puts custom sets first so a custom card wins its name', async () => {
    const { index } = await load(cockatriceTree());
    expect(index.byName.get('Sol Ring')?.isCustom).toBe(true);
    expect(index.byName.get('Soldier')?.isCustom).toBe(true);
  });

  it('bySetNum resolves a deck entry to the real printing even when a custom card has the same name', async () => {
    const { index } = await load(cockatriceTree());
    const real = index.findCard({ name: 'Sol Ring', set: 'TRC', num: '232' });
    expect(real?.isCustom).toBe(false);
    expect(real?.printings.map((p) => p.set)).toContain('TRC');
    expect(index.findCard({ name: 'Sol Ring', set: 'trc', num: '0232' })).toBe(real);
    expect(index.findCard({ name: 'Sol Ring', set: 'Tupelo', num: '232' })?.isCustom).toBe(true);
    expect(index.bySetNum.get(setNumKey('C21', '263'))).toBe(real);
  });

  it('findCard falls back to the name, exact then trimmed, and returns undefined for unknown cards', async () => {
    const { index } = await load(cockatriceTree());
    expect(index.findCard({ name: 'Plains', set: '', num: '' })?.name).toBe('Plains');
    expect(index.findCard({ name: 'Spacey Card  ', set: 'Tupelo', num: '60' })?.name).toBe('Spacey Card  ');
    expect(index.findCard({ name: 'Spacey Card', set: '', num: '' })?.name).toBe('Spacey Card  ');
    expect(index.findCard({ name: '  Plains ', set: '', num: '' })?.name).toBe('Plains');
    expect(index.findCard({ name: 'Nonexistent', set: 'XXX', num: '1' })).toBeUndefined();
  });

  it('keeps the two faces of a double-faced card apart when they share a set and number', async () => {
    const { index } = await load(cockatriceTree());
    expect(index.findCard({ name: 'Delver of Secrets', set: 'ISD', num: '51' })?.side).toBe('front');
    expect(index.findCard({ name: 'Insectile Aberration', set: 'ISD', num: '51' })?.side).toBe('back');
  });

  it('reuses parsed files from the store and re-parses only the file that changed', async () => {
    const store = createMemoryStore();
    const tree = cockatriceTree();
    const first = await load(tree, { store });
    expect(first.parsed.sort()).toEqual(['cards.xml', 'customsets/Maple.xml', 'customsets/Tupelo.xml', 'tokens.xml']);

    const second = await load(tree, { store });
    expect(second.parsed).toEqual([]);
    expect(second.index.byName.size).toBe(first.index.byName.size);
    expect(second.index.byName.get('Sol Ring')?.isCustom).toBe(true);

    const customsets = tree.customsets as FakeTree;
    (customsets['Tupelo.xml'] as FakeFile).lastModified = 7_000;
    const third = await load(tree, { store });
    expect(third.parsed).toEqual(['customsets/Tupelo.xml']);
  });

  it('re-parses a file whose size changed even if its time did not', async () => {
    const store = createMemoryStore();
    const tree = cockatriceTree();
    await load(tree, { store });
    const customsets = tree.customsets as FakeTree;
    (customsets['Maple.xml'] as FakeFile).content = MAPLE_XML + '\n';
    const again = await load(tree, { store });
    expect(again.parsed).toEqual(['customsets/Maple.xml']);
  });

  it('survives a store that fails', async () => {
    const broken = {
      async get() {
        throw new Error('idb unavailable');
      },
      async set() {
        throw new Error('idb unavailable');
      },
      async del() {},
    };
    const { index } = await load(cockatriceTree(), { store: broken });
    expect(index.byName.has('General Thistle')).toBe(true);
    expect(index.warnings.join('\n')).toMatch(/cache/i);
  });

  it('reports progress as plain strings', async () => {
    const progress: string[] = [];
    await load(cockatriceTree(), {}, progress);
    expect(progress.length).toBeGreaterThan(2);
    expect(progress.some((line) => line.includes('cards.xml'))).toBe(true);
    expect(progress.every((line) => typeof line === 'string' && line.length > 0)).toBe(true);
  });

  it('loads custom sets even when cards.xml is missing, and says so', async () => {
    const tree = cockatriceTree();
    delete tree['cards.xml'];
    const { index } = await load(tree);
    expect(index.byName.has('General Thistle')).toBe(true);
    expect(index.byName.has('Plains')).toBe(false);
    expect(index.warnings.some((w) => w.includes('cards.xml'))).toBe(true);
  });

  it('finds the data folder one level down when the outer Cockatrice folder was picked', async () => {
    const { index } = await load({ Cockatrice: cockatriceTree(), 'other.txt': 'x' });
    expect(index.byName.has('Plains')).toBe(true);
  });

  it('rejects a folder with no Cockatrice data', async () => {
    await expect(load({ 'holiday.jpg': 'x', Documents: {} })).rejects.toThrow(/Cockatrice/);
  });

  it('rejects a Cockatrice folder that yields no cards at all', async () => {
    await expect(load({ customsets: {}, decks: {} })).rejects.toThrow(/no cards/i);
  });
});

describe('decks', () => {
  it('lists .cod files by name, ignoring other files', async () => {
    const { index } = await load(cockatriceTree());
    expect(await index.listDecks()).toEqual([
      { file: 'Empty.cod', name: 'Empty' },
      { file: 'First Deck.cod', name: 'First Deck' },
    ]);
  });

  it('returns no decks when there is no decks folder', async () => {
    const tree = cockatriceTree();
    delete tree.decks;
    const { index } = await load(tree);
    expect(await index.listDecks()).toEqual([]);
  });

  it('loads a deck with its entries in order', async () => {
    const { index } = await load(cockatriceTree());
    const deck = await index.loadDeck('First Deck.cod');
    expect(deck.name).toBe('SGA');
    expect(deck.entries.map((e) => [e.name, e.count, e.set, e.num])).toEqual([
      ['Sol Ring', 1, 'TRC', '232'],
      ['Plains', 4, '', ''],
    ]);
  });

  it('turns a deck with zero cards into an error', async () => {
    const { index } = await load(cockatriceTree());
    const failure = index.loadDeck('Empty.cod');
    await expect(failure).rejects.toBeInstanceOf(DeckLoadError);
    await expect(failure).rejects.toThrow(/Empty\.cod/);
    // parseCod itself stays silent on the same text, which is why the index must check.
    expect(parseCod('<?xml version="1.0"?><cockatrice_deck version="1"><deckname>Cut off').entries).toEqual([]);
  });

  it('errors on a deck file that is not there', async () => {
    const { index } = await load(cockatriceTree());
    await expect(index.loadDeck('Missing.cod')).rejects.toBeInstanceOf(DeckLoadError);
  });

  it('builds a CardRef from a deck entry, keeping the name, set and number as written', async () => {
    const { index } = await load(cockatriceTree());
    const deck = await index.loadDeck('First Deck.cod');
    expect(cardRefForEntry(deck.entries[0]!)).toEqual({ name: 'Sol Ring', set: 'TRC', num: '232' });
    expect(cardRefForEntry({ name: 'Plains ', set: '', num: '', count: 4, zone: 'main' })).toEqual({
      name: 'Plains ',
      set: '',
      num: '',
    });
  });
});

describe('real card art in a browser without Cache Storage (a plain http address)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('still fetches through the throttled cache, keeping the image for the session', async () => {
    const fetched: string[] = [];
    vi.stubGlobal('document', {});
    vi.stubGlobal('fetch', async (url: string) => {
      fetched.push(url);
      return new Response('jpg');
    });
    const { index } = await load(cockatriceTree(), { createObjectUrl: () => 'blob:art', revokeObjectUrl: () => {} });
    const ref = { name: 'Plains', set: '10E', num: '365' };
    expect(await imageUrl(index, ref)).toBe('blob:art');
    expect(await imageUrl(index, ref)).toBe('blob:art');
    expect(fetched).toEqual(['https://api.scryfall.com/cards/10e/365?format=image&version=normal']);
  });
});
