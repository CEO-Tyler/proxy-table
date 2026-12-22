// The join screen: your name, your deck and commander(s), and a room code. A deck is not needed to
// join: it can be picked in the waiting room, and a player returning to a game needs none.
import { LIMITS, type CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { DeckPicker } from './deckPicker.js';
import { h } from './dom.js';
import { isRoomCode, leftGameHint, randomRoomCode, roomCodeInput, type DeckSelection } from './lobbyModel.js';

export interface JoinRequest {
  room: string;
  name: string;
  /** null: none chosen. */
  deck: DeckSelection | null;
  /** 'rules': a room this join creates is played with the rules engine. Left out: a manual table. */
  mode?: 'rules';
  /** Watch a rules game without a seat. */
  spectate?: true;
}

export interface JoinFormOptions {
  index: CardIndex;
  initial: { name: string; room: string; deckFile: string | null; commanders?: CardRef[] | undefined; mode?: 'manual' | 'rules' | undefined };
  /** Why the player is back here, for example the server's refusal. */
  error?: string | undefined;
  /** The room of a started game the player has just left. */
  leftRoom?: string | undefined;
  onJoin(request: JoinRequest): void;
}

export function createJoinForm({ index, initial, error, leftRoom, onJoin }: JoinFormOptions): HTMLElement {
  const name = h('input.name-input', { type: 'text', maxLength: LIMITS.maxName, placeholder: 'Your name', value: initial.name, autocomplete: 'off' });
  const code = h('input.room-code-input', { type: 'text', placeholder: 'ABCD', value: initial.room, autocomplete: 'off', spellcheck: false });
  const newCode = h('button.btn', { type: 'button' }, 'New code');
  const join = h('button.btn.accent', { type: 'submit', disabled: true }, 'Join');
  const rules = h('input.rules-mode', { type: 'checkbox', checked: initial.mode === 'rules' });
  const watch = h('button.btn', { type: 'button', title: 'Watch a game played with the rules engine, without a seat' }, 'Watch');
  const hint = h('p.muted');
  const leftGame = h('p.warn-text.left-game');
  const picker = new DeckPicker(index, () => refresh());

  function refresh(): void {
    const left = leftGameHint(code.value, leftRoom);
    leftGame.textContent = left;
    leftGame.hidden = left === '';
    const needs = [
      name.value.trim() === '' ? 'enter your name' : '',
      picker.busy ? 'wait for the deck to be read' : '',
      isRoomCode(code.value) ? '' : 'enter a 4-letter room code',
    ].filter(Boolean);
    join.disabled = needs.length > 0;
    watch.disabled = !isRoomCode(code.value);
    const noDeck =
      !picker.busy && picker.selection === null
        ? 'No deck chosen: you can pick one in the waiting room. To return to a game already under way you need none: type its room code and the exact name you played as.'
        : '';
    hint.textContent = [needs.length > 0 ? `To join: ${needs.join(', ')}.` : '', noDeck].filter(Boolean).join(' ');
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
    h('label.check.rules-choice', null, rules, 'Play with rules (the game enforces turns, mana and combat)'),
    h('p.muted', null, 'Only matters for a new room: the first player to join a code decides how it plays, and everyone sees it in the waiting room.'),
    leftGame,
    h('p.start-actions', null, join, watch),
    hint,
    error ? h('p.form-error', { role: 'alert' }, error) : null,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (join.disabled || picker.busy) return;
    onJoin({ room: code.value, name: name.value.trim(), deck: picker.selection, ...(rules.checked ? { mode: 'rules' as const } : {}) });
  });
  watch.addEventListener('click', () => {
    if (!isRoomCode(code.value)) return;
    onJoin({ room: code.value, name: '', deck: null, spectate: true });
  });

  // Opening first, so the form starts out waiting for the deck it is about to read.
  void picker.open({ file: initial.deckFile, commanders: initial.commanders });
  refresh();
  return form;
}
