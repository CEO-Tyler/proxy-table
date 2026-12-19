// The join screen: your name, your deck and commander(s), and a room code.
import { LIMITS, type CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { DeckPicker } from './deckPicker.js';
import { h } from './dom.js';
import { isRoomCode, randomRoomCode, roomCodeInput, type DeckSelection } from './lobbyModel.js';

export interface JoinRequest {
  room: string;
  name: string;
  deck: DeckSelection;
}

export interface JoinFormOptions {
  index: CardIndex;
  initial: { name: string; room: string; deckFile: string | null; commanders?: CardRef[] | undefined };
  /** Why the player is back here, for example the server's refusal. */
  error?: string | undefined;
  onJoin(request: JoinRequest): void;
}

export function createJoinForm({ index, initial, error, onJoin }: JoinFormOptions): HTMLElement {
  const name = h('input.name-input', { type: 'text', maxLength: LIMITS.maxName, placeholder: 'Your name', value: initial.name, autocomplete: 'off' });
  const code = h('input.room-code-input', { type: 'text', placeholder: 'ABCD', value: initial.room, autocomplete: 'off', spellcheck: false });
  const newCode = h('button.btn', { type: 'button' }, 'New code');
  const join = h('button.btn.accent', { type: 'submit', disabled: true }, 'Join');
  const hint = h('p.muted');
  const picker = new DeckPicker(index, () => refresh());

  function refresh(): void {
    const needs = [
      name.value.trim() === '' ? 'enter your name' : '',
      picker.selection === null ? 'choose a deck' : '',
      isRoomCode(code.value) ? '' : 'enter a 4-letter room code',
    ].filter(Boolean);
    join.disabled = needs.length > 0;
    hint.textContent = needs.length > 0 ? `To join: ${needs.join(', ')}.` : '';
  }

  name.addEventListener('input', refresh);
  code.addEventListener('input', () => {
    code.value = roomCodeInput(code.value);
    refresh();
  });
  newCode.addEventListener('click', () => {
    code.value = randomRoomCode();
    refresh();
  });

  const form = h(
    'form.start-screen.lobby',
    null,
    h('h1', null, 'Proxy Table'),
    h('p.muted', null, `${index.byName.size.toLocaleString('en-US')} cards ready.`),
    ...index.warnings.map((warning) => h('p.warn-text', null, `Warning: ${warning}`)),
    h('label.field', null, h('span', null, 'Your name'), name),
    picker.element,
    h('label.field', null, h('span', null, 'Room code'), h('span.field-row', null, code, newCode)),
    h('p.muted', null, 'Type the code your friends gave you, or make a new one and tell them.'),
    h('p.start-actions', null, join),
    hint,
    error ? h('p.form-error', { role: 'alert' }, error) : null,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const deck = picker.selection;
    if (join.disabled || !deck) return;
    onJoin({ room: code.value, name: name.value.trim(), deck });
  });

  refresh();
  void picker.open({ file: initial.deckFile, commanders: initial.commanders });
  return form;
}
