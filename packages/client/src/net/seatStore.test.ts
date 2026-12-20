import { describe, expect, it } from 'vitest';
import { createSeatStore, memoryStrings } from './seatStore.js';

describe('seat keys', () => {
  it('keeps one key per room, ignoring letter case, and survives a reload (same storage)', () => {
    const storage = memoryStrings();
    const seats = createSeatStore(storage);
    seats.setSeatKey('ABCD', 'key-one');
    seats.setSeatKey('wxyz', 'key-two');
    expect(createSeatStore(storage).seatKey('abcd')).toBe('key-one');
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
});

describe('the session to rejoin after a refresh', () => {
  const session = { room: 'ABCD', name: 'Ann', deckFile: 'SGA Deck.cod', commanders: [{ name: 'Jace', set: 'FRC', num: '1' }] };
  const stored = (json: string) => {
    const storage = memoryStrings();
    storage.setItem('proxytable:session', json);
    return createSeatStore(storage).session();
  };

  it('saves, restores and clears, with or without a deck', () => {
    const storage = memoryStrings();
    const seats = createSeatStore(storage);
    expect(seats.session()).toBeNull();
    seats.saveSession(session);
    expect(createSeatStore(storage).session()).toEqual(session);
    seats.saveSession({ ...session, deckFile: null, commanders: [] });
    expect(seats.session()?.deckFile).toBeNull();
    seats.clearSession();
    expect(seats.session()).toBeNull();
  });

  it.each(['not json', 'null', '[]', '{"room":"AB","name":"x"}', '{"room":"ABCD"}', '{"room":1,"name":"x"}'])(
    'ignores %s, which is not a saved session',
    (junk) => expect(stored(junk)).toBeNull(),
  );

  it('drops malformed commanders but keeps the rest', () => {
    const commanders = [{ name: 'Jace' }, 7, session.commanders[0]];
    expect(stored(JSON.stringify({ ...session, commanders }))?.commanders).toEqual(session.commanders);
  });
});

describe('storage that is blocked or full', () => {
  it('never throws, and still remembers for as long as the page lives', () => {
    const fail = (message: string) => () => {
      throw new Error(message);
    };
    const seats = createSeatStore({ getItem: fail('SecurityError'), setItem: fail('QuotaExceededError'), removeItem: fail('SecurityError') });
    expect(() => seats.setSeatKey('ABCD', 'k')).not.toThrow();
    expect(seats.seatKey('ABCD')).toBe('k');
    expect(() => seats.clearSession()).not.toThrow();
    expect(seats.session()).toBeNull();
  });
});
