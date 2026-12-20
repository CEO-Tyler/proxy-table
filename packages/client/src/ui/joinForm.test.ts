// The join form: what it needs before Join works.
import type { DeckList } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardIndex } from '../data/cardIndex.js';
import { asFake, fakeGlobals, type FakeElement } from '../testing/fakeDom.js';
import { createJoinForm, type JoinFormOptions, type JoinRequest } from './joinForm.js';

beforeEach(() => {
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const DECK: DeckList = { name: 'Soldiers', format: '', entries: [{ name: 'Plains', set: '', num: '', count: 3, zone: 'main' }] };

function index(loadDeck: () => Promise<DeckList> = async () => DECK): CardIndex {
  return {
    byName: new Map(),
    warnings: [],
    findCard: () => undefined,
    listDecks: async () => [{ file: 'Soldiers.cod', name: 'Soldiers' }],
    loadDeck,
  } as unknown as CardIndex;
}

/** Lets the deck list and deck file promises run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function form(options: Omit<Partial<JoinFormOptions>, 'initial'> & { initial?: Partial<JoinFormOptions['initial']> } = {}) {
  const joined: JoinRequest[] = [];
  const element = asFake(
    createJoinForm({
      index: index(),
      onJoin: (request) => joined.push(request),
      ...options,
      initial: { name: 'Bob', room: 'ABCD', deckFile: null, ...options.initial },
    }),
  );
  return { element, joined, join: element.button('Join'), submit: () => element.dispatch('submit') };
}

const text = (el: FakeElement): string => el.textContent;

describe('joining', () => {
  it('works without a deck, so a returning player is never held up by one', async () => {
    const f = form();
    await settle();
    expect(f.join.disabled).toBe(false);
    expect(text(f.element)).toContain('To return to a game already under way you need none');
    f.submit();
    expect(f.joined).toEqual([{ room: 'ABCD', name: 'Bob', deck: null }]);
  });

  it('says to pick a new code while the field holds the game just left', async () => {
    const f = form({ leftRoom: 'ABCD' });
    await settle();
    const note = f.element.find('left-game note', (el) => el.className === 'warn-text left-game');
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe('You left a game in room ABCD. Join takes you back into it. For a new game, press New code and tell your friends.');
    expect(f.join.disabled).toBe(false); // returning stays one press away

    const code = f.element.find('room code', (el) => el.className === 'room-code-input');
    code.value = 'wxyz';
    code.dispatch('input');
    expect(note.hidden).toBe(true);
    code.value = 'abcd';
    code.dispatch('input');
    expect(note.hidden).toBe(false);
  });

  it('shows no such note otherwise', async () => {
    const f = form({ initial: { room: '' } });
    await settle();
    expect(f.element.find('left-game note', (el) => el.className === 'warn-text left-game').hidden).toBe(true);
  });

  it('still needs a name and a room code', async () => {
    const f = form({ initial: { name: '', room: 'AB' } });
    await settle();
    expect(f.join.disabled).toBe(true);
    expect(text(f.element)).toContain('To join: enter your name, enter a 4-letter room code.');
    f.submit();
    expect(f.joined).toEqual([]);
  });

  it('waits while a deck is being read, then takes it along', async () => {
    let read: (deck: DeckList) => void = () => {};
    const f = form({ index: index(() => new Promise((resolve) => (read = resolve))), initial: { deckFile: 'Soldiers.cod' } });
    expect(f.join.disabled).toBe(true); // before the deck list has even arrived
    await settle();
    expect(f.join.disabled).toBe(true);
    f.submit();
    expect(f.joined).toEqual([]);

    read(DECK);
    await settle();
    expect(f.join.disabled).toBe(false);
    f.submit();
    expect(f.joined[0]!.deck?.file).toBe('Soldiers.cod');
  });
});
