import { parseCardDatabase } from '@proxytable/shared';
import { describe, expect, it, vi } from 'vitest';
import type { DirHandleLike, EntryHandle } from '../fs/cockatriceFolder.js';
import { cardsXml, fakeDir, type FakeTree } from '../testing/fakeFs.js';
import { loadIndex } from './cardIndex.js';
import { imageUrl, scryfallImageUrl } from './imageResolver.js';
import { createMemoryStore } from './kvStore.js';
import type { RemoteImageCache } from './scryfallCache.js';

const TUPELO_XML = cardsXml([
  { name: 'Sol Ring', type: 'Artifact', sets: [['Tupelo', '232']] },
  { name: 'Bridge Keeper_ Final Crossing', sets: [['Tupelo', '51']] },
  { name: 'Spacey Card  ', sets: [['Tupelo', '60']] },
  { name: 'Tidy Card', sets: [['Tupelo', '61']] },
  { name: 'Tagged As Maple', sets: [['Maple', '7']] },
  { name: 'No Art Card', sets: [['Tupelo', '99']] },
]);
const ASPEN_XML = cardsXml([{ name: 'Nested Art Card', sets: [['Aspen', '3']] }]);
const REAL_XML = cardsXml([
  { name: 'Sol Ring', type: 'Artifact', sets: [['TRC', '232']] },
  { name: 'Plains', type: 'Basic Land', sets: [['10E', '365'], ['M21', '260']] },
  { name: 'Delver of Secrets', layout: 'transform', sets: [['ISD', '51']] },
  { name: 'Insectile Aberration', layout: 'transform', side: 'back', sets: [['ISD', '51']] },
  { name: 'Padded Real Card', sets: [['LEA', '0017']] },
]);
const TOKENS_XML = cardsXml([{ name: 'Treasure', token: true, sets: [['ACR', '19']] }]);

const JPG = 'jpeg bytes';

function tree(pics: FakeTree = {}): FakeTree {
  return {
    'cards.xml': REAL_XML,
    'tokens.xml': TOKENS_XML,
    customsets: { 'Tupelo.xml': TUPELO_XML, 'Aspen.xml': ASPEN_XML },
    pics: { CUSTOM: pics },
  };
}

const STANDARD_PICS: FakeTree = {
  Tupelo: {
    'Sol Ring.jpg': JPG,
    'Bridge Keeper_ Final Crossing.jpg': JPG,
    'Tidy Card  .jpg': JPG, // the card is "Tidy Card"; this file name carries trailing spaces
    'Spacey Card.png': JPG, // the card is "Spacey Card  "; the file has none
    'Tagged As Maple.jpg': JPG, // set tag says Maple, art sits in Tupelo's folder
  },
  Aspen: { Aspen: { 'Nested Art Card.png': JPG } },
};

interface Harness {
  index: Awaited<ReturnType<typeof loadIndex>>;
  created: Blob[];
  revoked: string[];
}

/** Hooks a test sets after the index is loaded to make reads fail; they throw to simulate an I/O error. */
interface Faults {
  /** Runs before a directory (by name) is listed. */
  listing?: (directory: string) => void;
  /** Runs before a file (by name) is opened. */
  open?: (file: string) => void;
}

/** Wraps a directory so the `faults` hooks run on every listing and file read below it. */
function faulty(dir: DirHandleLike, faults: Faults): DirHandleLike {
  return {
    kind: 'directory',
    name: dir.name,
    async *entries(): AsyncGenerator<[string, EntryHandle]> {
      faults.listing?.(dir.name);
      for await (const [name, entry] of dir.entries()) {
        if (entry.kind === 'directory') {
          yield [name, faulty(entry, faults)];
        } else {
          yield [
            name,
            {
              kind: 'file',
              name: entry.name,
              async getFile() {
                faults.open?.(entry.name);
                return entry.getFile();
              },
            },
          ];
        }
      }
    },
  };
}

const notReadable = (): never => {
  throw new DOMException('The file is locked.', 'NotReadableError');
};

interface HarnessOptions {
  faults?: Faults;
  createObjectUrl?: (blob: Blob) => string;
}

async function harness(
  pics: FakeTree,
  remote: RemoteImageCache | null = null,
  options: HarnessOptions = {},
): Promise<Harness> {
  const created: Blob[] = [];
  const revoked: string[] = [];
  const root = options.faults ? faulty(fakeDir(tree(pics)), options.faults) : fakeDir(tree(pics));
  const index = await loadIndex(root, () => {}, {
    store: createMemoryStore(),
    parser: {
      async parse(file) {
        return parseCardDatabase(await file.text());
      },
      close() {},
    },
    remote,
    createObjectUrl:
      options.createObjectUrl ??
      ((blob) => {
        created.push(blob);
        return `blob:test/${created.length - 1}`;
      }),
    revokeObjectUrl: (url) => {
      revoked.push(url);
    },
  });
  return { index, created, revoked };
}

describe('scryfallImageUrl', () => {
  it('builds the api.scryfall.com image URL from a lowercase set and the collector number', () => {
    expect(scryfallImageUrl('TRC', '232')).toBe('https://api.scryfall.com/cards/trc/232?format=image&version=normal');
  });

  it('drops leading zeros, keeps letters, and can ask for the back face', () => {
    expect(scryfallImageUrl('LEA', '0017')).toBe('https://api.scryfall.com/cards/lea/17?format=image&version=normal');
    expect(scryfallImageUrl('SLD', '1234a', { back: true })).toBe(
      'https://api.scryfall.com/cards/sld/1234a?format=image&version=normal&face=back',
    );
  });
});

describe('imageUrl: real cards', () => {
  it('falls back to the Scryfall URL form when there is no local candidate', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Sol Ring', set: 'TRC', num: '232' })).toBe(
      'https://api.scryfall.com/cards/trc/232?format=image&version=normal',
    );
  });

  it('uses the real printing for a deck entry even though a custom card has the same name and art', async () => {
    const { index } = await harness(STANDARD_PICS);
    const real = await imageUrl(index, { name: 'Sol Ring', set: 'TRC', num: '232' });
    const custom = await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' });
    expect(real).toBe('https://api.scryfall.com/cards/trc/232?format=image&version=normal');
    expect(custom).toBe('blob:test/0');
  });

  it('asks the remote image cache for the Scryfall URL and returns what it gives back', async () => {
    const remote: RemoteImageCache = { resolve: vi.fn(async (url: string) => `blob:cached/${url.length}`), dispose: vi.fn() };
    const { index } = await harness({}, remote);
    const url = await imageUrl(index, { name: 'Plains', set: '10E', num: '365' });
    expect(remote.resolve).toHaveBeenCalledWith('https://api.scryfall.com/cards/10e/365?format=image&version=normal');
    expect(url).toMatch(/^blob:cached\//);
  });

  it('returns null when the remote cache has no image', async () => {
    const remote: RemoteImageCache = { resolve: async () => null, dispose() {} };
    const { index } = await harness({}, remote);
    expect(await imageUrl(index, { name: 'Plains', set: '10E', num: '365' })).toBeNull();
  });

  it('takes the first printing when the deck line has no set or number', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Plains', set: '', num: '' })).toBe(
      'https://api.scryfall.com/cards/10e/365?format=image&version=normal',
    );
  });

  it('strips leading zeros from the collector number', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Padded Real Card', set: 'LEA', num: '0017' })).toBe(
      'https://api.scryfall.com/cards/lea/17?format=image&version=normal',
    );
  });

  it('asks for the back face of a transforming card', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Insectile Aberration', set: 'ISD', num: '51' })).toBe(
      'https://api.scryfall.com/cards/isd/51?format=image&version=normal&face=back',
    );
    expect(await imageUrl(index, { name: 'Delver of Secrets', set: 'ISD', num: '51' })).toBe(
      'https://api.scryfall.com/cards/isd/51?format=image&version=normal',
    );
  });

  it('looks tokens up in Scryfall token sets (t + set code)', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Treasure', set: 'ACR', num: '19' })).toBe(
      'https://api.scryfall.com/cards/tacr/19?format=image&version=normal',
    );
  });

  it('uses the set and number as given for a card this index does not know', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Brand New Card', set: 'ZZZ', num: '12' })).toBe(
      'https://api.scryfall.com/cards/zzz/12?format=image&version=normal',
    );
  });

  it('returns null when there is nothing to look up', async () => {
    const { index } = await harness({});
    expect(await imageUrl(index, { name: 'Brand New Card', set: '', num: '' })).toBeNull();
  });
});

describe('imageUrl: custom cards', () => {
  it('returns an object URL for local art and memoizes it per file', async () => {
    const { index, created } = await harness(STANDARD_PICS);
    const ref = { name: 'Sol Ring', set: 'Tupelo', num: '232' };
    const first = await imageUrl(index, ref);
    const second = await imageUrl(index, ref);
    expect(first).toBe('blob:test/0');
    expect(second).toBe(first);
    expect(created).toHaveLength(1);
    expect(created[0]?.size).toBe(JPG.length);
  });

  it('shares one object URL between refs that resolve to the same file', async () => {
    const { index, created } = await harness(STANDARD_PICS);
    const a = await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' });
    const b = await imageUrl(index, { name: 'Sol Ring', set: '', num: '' });
    expect(b).toBe(a);
    expect(created).toHaveLength(1);
  });

  it('finds art in another folder than the card set (Maple tag, Tupelo folder)', async () => {
    const { index } = await harness(STANDARD_PICS);
    expect(await imageUrl(index, { name: 'Tagged As Maple', set: 'Maple', num: '7' })).toBe('blob:test/0');
  });

  it("tries the card's own folder before the others", async () => {
    const pics: FakeTree = {
      Aspen: { 'Tidy Card.jpg': 'other' },
      Tupelo: { 'Tidy Card.jpg': JPG },
    };
    const { index, created } = await harness(pics);
    await imageUrl(index, { name: 'Tidy Card', set: 'Tupelo', num: '61' });
    expect(created[0]?.size).toBe(JPG.length);
  });

  it("finds Aspen's art one folder deeper, as .png", async () => {
    const { index } = await harness(STANDARD_PICS);
    expect(await imageUrl(index, { name: 'Nested Art Card', set: 'Aspen', num: '3' })).toBe('blob:test/0');
  });

  it('finds art for a name with an illegal character stored with an underscore', async () => {
    const pics: FakeTree = { Tupelo: { 'Colon Card_ Part Two.jpg': JPG, ...STANDARD_PICS.Tupelo as FakeTree } };
    const { index } = await harness(pics);
    // A real-style name with a colon, and the underscored name a card maker writes into the custom sets.
    expect(await imageUrl(index, { name: 'Colon Card: Part Two', set: 'Tupelo', num: '1' })).toBe('blob:test/0');
    expect(await imageUrl(index, { name: 'Bridge Keeper_ Final Crossing', set: 'Tupelo', num: '51' })).toBe('blob:test/1');
    expect(await imageUrl(index, { name: 'Bridge Keeper: Final Crossing', set: 'Tupelo', num: '51' })).toBe('blob:test/1');
  });

  it('matches a trimmed name to a file with trailing spaces, and the reverse', async () => {
    const { index, created } = await harness(STANDARD_PICS);
    // Card "Spacey Card  " (trailing spaces); the file is "Spacey Card.png".
    expect(await imageUrl(index, { name: 'Spacey Card  ', set: 'Tupelo', num: '60' })).toBe('blob:test/0');
    expect(await imageUrl(index, { name: 'Spacey Card', set: 'Tupelo', num: '60' })).toBe('blob:test/0');
    expect(created).toHaveLength(1);
    // Card "Tidy Card" (no spaces); the file is "Tidy Card  .jpg", reached through a deck line that has them.
    expect(await imageUrl(index, { name: 'Tidy Card  ', set: 'Tupelo', num: '61' })).toBe('blob:test/1');
  });

  it('ignores letter case in file and folder names', async () => {
    const pics: FakeTree = { TUPELO: { 'sol ring.JPG': JPG } };
    const { index } = await harness(pics);
    expect(await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' })).toBe('blob:test/0');
  });

  it('never uses Scryfall for a custom card: no art means null and no remote request', async () => {
    const remote: RemoteImageCache = { resolve: vi.fn(async (url: string) => url), dispose: vi.fn() };
    const { index } = await harness(STANDARD_PICS, remote);
    expect(await imageUrl(index, { name: 'No Art Card', set: 'Tupelo', num: '99' })).toBeNull();
    expect(remote.resolve).not.toHaveBeenCalled();
  });

  it('treats a card from a custom set that this index lacks as custom, not as a Scryfall card', async () => {
    const remote: RemoteImageCache = { resolve: vi.fn(async (url: string) => url), dispose: vi.fn() };
    const { index } = await harness(STANDARD_PICS, remote);
    expect(await imageUrl(index, { name: 'Newer Tupelo Card', set: 'Tupelo', num: '300' })).toBeNull();
    expect(remote.resolve).not.toHaveBeenCalled();
  });

  it('returns null, not an error, when the pics folder does not exist', async () => {
    const created: string[] = [];
    const noPics = tree();
    delete noPics.pics;
    const index = await loadIndex(fakeDir(noPics), () => {}, {
      store: createMemoryStore(),
      parser: { async parse(file) { return parseCardDatabase(await file.text()); }, close() {} },
      createObjectUrl: () => {
        created.push('x');
        return 'blob:x';
      },
    });
    expect(await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' })).toBeNull();
    expect(created).toEqual([]);
  });

  it('notices art that appears after a refresh', async () => {
    const pics: FakeTree = { Tupelo: {} };
    const { index } = await harness(pics);
    const ref = { name: 'Tidy Card', set: 'Tupelo', num: '61' };
    expect(await imageUrl(index, ref)).toBeNull();
    (pics.Tupelo as FakeTree)['Tidy Card.jpg'] = JPG;
    expect(await imageUrl(index, ref)).toBeNull(); // remembered miss
    index.images.refresh();
    expect(await imageUrl(index, ref)).toBe('blob:test/0');
  });

  it('revokes every object URL it created, once, on dispose', async () => {
    const { index, revoked } = await harness(STANDARD_PICS);
    const a = await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' });
    const b = await imageUrl(index, { name: 'Nested Art Card', set: 'Aspen', num: '3' });
    await imageUrl(index, { name: 'Sol Ring', set: 'Tupelo', num: '232' });
    index.dispose();
    expect(revoked.sort()).toEqual([a, b].sort());
    index.dispose();
    expect(revoked).toHaveLength(2);
  });
});

describe('imageUrl: read failures fall back to the text face', () => {
  const SOL_RING = { name: 'Sol Ring', set: 'Tupelo', num: '232' };

  it('returns null when listing the art folders fails, and tries again on the next call', async () => {
    const faults: Faults = {};
    const { index } = await harness(STANDARD_PICS, null, { faults });
    let failures = 0;
    faults.listing = () => {
      if (failures++ === 0) notReadable();
    };
    expect(await imageUrl(index, SOL_RING)).toBeNull();
    expect(await imageUrl(index, SOL_RING)).toBe('blob:test/0');
  });

  it('returns null when listing one art folder fails, and tries again on the next call', async () => {
    const faults: Faults = {};
    const { index } = await harness(STANDARD_PICS, null, { faults });
    let failed = false;
    faults.listing = (directory) => {
      if (directory === 'Tupelo' && !failed) {
        failed = true;
        notReadable();
      }
    };
    expect(await imageUrl(index, SOL_RING)).toBeNull();
    expect(failed).toBe(true);
    expect(await imageUrl(index, SOL_RING)).toBe('blob:test/0');
  });

  it('returns null when opening the art file fails, and tries again on the next call', async () => {
    const faults: Faults = {};
    const { index, created } = await harness(STANDARD_PICS, null, { faults });
    let opens = 0;
    faults.open = () => {
      if (opens++ === 0) notReadable();
    };
    expect(await imageUrl(index, SOL_RING)).toBeNull();
    expect(created).toHaveLength(0);
    expect(await imageUrl(index, SOL_RING)).toBe('blob:test/0');
    expect(created).toHaveLength(1);
  });

  it('returns null when making the object URL fails, and tries again on the next call', async () => {
    let calls = 0;
    const { index } = await harness(STANDARD_PICS, null, {
      createObjectUrl: () => {
        if (calls++ === 0) throw new Error('out of memory');
        return 'blob:test/ok';
      },
    });
    expect(await imageUrl(index, SOL_RING)).toBeNull();
    expect(await imageUrl(index, SOL_RING)).toBe('blob:test/ok');
  });

  it('returns null every time, without throwing, when the failure is permanent', async () => {
    const faults: Faults = {};
    const remote: RemoteImageCache = { resolve: vi.fn(async (url: string) => url), dispose: vi.fn() };
    const { index, created } = await harness(STANDARD_PICS, remote, { faults });
    let opens = 0;
    faults.open = () => {
      opens++;
      notReadable();
    };
    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await imageUrl(index, SOL_RING)).toBeNull();
    }
    expect(opens).toBe(3);
    expect(created).toHaveLength(0);
    expect(remote.resolve).not.toHaveBeenCalled();
  });

  it('shares one failed lookup between concurrent callers, then retries', async () => {
    const faults: Faults = {};
    const { index } = await harness(STANDARD_PICS, null, { faults });
    let opens = 0;
    faults.open = () => {
      if (opens++ === 0) notReadable();
    };
    const together = await Promise.all([imageUrl(index, SOL_RING), imageUrl(index, SOL_RING)]);
    expect(together).toEqual([null, null]);
    expect(await imageUrl(index, SOL_RING)).toBe('blob:test/0');
  });

  it('still remembers a true miss: a card with no art is not looked for again', async () => {
    const faults: Faults = {};
    const { index } = await harness(STANDARD_PICS, null, { faults });
    let listings = 0;
    faults.listing = () => {
      listings++;
    };
    const noArt = { name: 'No Art Card', set: 'Tupelo', num: '99' };
    expect(await imageUrl(index, noArt)).toBeNull();
    const afterFirst = listings;
    expect(await imageUrl(index, noArt)).toBeNull();
    expect(listings).toBe(afterFirst);
  });

  it('keeps working for other cards after one lookup failed', async () => {
    const faults: Faults = {};
    const { index } = await harness(STANDARD_PICS, null, { faults });
    let opens = 0;
    faults.open = () => {
      if (opens++ === 0) notReadable();
    };
    expect(await imageUrl(index, SOL_RING)).toBeNull();
    expect(await imageUrl(index, { name: 'Nested Art Card', set: 'Aspen', num: '3' })).toBe('blob:test/0');
  });

  it('hands back the plain Scryfall URL, without throwing, when the remote image cache throws', async () => {
    const remote: RemoteImageCache = {
      resolve: async () => {
        throw new Error('cache storage exploded');
      },
      dispose() {},
    };
    const { index } = await harness({}, remote);
    expect(await imageUrl(index, { name: 'Plains', set: '10E', num: '365' })).toBe(
      'https://api.scryfall.com/cards/10e/365?format=image&version=normal',
    );
  });
});
