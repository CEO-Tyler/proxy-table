// Reading a deck from a file or pasted text, matching its names to the card database, and writing
// the deck out as text or as a .cod.
import { parseCod } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { emptyDeck, storedToDeckList, type StoredDeck } from '../../data/myDecks.js';
import { TEXT_FORMATS, bookOf, deckAsCod, deckAsText, matchCards, nameFromFile, readDeckText } from './importDeck.js';
import { CARDS, testIndex } from './testKit.js';

const index = testIndex();
const book = bookOf(index);

describe('readDeckText', () => {
  it('reads a pasted list with sections', () => {
    const deck = readDeckText('Commander\n1 Captain Ilsa Vane\n\nDeck\n1 Dawn Recruit\n1x Tidecaller Adept (DMO) 16\n30 Plains\n\nSideboard\n2 Amber Idol');
    expect(deck?.format).toBe('commander');
    expect(deck?.entries.map((e) => [e.zone, e.count, e.name, e.set, e.num, e.customZone])).toEqual([
      ['commander', 1, 'Captain Ilsa Vane', '', '', 'Commander'],
      ['main', 1, 'Dawn Recruit', '', '', undefined],
      ['main', 1, 'Tidecaller Adept', 'DMO', '16', undefined],
      ['main', 30, 'Plains', '', '', undefined],
      ['side', 2, 'Amber Idol', '', '', undefined],
    ]);
  });

  it('reads a .cod by its content, and takes the file name for a deck without one', () => {
    const cod = '<?xml version="1.0"?><cockatrice_deck version="1"><deckname></deckname><zone name="main"><card number="2" name="Plains"/></zone></cockatrice_deck>';
    expect(readDeckText(cod, nameFromFile('My Harbor.cod'))).toMatchObject({ name: 'My Harbor', entries: [{ name: 'Plains', count: 2, zone: 'main' }] });
    expect(readDeckText('// Named\n\n1 Plains', 'file')?.name).toBe('Named');
    expect(readDeckText('1 Plains', 'file')?.name).toBe('file');
  });

  it('gives nothing for text with no deck in it', () => {
    expect(readDeckText('')).toBeNull();
    expect(readDeckText('// just a note')).toBeNull();
    expect(readDeckText('<cockatrice_deck version="1"><zone')).toBeNull();
  });
});

describe('matchCards', () => {
  it('takes the database spelling for loosely written names and merges what becomes the same row', () => {
    const list = readDeckText('2 dawn recruit\n1 Dawn  Recruit\n1 TWIN PATHS\n1 Ilsa’s Banner')!;
    const { deck, unmatched } = matchCards(list, index, book);
    expect(unmatched).toEqual([]);
    expect(deck.entries.map((e) => [e.count, e.name])).toEqual([[3, 'Dawn Recruit'], [1, 'Twin Paths // Broken Vow'], [1, "Ilsa's Banner"]]);
  });

  it('reports a name it cannot match with close suggestions, and keeps the card in the deck', () => {
    const list = readDeckText('1 Stormcrwn Titan\n1 Utterly Unknown Thing\n1 Plains')!;
    const { deck, unmatched } = matchCards(list, index, book);
    expect(deck.entries.map((e) => e.name)).toEqual(['Stormcrwn Titan', 'Utterly Unknown Thing', 'Plains']);
    expect(unmatched.map((u) => [u.entry.name, u.suggestions[0]])).toEqual([['Stormcrwn Titan', 'Stormcrown Titan'], ['Utterly Unknown Thing', undefined]]);
  });

  it('finds a card by its printing when the name differs', () => {
    const { deck, unmatched } = matchCards({ name: '', format: '', entries: [{ name: 'Harbour Gate', set: 'HOME', num: '3', count: 1, zone: 'main' }] }, index, book);
    expect(unmatched).toEqual([]);
    expect(deck.entries[0]?.name).toBe('Harbor Gate');
  });
});

describe('writing a deck out', () => {
  const deck: StoredDeck = {
    ...emptyDeck('Harbor & Hearth', 0),
    comments: 'two\nlines',
    bannerCard: 'Captain Ilsa Vane',
    tags: ['Budget'],
    entries: [
      { name: 'Captain Ilsa Vane', set: 'DMO', num: '1', count: 1, zone: 'commander', customZone: 'Commander' },
      { name: 'Dawn Recruit', set: 'DMO', num: '12', count: 2, zone: 'main' },
      { name: 'Plains', set: '', num: '', count: 30, zone: 'main' },
      { name: 'Amber Idol', set: 'DMO', num: '10', count: 1, zone: 'side' },
      { name: 'Mirror Sage', set: '', num: '', count: 1, zone: 'maybe' },
    ],
  };
  const mainTypeOf = (name: string): string | undefined => CARDS.find((c) => c.name === name)?.mainType;

  it('the .cod reads back as the same deck, commander, banner card, comments, tags, sideboard, maybeboard and printings included', () => {
    const back = parseCod(deckAsCod(deck));
    expect(back.name).toBe('Harbor & Hearth');
    expect(back.bannerCard).toBe('Captain Ilsa Vane');
    expect(back.comments).toBe('two\nlines');
    expect(back.tags).toEqual(['Budget']);
    expect(back.entries.map((e) => [e.zone, e.count, e.name, e.set, e.num])).toEqual([
      ['main', 2, 'Dawn Recruit', 'DMO', '12'],
      ['main', 30, 'Plains', '', ''],
      ['commander', 1, 'Captain Ilsa Vane', 'DMO', '1'],
      ['side', 1, 'Amber Idol', 'DMO', '10'],
      ['maybe', 1, 'Mirror Sage', '', ''],
    ]);
    expect(parseCod(deckAsCod({ ...deck, entries: back.entries }))).toEqual(back);
    expect(storedToDeckList(deck).entries).toEqual(deck.entries);
  });

  it('the four clipboard formats of Cockatrice, and ours with sections', () => {
    expect([...TEXT_FORMATS]).toEqual(['Annotated', 'Annotated (No set info)', 'Not Annotated', 'Not Annotated (No set info)', 'With sections (Commander, Deck, Sideboard)']);
    const annotated = deckAsText(deck, 'Annotated', mainTypeOf);
    expect(annotated.startsWith('// Harbor & Hearth\n\n// two\n// lines\n\n// 32 Maindeck\n// 2 Creature\n2 Dawn Recruit (DMO) 12\n\n// 30 Land\n30 Plains\n\n// 1 Commander\n')).toBe(true);
    expect(annotated).toContain('SB: 1 Amber Idol (DMO) 10');
    expect(deckAsText(deck, 'Annotated (No set info)', mainTypeOf)).toContain('\n2 Dawn Recruit\n');
    const bare = deckAsText(deck, 'Not Annotated (No set info)', mainTypeOf);
    expect(bare).not.toContain('//');
    expect(bare).not.toContain('SB:');
    expect(bare).toContain('30 Plains\n');
    expect(deckAsText(deck, 'Not Annotated', mainTypeOf)).toContain('1 Captain Ilsa Vane (DMO) 1');
    const sections = deckAsText(deck, 'With sections (Commander, Deck, Sideboard)', mainTypeOf);
    expect(sections.startsWith('Commander\n1 Captain Ilsa Vane (DMO) 1\n\nDeck\n')).toBe(true);
    // What we write, we read: zones and counts survive.
    expect(readDeckText(sections)?.entries.map((e) => [e.zone, e.count, e.name])).toEqual([
      ['commander', 1, 'Captain Ilsa Vane'], ['main', 2, 'Dawn Recruit'], ['main', 30, 'Plains'], ['side', 1, 'Amber Idol'], ['maybe', 1, 'Mirror Sage'],
    ]);
  });
});
