// The join form: what it needs before Join works.
import type { DeckList } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { asFake } from '../testing/fakeDom.js';
import { byClass, deckIndex, SOLDIERS, settle, useFakeDom } from '../testing/tableKit.js';
import { createJoinForm, type JoinFormOptions, type JoinRequest } from './joinForm.js';

useFakeDom();

function form(options: Omit<Partial<JoinFormOptions>, 'initial'> & { initial?: Partial<JoinFormOptions['initial']> } = {}) {
  const joined: JoinRequest[] = [];
  const element = asFake(
    createJoinForm({
      index: deckIndex(),
      onJoin: (request) => joined.push(request),
      ...options,
      initial: { name: 'Bob', room: 'ABCD', deckFile: null, ...options.initial },
    }),
  );
  return { element, joined, join: element.button('Join'), submit: () => element.dispatch('submit'), note: () => byClass(element, 'warn-text left-game') };
}

describe('joining', () => {
  it('works without a deck, so a returning player is never held up by one', async () => {
    const f = form();
    await settle();
    expect(f.join.disabled).toBe(false);
    expect(f.element.textContent).toContain('To return to a game already under way you need none');
    f.submit();
    expect(f.joined).toEqual([{ room: 'ABCD', name: 'Bob', deck: null }]);
  });

  it('says to pick a new code while the field holds the game just left', async () => {
    const f = form({ leftRoom: 'ABCD' });
    await settle();
    expect(f.note().hidden).toBe(false);
    expect(f.note().textContent).toBe('You left a game in room ABCD. Join takes you back into it. For a new game, press New code and tell your friends.');
    expect(f.join.disabled).toBe(false); // returning stays one press away

    const code = byClass(f.element, 'room-code-input');
    for (const [typed, hidden] of [['wxyz', true], ['abcd', false]] as const) {
      code.value = typed;
      code.dispatch('input');
      expect(f.note().hidden).toBe(hidden);
    }
  });

  it('shows no such note otherwise', async () => {
    const f = form({ initial: { room: '' } });
    await settle();
    expect(f.note().hidden).toBe(true);
  });

  it('still needs a name and a room code', async () => {
    const f = form({ initial: { name: '', room: 'AB' } });
    await settle();
    expect(f.join.disabled).toBe(true);
    expect(f.element.textContent).toContain('To join: enter your name, enter a 4-letter room code.');
    f.submit();
    expect(f.joined).toEqual([]);
  });

  it('waits while a deck is being read, then takes it along', async () => {
    let read: (deck: DeckList) => void = () => {};
    const f = form({ index: deckIndex(() => new Promise((resolve) => (read = resolve))), initial: { deckFile: 'Soldiers.cod' } });
    expect(f.join.disabled).toBe(true); // before the deck list has even arrived
    await settle();
    expect(f.join.disabled).toBe(true);
    f.submit();
    expect(f.joined).toEqual([]);

    read(SOLDIERS);
    await settle();
    expect(f.join.disabled).toBe(false);
    f.submit();
    expect(f.joined[0]!.deck?.file).toBe('Soldiers.cod');
  });
});
