// The one small window behind "Create room": which kind of table, and what to call the room. There
// is no code to make up or to send to anyone: the room appears in everybody's list.
import { LIMITS, type RoomSummary } from '@proxytable/shared';
import { h } from './dom.js';
import { heading } from './lobbyKit.js';
import { defaultRoomName } from './lobbyModel.js';

/** The two ways a room can play, as the cards of the create window show them. */
export const MODES = [
  { mode: 'manual', title: 'Free table', line: 'You move the cards. Nothing is enforced.' },
  { mode: 'rules', title: 'Rules table', line: 'The game enforces turns, mana and combat.' },
] as const;

export interface CreateRoomRequest {
  mode: RoomSummary['mode'];
  /** '' when the box was left empty: the room is then called after its host. */
  roomName: string;
}

export interface CreateRoomOptions {
  /** The host's name, for the name the room gets when none is typed. */
  hostName: string;
  /** The kind chosen last time. */
  mode?: RoomSummary['mode'] | undefined;
  onCreate(request: CreateRoomRequest): void;
  onCancel(): void;
}

/** The window, to be put inside a `.ptl` screen. It does not remove itself: the caller does, in both callbacks. */
export function createRoomDialog(options: CreateRoomOptions): HTMLElement {
  const radios = MODES.map(({ mode, title, line }) => {
    const input = h(mode === 'rules' ? 'input.rules-mode' : 'input.manual-mode', {
      type: 'radio',
      name: 'ptl-mode',
      value: mode,
      checked: mode === 'rules' ? options.mode === 'rules' : options.mode !== 'rules',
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
  const refresh = (): void => {
    for (const r of radios) r.card.classList.toggle('on', r.input.checked);
  };
  for (const r of radios) r.input.addEventListener('change', refresh);
  refresh();

  const roomName = h('input.room-name-input', {
    type: 'text',
    maxLength: LIMITS.maxRoomName,
    placeholder: defaultRoomName(options.hostName),
    autocomplete: 'off',
    id: 'ptl-room-name',
  });
  const form = h(
    'form.ptl-card.ptl-dialog',
    { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Create a room' },
    heading('Create a room'),
    h('fieldset.ptl-modes', null, h('legend', null, 'What kind of game?'), h('div.ptl-mode-cards', null, ...radios.map((r) => r.card))),
    h(
      'div.ptl-field',
      null,
      h('label', { htmlFor: 'ptl-room-name' }, 'Room name ', h('span.ptl-dim', null, '(optional)')),
      roomName,
    ),
    h('p.ptl-hint', null, 'Your friends will see the room in their list. You pick your deck in the room.'),
    h(
      'div.ptl-actions.ptl-dialog-actions',
      null,
      h('button.ptl-btn.primary.big', { type: 'submit' }, 'Create room'),
      h('button.ptl-btn.ghost', { type: 'button', onclick: () => options.onCancel() }, 'Cancel'),
    ),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const chosen = radios.find((r) => r.input.checked)?.mode ?? 'manual';
    options.onCreate({ mode: chosen, roomName: roomName.value.trim() });
  });
  const overlay = h('div.ptl-overlay', null, form);
  // A press on the dimmed page around the window, or Escape, closes it.
  overlay.addEventListener('mousedown', (event) => {
    if (event.target === overlay) options.onCancel();
  });
  overlay.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Escape') options.onCancel();
  });
  return overlay;
}
