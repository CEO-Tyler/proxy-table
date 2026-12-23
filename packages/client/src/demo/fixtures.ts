// Dev server only (`?fixtures`): a card index of invented cards with two decks, so that two browser
// tabs can play each other through the real lobby and game server without a Cockatrice folder.
import type { DeckList, DeckZone } from '@proxytable/shared';
import { DeckLoadError, withMyDecks, type CardIndex } from '../data/cardIndex.js';
import { Overrides } from '../ui/overrides.js';
import { demoIndex, MISSING_CARD } from './demoCards.js';

type Line = [name: string, count: number, zone?: DeckZone];

const deck = (name: string, lines: Line[]): DeckList => ({
  name,
  format: 'commander',
  entries: lines.map(([card, count, zone = 'main']) => ({ name: card, set: 'DMO', num: '', count, zone })),
});

export const FIXTURE_DECKS: Readonly<Record<string, DeckList>> = {
  'Rowan Soldiers.cod': deck('Rowan Soldiers', [
    ['Plains', 18],
    ['Island', 17],
    ['Dawn Recruit', 8],
    ['Tidecaller Adept', 6],
    ['Beacon Keeper', 4],
    ['Amber Idol', 4],
    ['Copper Warden', 3],
    [MISSING_CARD, 2],
    ['Captain Ilsa Vane', 1, 'commander'],
  ]),
  'Birch Roots.cod': deck('Birch Roots', [
    ['Forest', 18],
    ['Swamp', 17],
    ['Grave Whisperer', 10],
    ['Gloom Tithe', 6],
    ['Stormcrown Titan', 4],
    ['Ember Volley', 4],
    ['Amber Idol', 4],
    ['Old Rootmother', 1, 'commander'],
  ]),
};

export function fixtureIndex(): CardIndex {
  return {
    ...demoIndex(),
    listDecks: async () => Object.entries(FIXTURE_DECKS).map(([file, list]) => ({ file, name: list.name })),
    loadDeck: async (file) => {
      const list = FIXTURE_DECKS[file];
      if (!list) throw new DeckLoadError(`No fixture deck called "${file}".`);
      return list;
    },
  };
}

export function fixtureServices(root: HTMLElement) {
  // With the decks built in the deck editor, as a real folder's index has them.
  return { root, index: withMyDecks(fixtureIndex()), overrides: new Overrides(null) };
}
