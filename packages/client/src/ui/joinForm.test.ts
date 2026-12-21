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
    expect(f.note().textContent).toBe('You left a game in room ABCD. Join takes you back into it. For a new game, press Make a new code and tell your friends.');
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

describe('the join screen', () => {
  const mode = (f: ReturnType<typeof form>, which: 'manual' | 'rules') =>
    f.element.find(`${which} card`, (el) => el.tagName === 'label' && el.dataset.mode === which);

  it('offers the two ways to play as two cards, each with a line of explanation', async () => {
    const f = form();
    await settle();
    const [free, rules] = [mode(f, 'manual'), mode(f, 'rules')];
    expect(free.textContent).toContain('Free table');
    expect(free.textContent).toContain('Nothing is enforced');
    expect(rules.textContent).toContain('Rules table');
    expect(rules.textContent).toContain('The game enforces turns, mana and combat');
    // One radio group, so the arrow keys move between them; Free table is chosen to begin with.
    const radios = [free, rules].map((card) => card.find('radio', (el) => el.type === 'radio'));
    expect(radios.map((r) => r.attributes.get('name') ?? (r as unknown as { name: string }).name)).toEqual(['ptl-mode', 'ptl-mode']);
    expect([free.className.includes('on'), rules.className.includes('on')]).toEqual([true, false]);
  });

  it('sends mode rules only when the Rules table card is chosen, and shows which one is', async () => {
    const f = form();
    await settle();
    const [free, rules] = (['manual', 'rules'] as const).map((m) => mode(f, m).find('radio', (el) => el.type === 'radio'));
    rules!.checked = true;
    free!.checked = false;
    rules!.dispatch('change');
    expect(mode(f, 'rules').className).toContain('on');
    expect(mode(f, 'manual').className).not.toContain('on');
    f.submit();
    free!.checked = true;
    rules!.checked = false;
    free!.dispatch('change');
    f.submit();
    expect(f.joined).toEqual([
      { room: 'ABCD', name: 'Bob', deck: null, mode: 'rules' },
      { room: 'ABCD', name: 'Bob', deck: null },
    ]);
  });

  it('makes a room code on request', async () => {
    const f = form({ initial: { room: '' } });
    await settle();
    expect(f.join.disabled).toBe(true);
    f.element.button('Make a new code').click();
    expect(byClass(f.element, 'room-code-input').value).toMatch(/^[A-Z]{4}$/);
    expect(f.join.disabled).toBe(false);
  });

  it('keeps Watch apart from Join, needing only a room code', async () => {
    const f = form({ initial: { name: '', room: 'WXYZ' } });
    await settle();
    expect(f.join.disabled).toBe(true);
    f.element.button('Watch').click();
    expect(f.joined).toEqual([{ room: 'WXYZ', name: '', deck: null, spectate: true }]);
  });

  it('shows the remembered name and the cards ready', async () => {
    const f = form({ initial: { name: 'Remembered' } });
    await settle();
    expect(byClass(f.element, 'name-input').value).toBe('Remembered');
    expect(f.element.textContent).toContain('0 cards ready');
  });
});
