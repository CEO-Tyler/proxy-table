// The join screen: your name, a room code, how a new room plays, and (optionally) your deck. A deck
// is not needed to join: it can be picked in the waiting room, and a player returning to a game
// needs none.
import { LIMITS, type CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { DeckPicker } from './deckPicker.js';
import { h } from './dom.js';
import { brand, heading } from './lobbyKit.js';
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

/** The two ways a new room can play, as the cards on the join form show them. */
export const MODES = [
  { mode: 'manual', title: 'Free table', line: 'You move the cards. Nothing is enforced.' },
  { mode: 'rules', title: 'Rules table', line: 'The game enforces turns, mana and combat.' },
] as const;

export function createJoinForm({ index, initial, error, leftRoom, onJoin }: JoinFormOptions): HTMLElement {
  const name = h('input.name-input', { type: 'text', maxLength: LIMITS.maxName, placeholder: 'Your name', value: initial.name, autocomplete: 'off', id: 'ptl-name' });
  const code = h('input.room-code-input', {
    type: 'text',
    placeholder: 'ABCD',
    value: initial.room,
    autocomplete: 'off',
    spellcheck: false,
    id: 'ptl-code',
    'aria-describedby': 'ptl-code-help',
  });
  const newCode = h('button.ptl-btn.ptl-new-code', { type: 'button', title: 'Make up a new room code to give to your friends' }, 'Make a new code');
  const join = h('button.ptl-btn.primary.big', { type: 'submit', disabled: true }, 'Join');
  const watch = h('button.ptl-btn.ghost', { type: 'button', title: 'Watch a game played with the rules engine, without a seat' }, 'Watch');
  const radios = MODES.map(({ mode, title, line }) => {
    const input = h(mode === 'rules' ? 'input.rules-mode' : 'input.manual-mode', {
      type: 'radio',
      name: 'ptl-mode',
      value: mode,
      checked: mode === 'rules' ? initial.mode === 'rules' : initial.mode !== 'rules',
    });
    const card = h(
      'label.ptl-mode',
      { dataset: { mode } },
      input,
      h('span.ptl-mode-icon', { 'aria-hidden': 'true' }),
      h('span.ptl-mode-text', null, h('strong.ptl-mode-title', null, title), h('span.ptl-mode-line', null, line)),
    );
    return { mode, input, card };
  });
  const rules = radios.find((r) => r.mode === 'rules')!.input;
  const hint = h('p.ptl-hint.ptl-join-hint');
  const deckHint = h('p.ptl-hint.ptl-deck-hint');
  const leftGame = h('p.warn-text.left-game');
  const picker = new DeckPicker(index, () => refresh());

  function refresh(): void {
    const left = leftGameHint(code.value, leftRoom);
    leftGame.textContent = left;
    leftGame.hidden = left === '';
    for (const r of radios) r.card.classList.toggle('on', r.input.checked);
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
    hint.textContent = needs.length > 0 ? `To join: ${needs.join(', ')}.` : '';
    hint.hidden = needs.length === 0;
    deckHint.textContent = noDeck;
    deckHint.hidden = noDeck === '';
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
  for (const r of radios) r.input.addEventListener('change', refresh);

  const form = h(
    'form.ptl.ptl-join',
    null,
    h('header.ptl-topbar', null, brand(), h('span.ptl-pill', null, `${index.byName.size.toLocaleString('en-US')} cards ready`)),
    h(
      'div.ptl-join-grid',
      null,
      h(
        'section.ptl-card.ptl-join-main',
        null,
        heading('Join a table'),
        ...index.warnings.map((warning) => h('p.ptl-alert.warn', null, `Warning: ${warning}`)),
        h('div.ptl-field', null, h('label', { htmlFor: 'ptl-name' }, 'Your name'), name),
        h(
          'div.ptl-field',
          null,
          h('label', { htmlFor: 'ptl-code' }, 'Room code'),
          h('div.ptl-code-row', null, code, newCode),
          h('p.ptl-hint', { id: 'ptl-code-help' }, 'Type the code your friends gave you, or make a new one and tell them.'),
        ),
        leftGame,
        h(
          'fieldset.ptl-modes',
          null,
          h('legend', null, 'How should a new room play?'),
          h('div.ptl-mode-cards', null, ...radios.map((r) => r.card)),
          h('p.ptl-hint', null, 'Only matters for a new room: the first player to join a code decides, and everyone sees it in the waiting room.'),
        ),
        h('div.ptl-actions.ptl-join-actions', null, join, watch, h('span.ptl-hint.ptl-watch-help', null, 'Watch a Rules table game without a seat.')),
        hint,
        error ? h('p.form-error.ptl-alert.danger', { role: 'alert' }, error) : null,
      ),
      h('section.ptl-card.ptl-join-deck', null, heading('Your deck', 'optional'), deckHint, picker.element),
    ),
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
