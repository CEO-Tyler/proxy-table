import { describe, expect, it } from 'vitest';
import type { DeckEntry } from './deck.js';
import { deckToPlainText, deckToSectionText, looseName, nameBook, normaliseCardName, parseDeckText } from './deckText.js';

const rows = (text: string, normalise?: (n: string) => string) => (parseDeckText(text, normalise)?.entries ?? []).map((e) => [e.zone, e.count, e.name, e.set, e.num]);
const entry = (name: string, extra: Partial<DeckEntry> = {}): DeckEntry => ({ name, set: '', num: '', count: 1, zone: 'main', ...extra });

describe('parseDeckText, as Cockatrice reads a list', () => {
  it('reads counts written several ways, and a bare name as one copy', () => {
    expect(rows('1 Dawn Recruit\n3x Plains\n2X Island\nx4 Forest\n(5) Swamp\nAmber Idol')).toEqual([
      ['main', 1, 'Dawn Recruit', '', ''],
      ['main', 3, 'Plains', '', ''],
      ['main', 2, 'Island', '', ''],
      ['main', 4, 'Forest', '', ''],
      ['main', 5, 'Swamp', '', ''],
      ['main', 1, 'Amber Idol', '', ''],
    ]);
  });

  it('reads the set and collector number after a card, in both layouts, and drops a foil mark', () => {
    expect(rows('1x Dawn Recruit (DMO) 123\n2 Amber Idol (dmo) DMO-45\n1 Copper Warden (DMO) 7 *F*')).toEqual([
      ['main', 1, 'Dawn Recruit', 'DMO', '123'],
      ['main', 2, 'Amber Idol', 'DMO', '45'],
      ['main', 1, 'Copper Warden', 'DMO', '7'],
    ]);
  });

  it('takes the comment lines above the list as the name and comments', () => {
    const parsed = parseDeckText('// Harbor and Hearth\n// built for testing\n// second note\n\n// 2 Maindeck\n// 2 Creature\n2 Dawn Recruit\n\n// 1 Sideboard\nSB: 1 Amber Idol\n');
    expect(parsed?.name).toBe('Harbor and Hearth');
    expect(parsed?.comments).toBe('built for testing\nsecond note');
    expect(parsed?.entries.map((e) => [e.zone, e.count, e.name])).toEqual([['main', 2, 'Dawn Recruit'], ['side', 1, 'Amber Idol']]);
  });

  it('finds the sideboard by SB: marks, else a Sideboard line, else the one blank line', () => {
    expect(rows('2 Plains\nSB: 1 Island\n1 Forest').map((r) => r[0])).toEqual(['main', 'side', 'main']);
    expect(rows('2 Plains\nSideboard\n1 Island\n1 Forest').map((r) => r[0])).toEqual(['main', 'side', 'side']);
    expect(rows('2 Plains\n1 Forest\n\n1 Island').map((r) => r[0])).toEqual(['main', 'main', 'side']);
    // Two blank lines: no telling which block is the sideboard, so there is none.
    expect(rows('2 Plains\n\n1 Forest\n\n1 Island').map((r) => r[0])).toEqual(['main', 'main', 'main']);
  });

  it('skips a leading Deck line and reads tab-separated lists', () => {
    expect(rows('Deck\n2 Plains')).toEqual([['main', 2, 'Plains', '', '']]);
    expect(rows('2\tDawn Recruit\tDemo Set\n3x\tPlains')).toEqual([['main', 2, 'Dawn Recruit', '', ''], ['main', 3, 'Plains', '', '']]);
  });

  it('copes with odd input: CRLF, a byte-order mark, stray spaces, comment and empty lines, zero copies', () => {
    const feff = String.fromCodePoint(0xfeff);
    expect(rows(feff + '  2   Dawn   Recruit  \r\n# a note\r\n\r\n')).toEqual([['main', 2, 'Dawn Recruit', '', '']]);
    expect(rows('0 Plains\n2 Island')).toEqual([['main', 2, 'Island', '', '']]);
    expect(parseDeckText('')).toBeNull();
    expect(parseDeckText('   \n  \n')).toBeNull();
    expect(parseDeckText('// only a comment')?.entries).toEqual([]);
  });

  it('adds up lines for the same card, zone and printing', () => {
    expect(rows('1 Plains\n2 Plains\n1 Plains (DMO) 5')).toEqual([['main', 3, 'Plains', '', ''], ['main', 1, 'Plains', 'DMO', '5']]);
  });

  it('splits by our headings when a list has them (Commander, Deck, Sideboard, Maybeboard, Tokens)', () => {
    const text = 'Commander\n1 Captain Ilsa Vane\n\nDeck\n30 Plains\n1 Dawn Recruit\n\nSideboard:\n1 Amber Idol\n\nMaybeboard\n1 Copper Warden\n\nTokens\n2 Spirit';
    expect(rows(text).map((r) => [r[0], r[1], r[2]])).toEqual([
      ['commander', 1, 'Captain Ilsa Vane'],
      ['main', 30, 'Plains'],
      ['main', 1, 'Dawn Recruit'],
      ['side', 1, 'Amber Idol'],
      ['maybe', 1, 'Copper Warden'],
      ['tokens', 2, 'Spirit'],
    ]);
  });
});

describe('normaliseCardName', () => {
  it('evens out split cards, bracketed notes and odd characters', () => {
    expect(normaliseCardName('Twin Paths/Broken Vow')).toBe('Twin Paths // Broken Vow');
    expect(normaliseCardName('Twin Paths//Broken Vow')).toBe('Twin Paths // Broken Vow');
    expect(normaliseCardName('Dawn Recruit [Ramp]')).toBe('Dawn Recruit');
    expect(normaliseCardName('Moon Hermit (Transform) Night Howler')).toBe('Moon Hermit');
    expect(normaliseCardName('Ilsa’s Æther')).toBe("Ilsa's Aether");
  });
});

describe('deckToPlainText, as Cockatrice copies a deck', () => {
  const deck = {
    name: 'Harbor',
    comments: 'a note\nanother',
    entries: [
      entry('Dawn Recruit', { count: 2, set: 'DMO', num: '12' }),
      entry('Plains', { count: 30 }),
      entry('Amber Idol'),
      entry('Captain Ilsa Vane', { zone: 'commander', set: 'DMO', num: '1' }),
      entry('Copper Warden', { zone: 'side', set: 'DMO', num: '9' }),
    ],
  };
  const types: Record<string, string> = { 'Dawn Recruit': 'Creature', Plains: 'Land', 'Amber Idol': 'Artifact', 'Captain Ilsa Vane': 'Creature', 'Copper Warden': 'Creature' };
  const mainTypeOf = (name: string): string | undefined => types[name];

  it('annotated: name, comments, a count per zone and type, SB: before sideboard cards', () => {
    expect(deckToPlainText(deck, { addComments: true, addSetNameAndNumber: true, mainTypeOf })).toBe(
      [
        '// Harbor', '', '// a note', '// another', '',
        '// 33 Maindeck',
        '// 1 Artifact', '1 Amber Idol', '',
        '// 2 Creature', '2 Dawn Recruit (DMO) 12', '',
        '// 30 Land', '30 Plains', '',
        '// 1 Commander',
        '// 1 Creature', '1 Captain Ilsa Vane (DMO) 1', '',
        '',
        '// 1 Sideboard',
        '// 1 Creature', 'SB: 1 Copper Warden (DMO) 9', '',
        '', '',
      ].join('\n'),
    );
  });

  it('not annotated, no set info: bare lines, a blank line between the zones', () => {
    expect(deckToPlainText(deck, { addComments: false, addSetNameAndNumber: false, mainTypeOf })).toBe('1 Amber Idol\n2 Dawn Recruit\n30 Plains\n1 Captain Ilsa Vane\n\n1 Copper Warden\n\n');
  });

  it('is read back by parseDeckText', () => {
    const text = deckToPlainText(deck, { addComments: true, addSetNameAndNumber: true, mainTypeOf });
    const parsed = parseDeckText(text);
    expect(parsed?.name).toBe('Harbor');
    expect(parsed?.entries.map((e) => [e.zone, e.count, e.name, e.set, e.num])).toEqual([
      ['main', 1, 'Amber Idol', '', ''],
      ['main', 2, 'Dawn Recruit', 'DMO', '12'],
      ['main', 30, 'Plains', '', ''],
      ['main', 1, 'Captain Ilsa Vane', 'DMO', '1'],
      ['side', 1, 'Copper Warden', 'DMO', '9'],
    ]);
  });

  it('section text keeps the commander apart and reads back the same', () => {
    const text = deckToSectionText(deck, { addSetNameAndNumber: true });
    expect(text.startsWith('Commander\n1 Captain Ilsa Vane (DMO) 1\n\nDeck\n2 Dawn Recruit (DMO) 12\n')).toBe(true);
    expect(parseDeckText(text)?.entries.map((e) => [e.zone, e.name])).toEqual([
      ['commander', 'Captain Ilsa Vane'], ['main', 'Dawn Recruit'], ['main', 'Plains'], ['main', 'Amber Idol'], ['side', 'Copper Warden'],
    ]);
  });
});

describe('nameBook', () => {
  const book = nameBook(['Dawn Recruit', 'Beacon Keeper_ Last Light  ', 'Twin Paths // Broken Vow', 'Stormcrown Titan', 'Old Rootmother', 'Plains']);

  it('finds a card by a loosely written name', () => {
    expect(book.find('dawn recruit')).toBe('Dawn Recruit');
    expect(book.find('Beacon Keeper: Last Light')).toBe('Beacon Keeper_ Last Light  ');
    expect(book.find('Twin Paths')).toBe('Twin Paths // Broken Vow');
    expect(book.find('twin paths / broken vow')).toBe('Twin Paths // Broken Vow');
    expect(book.find('Nothing Like It')).toBeUndefined();
  });

  it('suggests close names for a misspelled one, best first', () => {
    expect(book.suggest('Stormcrwn Titen')[0]).toBe('Stormcrown Titan');
    expect(book.suggest('Rootmother')).toEqual(['Old Rootmother']);
    expect(book.suggest('Dawn')).toEqual(['Dawn Recruit']);
    expect(book.suggest('Zzzzzzzzzzzz')).toEqual([]);
  });

  it('looseName ignores case, accents and punctuation', () => {
    expect(looseName('  Séance_ of  the Tide! ')).toBe('seance of the tide');
  });
});
