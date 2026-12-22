// My decks: the decks built in the deck editor, kept in the browser's key-value store.
import type { DeckList } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { withMyDecks, type CardIndex } from './cardIndex.js';
import { createMemoryStore } from './kvStore.js';
import { createMyDecks, deckListToStored, emptyDeck, freeName, infoOf, myDeckFile, myDeckId, newDeckId, storedToDeckList, type StoredDeck } from './myDecks.js';

const deck = (name: string, at: number): StoredDeck => ({
  ...emptyDeck(name, at),
  entries: [
    { name: 'Captain Ilsa Vane', set: 'DMO', num: '1', count: 1, zone: 'commander', customZone: 'Commander' },
    { name: 'Plains', set: '', num: '', count: 30, zone: 'main' },
    { name: 'Amber Idol', set: 'DMO', num: '40', count: 2, zone: 'side' },
    { name: 'Copper Warden', set: '', num: '', count: 1, zone: 'maybe' },
  ],
});

describe('My decks storage', () => {
  it('saves a deck and reads it back', async () => {
    const decks = createMyDecks(createMemoryStore());
    const d = deck('Harbor', 10);
    await decks.save(d);
    expect(await decks.load(d.id)).toEqual(d);
    expect(await decks.load('nope')).toBeUndefined();
  });

  it('lists the decks, newest change first, with the played cards and the commanders', async () => {
    const decks = createMyDecks(createMemoryStore());
    const a = deck('Older', 10);
    const b = { ...deck('Newer', 20), entries: [] };
    await decks.save(a);
    await decks.save(b);
    expect(await decks.list()).toEqual([
      { id: b.id, name: 'Newer', updatedAt: 20, cards: 0, commanders: [] },
      { id: a.id, name: 'Older', updatedAt: 10, cards: 31, commanders: ['Captain Ilsa Vane'] },
    ]);
  });

  it('saving a deck again replaces it in the list', async () => {
    const decks = createMyDecks(createMemoryStore());
    const d = deck('Harbor', 10);
    await decks.save(d);
    await decks.save({ ...d, name: 'Harbor II', updatedAt: 30 });
    expect((await decks.list()).map((x) => [x.name, x.updatedAt])).toEqual([['Harbor II', 30]]);
  });

  it('keeps every deck when several are saved at once', async () => {
    const decks = createMyDecks(createMemoryStore());
    await Promise.all([1, 2, 3, 4, 5].map((n) => decks.save(deck('Deck ' + n, n))));
    expect((await decks.list()).length).toBe(5);
  });

  it('renames', async () => {
    const decks = createMyDecks(createMemoryStore(), () => 99);
    const d = deck('Harbor', 10);
    await decks.save(d);
    const renamed = await decks.rename(d.id, '  Hearth ');
    expect(renamed?.name).toBe('Hearth');
    expect(await decks.list()).toEqual([{ ...infoOf(d), name: 'Hearth', updatedAt: 99 }]);
    expect(await decks.rename('nope', 'x')).toBeUndefined();
  });

  it('duplicates under a free name with a new id, leaving the original', async () => {
    const decks = createMyDecks(createMemoryStore(), () => 50);
    const d = deck('Harbor', 10);
    await decks.save(d);
    const copy = await decks.duplicate(d.id);
    const again = await decks.duplicate(d.id);
    expect(copy?.name).toBe('Harbor copy');
    expect(again?.name).toBe('Harbor copy (2)');
    expect(copy?.id).not.toBe(d.id);
    expect(copy?.entries).toEqual(d.entries);
    expect(copy?.entries).not.toBe(d.entries);
    expect((await decks.list()).length).toBe(3);
  });

  it('deletes', async () => {
    const decks = createMyDecks(createMemoryStore());
    const a = deck('A', 1);
    const b = deck('B', 2);
    await decks.save(a);
    await decks.save(b);
    await decks.remove(a.id);
    expect((await decks.list()).map((x) => x.name)).toEqual(['B']);
    expect(await decks.load(a.id)).toBeUndefined();
  });

  it('survives a list that was damaged', async () => {
    const store = createMemoryStore();
    await store.set('mydecks:index', 'not a list');
    expect(await createMyDecks(store).list()).toEqual([]);
  });
});

describe('deck conversions', () => {
  it('a stored deck is a deck list with only what it has', () => {
    const d = { ...deck('Harbor', 1), bannerCard: 'Captain Ilsa Vane', comments: 'note', tags: ['Budget'] };
    expect(storedToDeckList(d)).toEqual({ name: 'Harbor', format: 'commander', entries: d.entries, bannerCard: 'Captain Ilsa Vane', comments: 'note', tags: ['Budget'] });
    expect(storedToDeckList(deck('Bare', 1))).toEqual({ name: 'Bare', format: 'commander', entries: deck('Bare', 1).entries });
  });

  it('a deck list becomes a stored deck, without empty rows', () => {
    const list: DeckList = { name: 'From folder', format: '', comments: 'c', entries: [{ name: 'Plains', set: '', num: '', count: 3, zone: 'main' }, { name: ' ', set: '', num: '', count: 1, zone: 'main' }, { name: 'Zero', set: '', num: '', count: 0, zone: 'main' }] };
    const stored = deckListToStored(list, { now: 7, copiedFrom: 'From folder.cod' });
    expect([stored.name, stored.comments, stored.createdAt, stored.copiedFrom]).toEqual(['From folder', 'c', 7, 'From folder.cod']);
    expect(stored.entries.map((e) => e.name)).toEqual(['Plains']);
  });

  it('finds a free name', () => {
    expect(freeName('Harbor', [])).toBe('Harbor');
    expect(freeName('Harbor', ['harbor ', 'Harbor (2)'])).toBe('Harbor (3)');
    expect(freeName('  ', [])).toBe('Untitled deck');
  });

  it('makes ids that differ and file names that are told from folder files', () => {
    expect(newDeckId()).not.toBe(newDeckId());
    expect(myDeckId(myDeckFile('abc'))).toBe('abc');
    expect(myDeckId('Soldiers.cod')).toBeNull();
  });
});

describe('withMyDecks', () => {
  const folderDeck: DeckList = { name: 'Soldiers', format: '', entries: [{ name: 'Plains', set: '', num: '', count: 3, zone: 'main' }] };
  const base = (): CardIndex => ({ byName: new Map(), listDecks: async () => [{ file: 'Soldiers.cod', name: 'Soldiers' }], loadDeck: async () => folderDeck }) as unknown as CardIndex;

  it('lists My decks before the folder decks, marked, and reads both', async () => {
    const store = createMemoryStore();
    const d = deck('Harbor', 10);
    await createMyDecks(store).save(d);
    const index = withMyDecks(base(), store);
    expect(await index.listDecks()).toEqual([{ file: myDeckFile(d.id), name: 'Harbor', source: 'mine' }, { file: 'Soldiers.cod', name: 'Soldiers' }]);
    expect(await index.loadDeck('Soldiers.cod')).toBe(folderDeck);
    expect(await index.loadDeck(myDeckFile(d.id))).toEqual({ name: 'Harbor', format: 'commander', entries: d.entries });
  });

  it('sees a deck saved after the index was made, and says when one is gone', async () => {
    const store = createMemoryStore();
    const index = withMyDecks(base(), store);
    expect((await index.listDecks()).length).toBe(1);
    const d = deck('', 10);
    await createMyDecks(store).save(d);
    expect((await index.listDecks())[0]).toEqual({ file: myDeckFile(d.id), name: 'Untitled deck', source: 'mine' });
    await expect(index.loadDeck(myDeckFile('gone'))).rejects.toThrow('no longer among My decks');
  });

  it('wrapping twice lists each deck once', async () => {
    const store = createMemoryStore();
    await createMyDecks(store).save(deck('Harbor', 10));
    const once = withMyDecks(base(), store);
    expect(withMyDecks(once, store)).toBe(once);
  });
});
