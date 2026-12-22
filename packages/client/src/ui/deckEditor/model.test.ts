// Deck operations, the commander slots and the undo history.
import { describe, expect, it } from 'vitest';
import { emptyDeck, type StoredDeck } from '../../data/myDecks.js';
import {
  COMMANDER, DeckHistory, MAIN, MAYBE, SIDE, addCard, addCommander, changeCount, commandersOf, copiesOf, decrementCard, entryKey, moveEntry, removeEntry,
  setBannerCard, setComments, setCommander, setCount, setFormat, setName, setPrinting, setTags, swapEntry, zoneCount, zoneLabel, type Change,
} from './model.js';

const card = (name: string, set = 'DMO', num = '1') => ({ name, set, num });
const must = (change: Change | null): Change => {
  if (!change) throw new Error('expected a change');
  return change;
};
const rows = (deck: StoredDeck): string[] => deck.entries.map((e) => e.zone + ':' + e.count + ' ' + e.name);
const build = (...steps: ((deck: StoredDeck) => Change | null)[]): StoredDeck => steps.reduce((deck, step) => must(step(deck)).deck, emptyDeck('Test', 0));
const keyOf = (deck: StoredDeck, name: string, zone = 'main'): string => {
  const entry = deck.entries.find((e) => e.name === name && e.zone === zone);
  if (!entry) throw new Error('no row ' + name);
  return entryKey(entry);
};

describe('adding and removing', () => {
  it('adds a card, then counts up the same row', () => {
    const first = must(addCard(emptyDeck('', 0), card('Dawn Recruit'), MAIN));
    expect(first.reason).toBe('Added (main): Dawn Recruit (DMO) 1');
    const second = must(addCard(first.deck, card('Dawn Recruit'), MAIN));
    expect(rows(second.deck)).toEqual(['main:2 Dawn Recruit']);
    expect(second.focus).toBe(keyOf(second.deck, 'Dawn Recruit'));
  });

  it('keeps zones and printings apart', () => {
    const deck = build(
      (d) => addCard(d, card('Plains', 'DMO', '5'), MAIN),
      (d) => addCard(d, card('Plains', 'DM2', '9'), MAIN),
      (d) => addCard(d, card('Plains', 'DMO', '5'), SIDE),
      (d) => addCard(d, card('Plains', 'DMO', '5'), MAYBE, 3),
    );
    expect(deck.entries.map((e) => [e.zone, e.set, e.count])).toEqual([['main', 'DMO', 1], ['main', 'DM2', 1], ['side', 'DMO', 1], ['maybe', 'DMO', 3]]);
  });

  it('a row without a printing takes the printing it is added with', () => {
    const start: StoredDeck = { ...emptyDeck('', 0), entries: [{ name: 'Plains', set: '', num: '', count: 2, zone: 'main' }] };
    expect(must(addCard(start, card('Plains', 'DMO', '5'), MAIN)).deck.entries).toEqual([{ name: 'Plains', set: 'DMO', num: '5', count: 3, zone: 'main' }]);
  });

  it('a token always goes to the tokens zone', () => {
    const change = must(addCard(emptyDeck('', 0), { ...card('Spirit'), isToken: true }, SIDE));
    expect(rows(change.deck)).toEqual(['tokens:1 Spirit']);
    expect(change.reason).toBe('Added (tokens): Spirit (DMO) 1');
  });

  it('increments and decrements; the row goes at zero', () => {
    let deck = build((d) => addCard(d, card('Dawn Recruit'), MAIN, 2));
    const key = keyOf(deck, 'Dawn Recruit');
    const up = must(changeCount(deck, key, 1));
    expect(up.reason).toBe('Added 1 × "Dawn Recruit" (DMO 1)');
    deck = must(changeCount(up.deck, key, -1)).deck;
    deck = must(changeCount(deck, key, -1)).deck;
    const gone = must(changeCount(deck, key, -1));
    expect(gone.deck.entries).toEqual([]);
    expect(gone.focus).toBeUndefined();
    expect(changeCount(gone.deck, key, 1)).toBeNull();
  });

  it('sets a typed count, within reason', () => {
    const deck = build((d) => addCard(d, card('Plains'), MAIN));
    const key = keyOf(deck, 'Plains');
    expect(rows(must(setCount(deck, key, 30)).deck)).toEqual(['main:30 Plains']);
    expect(must(setCount(deck, key, 0)).deck.entries).toEqual([]);
    expect(rows(must(setCount(deck, key, 5000)).deck)).toEqual(['main:999 Plains']);
    expect(setCount(deck, key, 1)).toBeNull();
    expect(setCount(deck, key, Number.NaN)).toBeNull();
  });

  it('decrements from the database by card and zone', () => {
    const deck = build((d) => addCard(d, card('Dawn Recruit'), SIDE, 2));
    expect(decrementCard(deck, card('Dawn Recruit'), MAIN)).toBeNull();
    expect(rows(must(decrementCard(deck, card('Dawn Recruit'), SIDE)).deck)).toEqual(['side:1 Dawn Recruit']);
  });

  it('removes a row with every copy', () => {
    const deck = build((d) => addCard(d, card('Plains'), MAIN, 30), (d) => addCard(d, card('Island'), MAIN));
    const change = must(removeEntry(deck, keyOf(deck, 'Plains')));
    expect(rows(change.deck)).toEqual(['main:1 Island']);
    expect(change.reason).toBe('Removed "Plains" (all copies)');
  });
});

describe('moving between zones', () => {
  it('swap moves one copy: main to sideboard, anything else to main', () => {
    let deck = build((d) => addCard(d, card('Amber Idol'), MAIN, 2));
    const swap = must(swapEntry(deck, keyOf(deck, 'Amber Idol')));
    expect(rows(swap.deck)).toEqual(['main:1 Amber Idol', 'side:1 Amber Idol']);
    expect(swap.reason).toBe('Moved to side 1 × "Amber Idol" (DMO 1)');
    expect(swap.focus).toBe(keyOf(swap.deck, 'Amber Idol', 'side'));
    deck = must(swapEntry(swap.deck, keyOf(swap.deck, 'Amber Idol', 'side'))).deck;
    expect(rows(deck)).toEqual(['main:2 Amber Idol']);
    const maybe = build((d) => addCard(d, card('Amber Idol'), MAYBE));
    expect(rows(must(swapEntry(maybe, keyOf(maybe, 'Amber Idol', 'maybe'))).deck)).toEqual(['main:1 Amber Idol']);
  });

  it('tokens do not swap or move', () => {
    const deck = build((d) => addCard(d, { ...card('Spirit'), isToken: true }, MAIN));
    const key = keyOf(deck, 'Spirit', 'tokens');
    expect(swapEntry(deck, key)).toBeNull();
    expect(moveEntry(deck, key, SIDE)).toBeNull();
  });

  it('move takes every copy and joins a row already there', () => {
    const deck = build((d) => addCard(d, card('Amber Idol'), MAIN, 3), (d) => addCard(d, card('Amber Idol'), MAYBE));
    const change = must(moveEntry(deck, keyOf(deck, 'Amber Idol'), MAYBE));
    expect(rows(change.deck)).toEqual(['maybe:4 Amber Idol']);
    expect(change.reason).toBe('Moved 3 × "Amber Idol" (DMO 1) to maybeboard');
    expect(moveEntry(change.deck, keyOf(change.deck, 'Amber Idol', 'maybe'), MAYBE)).toBeNull();
  });
});

describe('the commander slots', () => {
  const base = (): StoredDeck => build((d) => addCard(d, card('Captain Ilsa Vane'), MAIN), (d) => addCard(d, card('Old Rootmother'), MAIN), (d) => addCard(d, card('Mirror Sage'), MAIN), (d) => addCard(d, card('Plains'), MAIN, 5));

  it('sets a commander from a deck row: one copy moves to the Commander zone', () => {
    const deck = base();
    const change = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane')));
    expect(commandersOf(change.deck).map((e) => [e.name, e.count, e.customZone])).toEqual([['Captain Ilsa Vane', 1, 'Commander']]);
    expect(change.deck.entries.some((e) => e.zone === 'main' && e.name === 'Captain Ilsa Vane')).toBe(false);
    expect(zoneCount(change.deck, 'main')).toBe(8);
    expect(change.deck.bannerCard).toBe('Captain Ilsa Vane');
  });

  it('takes a second commander as a partner', () => {
    let deck = base();
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    deck = must(setCommander(deck, keyOf(deck, 'Old Rootmother'))).deck;
    expect(commandersOf(deck).map((e) => e.name)).toEqual(['Captain Ilsa Vane', 'Old Rootmother']);
    expect(deck.bannerCard).toBe('Captain Ilsa Vane');
  });

  it('a third replaces the second, which returns to the main deck', () => {
    let deck = base();
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    deck = must(setCommander(deck, keyOf(deck, 'Old Rootmother'))).deck;
    deck = must(setCommander(deck, keyOf(deck, 'Mirror Sage'))).deck;
    expect(commandersOf(deck).map((e) => e.name)).toEqual(['Captain Ilsa Vane', 'Mirror Sage']);
    expect(deck.entries.find((e) => e.name === 'Old Rootmother')?.zone).toBe('main');
    expect(zoneCount(deck, 'main')).toBe(8);
  });

  it('a card dropped on a taken slot replaces that slot, and the banner card follows the first commander', () => {
    let deck = base();
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    deck = must(setCommander(deck, keyOf(deck, 'Old Rootmother'), 0)).deck;
    expect(commandersOf(deck).map((e) => e.name)).toEqual(['Old Rootmother']);
    expect(deck.bannerCard).toBe('Old Rootmother');
    expect(deck.entries.find((e) => e.name === 'Captain Ilsa Vane')?.zone).toBe('main');
  });

  it('a banner card chosen by hand stays', () => {
    let deck = must(setBannerCard(base(), 'Plains')).deck;
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    expect(deck.bannerCard).toBe('Plains');
  });

  it('adds a commander straight from the database, once', () => {
    const change = must(addCommander(emptyDeck('', 0), card('Captain Ilsa Vane')));
    expect(rows(change.deck)).toEqual(['commander:1 Captain Ilsa Vane']);
    expect(change.reason).toBe('Added (Commander): Captain Ilsa Vane (DMO) 1');
    expect(addCommander(change.deck, card('Captain Ilsa Vane'))).toBeNull();
    expect(addCommander(change.deck, { ...card('Spirit'), isToken: true })).toBeNull();
  });

  it('only one copy of several becomes the commander', () => {
    const deck = build((d) => addCard(d, card('Captain Ilsa Vane'), MAIN, 2));
    const change = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane')));
    expect(rows(change.deck).sort()).toEqual(['commander:1 Captain Ilsa Vane', 'main:1 Captain Ilsa Vane']);
  });

  it('a commander goes back to the main deck by swap or move, and its count cannot be typed above one', () => {
    let deck = base();
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    const key = keyOf(deck, 'Captain Ilsa Vane', 'commander');
    expect(setCount(deck, key, 2)).toBeNull();
    expect(commandersOf(must(swapEntry(deck, key)).deck)).toEqual([]);
    expect(commandersOf(must(moveEntry(deck, key, SIDE)).deck)).toEqual([]);
    expect(moveEntry(deck, keyOf(deck, 'Old Rootmother'), COMMANDER)?.deck.entries.filter((e) => e.zone === 'commander').length).toBe(2);
  });
});

describe('the deck\'s own fields', () => {
  it('records name, comments, format, banner card and tags with Cockatrice\'s words', () => {
    const deck = build((d) => addCard(d, card('Plains'), MAIN));
    expect(must(setName(deck, 'Harbor')).reason).toBe('Rename deck to "Harbor" from "Test"');
    expect(must(setComments(deck, 'four')).reason).toBe('Updated comments (was 0 chars, now 4 chars)');
    expect(must(setFormat(deck, 'pauper')).reason).toBe('Set format to pauper');
    expect(must(setBannerCard(deck, 'Plains')).reason).toBe('Set banner card to Plains (DMO 1)');
    expect(must(setTags(deck, [' Budget ', '', 'Budget', 'Tokens'])).deck.tags).toEqual(['Budget', 'Tokens']);
    expect(setName(deck, 'Test')).toBeNull();
    expect(setTags(deck, [])).toBeNull();
    expect(must(setName(deck, 'x'.repeat(300))).deck.name.length).toBe(255);
  });

  it('changes a row\'s printing, joining a row that already has it', () => {
    const deck = build((d) => addCard(d, card('Plains', 'DMO', '5'), MAIN, 2), (d) => addCard(d, card('Plains', 'DM2', '9'), MAIN));
    const change = must(setPrinting(deck, keyOf(deck, 'Plains'), 'DM2', '9'));
    expect(change.deck.entries).toEqual([{ name: 'Plains', set: 'DM2', num: '9', count: 3, zone: 'main' }]);
  });

  it('counts zones and copies', () => {
    let deck = build((d) => addCard(d, card('Plains'), MAIN, 5), (d) => addCard(d, card('Plains'), SIDE, 2), (d) => addCard(d, card('Plains'), MAYBE), (d) => addCard(d, card('Captain Ilsa Vane'), MAIN));
    deck = must(setCommander(deck, keyOf(deck, 'Captain Ilsa Vane'))).deck;
    expect([zoneCount(deck, 'main'), zoneCount(deck, 'side'), zoneCount(deck, 'maybe')]).toEqual([6, 2, 1]);
    expect(copiesOf(deck, 'Plains')).toBe(7);
    expect([zoneLabel(MAIN), zoneLabel(SIDE), zoneLabel(MAYBE), zoneLabel(COMMANDER)]).toEqual(['Maindeck', 'Sideboard', 'Maybeboard', 'Commander']);
  });
});

describe('undo and redo', () => {
  it('walks back and forward through the changes', () => {
    const history = new DeckHistory();
    let deck = emptyDeck('', 0);
    const apply = (change: Change | null): void => {
      const c = must(change);
      history.record(deck, c.reason);
      deck = c.deck;
    };
    apply(addCard(deck, card('Plains'), MAIN));
    apply(addCard(deck, card('Island'), MAIN));
    apply(setName(deck, 'Harbor'));
    expect(history.entries().map((e) => e.kind + ' ' + e.reason)).toEqual(['undo Rename deck to "Harbor" from ""', 'undo Added (main): Island (DMO) 1', 'undo Added (main): Plains (DMO) 1']);

    deck = history.undo(deck) ?? deck;
    deck = history.undo(deck) ?? deck;
    expect([deck.name, rows(deck)]).toEqual(['', ['main:1 Plains']]);
    expect(history.entries().map((e) => [e.kind, e.steps])).toEqual([['redo', 2], ['redo', 1], ['undo', 1]]);
    expect([history.canUndo, history.canRedo]).toEqual([true, true]);

    deck = history.redo(deck) ?? deck;
    expect(rows(deck)).toEqual(['main:1 Plains', 'main:1 Island']);
    deck = history.redo(deck) ?? deck;
    expect(deck.name).toBe('Harbor');
    expect(history.redo(deck)).toBeNull();
  });

  it('a new change after an undo drops what could be redone', () => {
    const history = new DeckHistory();
    const a = emptyDeck('', 0);
    const b = must(addCard(a, card('Plains'), MAIN)).deck;
    history.record(a, 'one');
    expect(history.undo(b)).toBe(a);
    history.record(a, 'two');
    expect(history.canRedo).toBe(false);
    expect(history.undo(a)).toBe(a);
    expect(history.undo(a)).toBeNull();
  });
});
