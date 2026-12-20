// The room before the game starts: who is seated, who has a deck, the game settings, your deck, and
// Start.
import type { GameSettings, PlayerView } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { DeckPicker } from './deckPicker.js';
import { h, setChildren, setText } from './dom.js';
import { heldDeckNotice, seatRows, shareHint, startState, type DeckSelection } from './lobbyModel.js';
import { createRoomSettings } from './roomSettings.js';
import { settingsButton } from './settingsDialog.js';

/** How many recent log lines the waiting room shows. */
const LOG_SHOWN = 6;
const ERROR_MS = 8000;

export interface WaitingRoomOptions {
  index: CardIndex;
  room: string;
  page: { origin: string; hostname: string };
  /** The deck in force (what was last sent), shown in the picker; null when it could not be read. */
  deck: DeckSelection | null;
  onStart(): void;
  /** The player picked a different deck or commander. */
  onDeck(deck: DeckSelection): void;
  /** The player changed a game setting. */
  onSettings(change: Partial<GameSettings>): void;
  onLeave(): void;
}

export interface WaitingRoom {
  element: HTMLElement;
  /** `view` null: not seated yet. `connected` false greys out Start. */
  update(view: PlayerView | null, connected: boolean): void;
  showError(text: string): void;
  /** A line that stays (not an error), such as "The host restarted…". */
  showNotice(text: string): void;
}

export function createWaitingRoom(options: WaitingRoomOptions): WaitingRoom {
  const { index, room, page, deck } = options;
  const joining = h('p.muted', null, `Joining room ${room}…`);
  const seats = h('ul.seats');
  const startText = h('p.start-text');
  const start = h('button.btn.accent', { type: 'button', onclick: () => options.onStart() }, 'Start game');
  const errors = h('div.errors');
  const notice = h('p.warn-text.room-notice', { hidden: true });
  const recent = h('div.recent');
  const held = h('p.warn-text', { hidden: true });
  const picker = new DeckPicker(index, (selection, byPlayer) => {
    if (!selection || !byPlayer) return;
    held.hidden = true;
    options.onDeck(selection);
  });
  const settings = createRoomSettings((change) => options.onSettings(change));
  const seated = h(
    'div',
    { hidden: true },
    h('h3', null, 'Players'),
    seats,
    settings.element,
    startText,
    h('p.start-actions', null, start),
    held,
    h('details.your-deck', { open: deck === null }, h('summary', null, 'Your deck'), picker.element),
    recent,
  );
  const element = h(
    'div.start-screen.lobby',
    null,
    h('h1', null, 'Proxy Table'),
    h('div.room-code-big', null, room),
    h('p.share', null, shareHint(page, room)),
    joining,
    notice,
    seated,
    errors,
    h('p.start-actions', null, h('button.btn', { type: 'button', onclick: () => options.onLeave() }, 'Leave room'), settingsButton()),
  );
  void (deck ? picker.show(deck) : picker.open());

  let shownLog = '';
  let seatedNow = false;
  return {
    element,
    update(view, connected) {
      // A refusal shown while still waiting to be seated replaces "Joining room…" instead of sitting beside it.
      joining.hidden = view !== null || errors.childNodes.length > 0;
      seated.hidden = view === null;
      seatedNow = view !== null;
      if (!view) return;
      setChildren(
        seats,
        seatRows(view).map((row) =>
          h(
            'li',
            { class: row.offline ? 'offline' : '' },
            h('span.seat-name', null, `${row.seat + 1}. ${row.name}${row.you ? ' (you)' : ''}`),
            h('span.seat-note', { class: row.ready ? 'ready' : '' }, row.note),
          ),
        ),
      );
      settings.update(view.settings, connected);
      const state = startState(view);
      setText(startText, state.text);
      start.disabled = !state.canStart || !connected;
      const notice = heldDeckNotice(view, picker.inForce);
      held.hidden = notice === null;
      setText(held, notice ?? '');
      const lines = view.log.slice(-LOG_SHOWN);
      if (lines.join('\n') !== shownLog) {
        shownLog = lines.join('\n');
        recent.replaceChildren(...lines.map((line) => h('div.log-line', null, line)));
      }
    },
    showNotice(text) {
      notice.hidden = false;
      setText(notice, text);
    },
    showError(text) {
      const line = h('p.form-error', { role: 'alert' }, text);
      errors.append(line);
      joining.hidden = true;
      setTimeout(() => {
        line.remove();
        joining.hidden = seatedNow || errors.childNodes.length > 0;
      }, ERROR_MS);
    },
  };
}
