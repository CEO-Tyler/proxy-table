// The database rows: every card once, the columns' sort orders, and searching in an order.
import { describe, expect, it } from 'vitest';
import { indexCard } from '../../testing/tableKit.js';
import { CardDb, DB_COLUMNS, compareNumerically, comparePt, preferredRef, type DbColumn } from './cardDb.js';
import { CARDS, cardNamed, testIndex } from './testKit.js';

const db = new CardDb(testIndex());
const names = (column: DbColumn, descending = false, accept: ((n: string) => boolean) | null = null): string[] =>
  db.search(accept ? (c) => accept(c.name) : null, { column, descending }).map((c) => c.name);
const creatures = (n: string): boolean => (cardNamed(n).pt ?? '') !== '';

describe('CardDb', () => {
  it('has Cockatrice\'s columns in its order', () => {
    expect([...DB_COLUMNS]).toEqual(['Name', 'Sets', 'Mana cost', 'P/T', 'Card type', 'Color(s)']);
  });

  it('holds every card once, also one shadowed by a custom card of the same name', () => {
    const real = indexCard('Plains', 'Basic Land — Plains', '', '', { printings: [{ set: 'OLD', num: '1' }] });
    const index = testIndex();
    (index.bySetNum as Map<string, typeof real>).set('OLD/1', real);
    const withShadow = new CardDb(index);
    expect(withShadow.cards.length).toBe(CARDS.length + 1);
    expect(withShadow.cards.filter((c) => c.name === 'Plains').length).toBe(2);
    expect(db.cards.length).toBe(CARDS.length);
  });

  it('sorts names with numbers by value, ignoring case', () => {
    const all = names('Name');
    expect(all.slice(0, 5)).toEqual(['Amber Idol', 'Captain Ilsa Vane', 'Copper Warden 2', 'Copper Warden 10', 'Dawn Recruit']);
    expect(names('Name', true)[0]).toBe('Twin Paths // Broken Vow');
  });

  it('sorts mana cost by mana value first', () => {
    const order = names('Mana cost', false, (n) => !/Plains|Island|Forest|Gate|Spirit|Howler/.test(n));
    expect(order.slice(0, 5)).toEqual(['Dawn Recruit', "Ilsa's Banner", 'Moon Hermit', 'Ember Volley', 'Amber Idol']);
    expect(order.slice(-3)).toEqual(['Twin Paths // Broken Vow', 'Stormcrown Titan', 'Copper Warden 10']);
  });

  it('sorts P/T by power, then toughness, as numbers', () => {
    expect(names('P/T', false, creatures)).toEqual(['Spirit', 'Dawn Recruit', 'Moon Hermit', 'Tidecaller Adept', 'Captain Ilsa Vane', 'Copper Warden 2', 'Night Howler', 'Old Rootmother', 'Stormcrown Titan', 'Copper Warden 10']);
    expect(names('P/T', true, creatures)[0]).toBe('Copper Warden 10');
  });

  it('sorts by type, colours and sets, equal values staying in name order', () => {
    expect(names('Card type').slice(0, 3)).toEqual(['Amber Idol', 'Copper Warden 2', 'Copper Warden 10']);
    expect(names('Color(s)', false, (n) => /Volley|Titan|Tithe/.test(n))).toEqual(['Gloom Tithe', 'Ember Volley', 'Stormcrown Titan']);
    expect(names('Sets', false, (n) => /Gate|Rootmother|Adept|Dawn/.test(n))).toEqual(['Old Rootmother', 'Tidecaller Adept', 'Dawn Recruit', 'Harbor Gate']);
  });

  it('gives each row what the columns and filters need', () => {
    const row = db.rowOf(cardNamed('Tidecaller Adept'));
    expect([row?.sets, row?.colors, row?.cmc, row?.mainTypes, row?.subTypes]).toEqual(['DM2, DMO', 'U', 3, 'Creature', 'Merfolk Wizard']);
    expect(db.rowOf(cardNamed('Amber Idol'))?.subTypes).toBe('');
  });

  it('counts main types, subtypes and sets', () => {
    expect(Object.fromEntries(db.mainTypeCounts())).toMatchObject({ Creature: 10, Land: 4, Legendary: 3, Basic: 3 });
    expect(Object.fromEntries(db.subTypeCounts())).toMatchObject({ Soldier: 2, Human: 3, Golem: 2 });
    expect(Object.fromEntries(db.setCounts())).toMatchObject({ HOME: 1, DM2: 2 });
  });

  it('adds a card with its first printing', () => {
    expect(preferredRef(cardNamed('Tidecaller Adept'))).toEqual({ name: 'Tidecaller Adept', set: 'DMO', num: '16' });
    expect(preferredRef(indexCard('Bare', 'Instant', '', '', { printings: [] }))).toEqual({ name: 'Bare', set: '', num: '' });
  });
});

describe('P/T comparison', () => {
  it('compares numbers by value and puts numbers before text', () => {
    expect(compareNumerically('2', '10')).toBeLessThan(0);
    expect(compareNumerically('1+*', '2')).toBeLessThan(0);
    expect(compareNumerically('3', '*')).toBeLessThan(0);
    expect(compareNumerically('*', '*')).toBe(0);
    expect(comparePt('2/3', '2/10')).toBeLessThan(0);
    expect(comparePt('10/1', '9/9')).toBeGreaterThan(0);
    expect(comparePt('', '1/1')).toBeLessThan(0);
  });
});
