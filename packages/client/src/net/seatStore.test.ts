import { describe, expect, it } from 'vitest';
import { createSeatStore, memoryStrings } from './seatStore.js';

describe('seat keys', () => {
  it('keeps one key per room, so two rooms do not clobber each other', () => {
    const storage = memoryStrings();
    const seats = createSeatStore(storage);
    seats.setSeatKey('ABCD', 'key-one');
    seats.setSeatKey('WXYZ', 'key-two');
    expect(seats.seatKey('ABCD')).toBe('key-one');
    expect(seats.seatKey('WXYZ')).toBe('key-two');
    expect(seats.seatKey('QQQQ')).toBeUndefined();
  });

  it('forgets the key of one room, for good', () => {
    const storage = memoryStrings();
    const seats = createSeatStore(storage);
    seats.setSeatKey('ABCD', 'key-one');
    seats.setSeatKey('WXYZ', 'key-two');
    seats.forgetSeatKey('abcd');
    expect(seats.seatKey('ABCD')).toBeUndefined();
    expect(createSeatStore(storage).seatKey('ABCD')).toBeUndefined();
    expect(seats.seatKey('WXYZ')).toBe('key-two');
  });

  it('reads the same room whatever the letter case, and survives a reload (same storage)', () => {
    const storage = memoryStrings();
    createSeatStore(storage).setSeatKey('abcd', 'key-one');
    expect(createSeatStore(storage).seatKey('ABCD')).toBe('key-one');
  });
});

describe('the session to rejoin after a refresh', () => {
  const session = { room: 'ABCD', name: 'Ann', deckFile: 'First Deck.cod', commanders: [{ name: 'Jace', set: 'FRC', num: '1' }] };

  it('saves, restores and clears', () => {
    const storage = memoryStrings();
    const seats = createSeatStore(storage);
    expect(seats.session()).toBeNull();
    seats.saveSession(session);
    expect(createSeatStore(storage).session()).toEqual(session);
    seats.clearSession();
    expect(seats.session()).toBeNull();
  });

  it('accepts a session without a deck', () => {
    const seats = createSeatStore(memoryStrings());
    seats.saveSession({ room: 'ABCD', name: 'Ann', deckFile: null, commanders: [] });
    expect(seats.session()?.deckFile).toBeNull();
  });

  it('ignores anything that is not a saved session', () => {
    for (const junk of ['not json', 'null', '[]', '{"room":"AB","name":"x"}', '{"room":"ABCD"}', '{"room":1,"name":"x"}']) {
      const storage = memoryStrings();
      storage.setItem('proxytable:session', junk);
      expect(createSeatStore(storage).session(), junk).toBeNull();
    }
  });

  it('drops malformed commanders but keeps the rest', () => {
    const storage = memoryStrings();
    storage.setItem('proxytable:session', JSON.stringify({ ...session, commanders: [{ name: 'Jace' }, 7, session.commanders[0]] }));
    expect(createSeatStore(storage).session()?.commanders).toEqual(session.commanders);
  });
});

describe('storage that is blocked or full', () => {
  const broken = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };

  it('never throws, and still remembers for as long as the page lives', () => {
    const seats = createSeatStore(broken);
    expect(() => seats.setSeatKey('ABCD', 'k')).not.toThrow();
    expect(seats.seatKey('ABCD')).toBe('k');
    expect(() => seats.clearSession()).not.toThrow();
    expect(seats.session()).toBeNull();
  });
});
