// Grouping the deck list, the counts per group, and the order inside a group.
import type { DeckEntry } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { GROUP_BYS, groupDeck, groupName, type GroupBy, type SortKey } from './deckGroups.js';
import { CARDS, cardNamed } from './testKit.js';

const e = (name: string, count = 1, zone: DeckEntry['zone'] = 'main', extra: Partial<DeckEntry> = {}): DeckEntry => ({ name, set: '', num: '', count, zone, ...extra });
const find = (entry: DeckEntry) => CARDS.find((c) => c.name === entry.name);
const DECK: DeckEntry[] = [
  e('Plains', 12), e('Island', 10), e('Harbor Gate'),
  e('Tidecaller Adept', 2), e('Dawn Recruit', 3), e('Stormcrown Titan'), e('Copper Warden 2'),
  e('Ember Volley', 2), e('Gloom Tithe'), e('Amber Idol'), e("Ilsa's Banner"), e('Mirror Sage'), e('Lost Relic of Aoten'),
  e('Captain Ilsa Vane', 1, 'commander', { customZone: 'Commander' }),
  e('Amber Idol', 2, 'side'), e('Twin Paths // Broken Vow', 1, 'maybe'), e('Spirit', 3, 'tokens'),
];
const shape = (by: GroupBy, sort: SortKey[] = ['Name']) =>
  groupDeck(DECK, find, by, sort).map((s) => [s.title, s.count, s.groups.map((g) => g.name + '=' + g.count)]);

describe('groupDeck', () => {
  it('offers Cockatrice\'s three groupings', () => {
    expect([...GROUP_BYS]).toEqual(['Main Type', 'Mana Cost', 'Colors']);
  });

  it('groups by main type in name order, with a count of copies per zone and group', () => {
    expect(shape('Main Type')).toEqual([
      ['Maindeck', 38, ['Artifact=1', 'Creature=7', 'Enchantment=1', 'Instant=2', 'Land=23', 'Planeswalker=1', 'Sorcery=1', 'unknown=1']],
      ['Commander', 1, ['=1']],
      ['Sideboard', 2, ['Artifact=2']],
      ['Maybeboard', 1, ['Sorcery=1']],
      ['Tokens', 3, ['Creature=3']],
    ]);
  });

  it('groups by mana value in number order', () => {
    expect(shape('Mana Cost')[0]).toEqual(['Maindeck', 38, ['0=23', 'unknown=1', '1=4', '2=3', '3=3', '4=2', '7=1']]);
  });

  it('groups by colours, colourless by name', () => {
    expect(shape('Colors')[0]).toEqual(['Maindeck', 38, ['B=1', 'Colorless=25', 'R=3', 'U=2', 'UB=1', 'W=4', 'unknown=1']]);
  });

  it('sorts inside a group by name, or by mana value then name', () => {
    const creatures = (sort: SortKey[]): string[] => groupDeck(DECK, find, 'Main Type', sort)[0]!.groups.find((g) => g.name === 'Creature')!.rows.map((r) => r.entry.name);
    expect(creatures(['Name'])).toEqual(['Copper Warden 2', 'Dawn Recruit', 'Stormcrown Titan', 'Tidecaller Adept']);
    expect(creatures(['Mana Cost', 'Name'])).toEqual(['Dawn Recruit', 'Tidecaller Adept', 'Copper Warden 2', 'Stormcrown Titan']);
    expect(creatures(['Colors', 'Mana Cost', 'Name', 'Main Type'])).toEqual(['Copper Warden 2', 'Stormcrown Titan', 'Tidecaller Adept', 'Dawn Recruit']);
  });

  it('leaves out empty zones and rows with no copies', () => {
    expect(groupDeck([e('Plains', 0), e('Island', 1, 'side')], find, 'Main Type').map((s) => s.title)).toEqual(['Sideboard']);
    expect(groupDeck([], find, 'Main Type')).toEqual([]);
  });

  it('names the group of a card', () => {
    expect(groupName(cardNamed('Copper Warden 2'), 'Main Type')).toBe('Creature');
    expect(groupName(cardNamed('Captain Ilsa Vane'), 'Colors')).toBe('WU');
    expect(groupName(undefined, 'Mana Cost')).toBe('unknown');
  });
});
