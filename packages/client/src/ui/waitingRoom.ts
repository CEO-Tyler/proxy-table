// The room before the game starts: the room code to share, who is seated and who has a deck, the
// game settings, your deck, and Start.
import { LIMITS, type GameSettings, type PlayerView } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { COPY_WORDS, copyElementText, type CopyEnv } from './copyText.js';
import { DeckPicker } from './deckPicker.js';
import { h, setChildren, setText } from './dom.js';
import { brand, heading } from './lobbyKit.js';
import { heldDeckNotice, seatRows, shareHint, startState, type DeckSelection, type SeatRow } from './lobbyModel.js';
import { createRoomSettings } from './roomSettings.js';
import { settingsButton } from './settingsDialog.js';
import type { RulesRoomState } from '../net/roomClient.js';
import { createRulesLobby, type RulesLobby } from './rules/lobbyPanel.js';

/** How many recent log lines the waiting room shows. */
const LOG_SHOWN = 6;
const ERROR_MS = 8000;
/** How long the copy button shows what it did. */
const COPIED_MS = 2500;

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
  /** Watching a rules room: no deck, no start, no settings. */
  spectator?: boolean;
  /** The host picked a card-reading file for a rules room (null: remove it). */
  onOverrides?(file: unknown | null): void;
  /** For tests: how the room code is copied. */
  copy?: CopyEnv;
}

export interface WaitingRoom {
  element: HTMLElement;
  /** `view` null: not seated yet. `connected` false greys out Start. `rules`: a rules room's own messages. */
  update(view: PlayerView | null, connected: boolean, rules?: RulesRoomState): void;
  showError(text: string): void;
  /** A line that stays (not an error), such as "The host restarted…". */
  showNotice(text: string): void;
}

/** One seat as a plate: initial, name, badges, deck state, connection and commanders. */
export function seatPlate(row: SeatRow, rules: boolean): HTMLElement {
  const badges = [
    row.you ? h('span.ptl-tag.you', null, 'You') : null,
    row.host
      ? h('span.ptl-tag.host', { title: rules ? 'The host chose how this room plays and alone can set the card-reading file.' : 'The host chose how this room plays.' }, 'Host')
      : null,
  ];
  return h(
    'li.ptl-plate',
    { class: [row.ready ? 'ready' : 'choosing', row.offline ? 'offline' : '', row.you ? 'you' : ''].filter(Boolean).join(' '), dataset: { seat: String(row.seat) } },
    h('span.ptl-avatar', { 'aria-hidden': 'true' }, (row.name.trim()[0] ?? '?').toUpperCase()),
    h(
      'span.ptl-plate-body',
      null,
      h('span.ptl-plate-top', null, h('span.seat-name', null, row.name), ...badges),
      h(
        'span.ptl-plate-status',
        null,
        h(row.ready ? 'span.ptl-status.ok' : 'span.ptl-status.wait', null, row.ready ? 'Deck chosen' : 'Choosing a deck…'),
        row.offline ? h('span.ptl-status.off', null, 'Disconnected') : h('span.ptl-status.on', null, 'Connected'),
      ),
      row.commanders.length > 0 ? h('span.ptl-plate-cmdr', { title: row.commanders.join(' & ') }, row.commanders.join(' & ')) : null,
    ),
    h('span.ptl-seat-no', { title: `Seat ${row.seat + 1}` }, String(row.seat + 1)),
  );
}

export function createWaitingRoom(options: WaitingRoomOptions): WaitingRoom {
  const { index, room, page, deck } = options;
  const joining = h('p.ptl-alert.info.ptl-joining', null, `Joining room ${room}…`);
  const seats = h('ul.ptl-plates');
  const seatCount = h('span.ptl-head-note');
  const startText = h('p.start-text');
  const start = h('button.ptl-btn.primary.big.ptl-start', { type: 'button', onclick: () => options.onStart() }, 'Start game');
  const errors = h('div.errors');
  const notice = h('p.ptl-alert.warn.room-notice', { hidden: true });
  const recent = h('div.recent');
  const held = h('p.ptl-alert.warn', { hidden: true });
  /** Why the server did not take this player's deck: it stays until the deck is taken or chosen again. */
  const refused = h('p.form-error.ptl-alert.danger.deck-refused', { role: 'alert', hidden: true });
  let haveDeck = false;
  const picker = new DeckPicker(index, (selection, byPlayer) => {
    if (!selection || !byPlayer) return;
    held.hidden = true;
    refused.hidden = true;
    options.onDeck(selection);
  });
  const settings = createRoomSettings((change) => options.onSettings(change));
  const rulesSlot = h('div.rules-slot');

  // The room code, large, with a copy button that works over plain http.
  const codeText = h('span.room-code-big', null, room);
  const copied = h('span.ptl-copied', { 'aria-live': 'polite' });
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const copy = h(
    'button.ptl-btn.ptl-copy',
    {
      type: 'button',
      title: 'Copy the room code to send to your friends',
      onclick: () => {
        const result = copyElementText(codeText, options.copy);
        setText(copied, COPY_WORDS[result]);
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => setText(copied, ''), COPIED_MS);
      },
    },
    'Copy code',
  );

  const yourDeck = h('section.ptl-card.your-deck', null, heading('Your deck'), held, refused, picker.element);
  const startBox = h('div.ptl-startbox', null, startText, start);
  const watching = h('p.ptl-alert.info.r-mode', { hidden: !options.spectator }, 'You are watching this room. The game appears here when it starts.');
  const activity = h('section.ptl-card.ptl-activity', null, heading('Room activity', null, 'h3'), recent);
  let rulesLobby: RulesLobby | null = null;
  if (options.spectator) {
    yourDeck.hidden = true;
    startBox.hidden = true;
  }
  // Two columns: the room on the left, your deck (and in a rules room how the game reads it) on the
  // right. A narrow window stacks them as players, deck, rules report, settings, activity.
  const seated = h(
    'div.ptl-seated',
    { hidden: true },
    watching,
    h(
      'div.ptl-room-grid',
      null,
      h('div.ptl-col.left', null, h('section.ptl-card.ptl-players', null, heading('Players', seatCount), seats, startBox), settings.element, activity),
      h('div.ptl-col.right', null, yourDeck, rulesSlot),
    ),
  );
  const element = h(
    'div.ptl.ptl-room',
    null,
    h(
      'header.ptl-topbar',
      null,
      brand(),
      h('span.ptl-spacer'),
      settingsButton(),
      h('button.ptl-btn.ghost', { type: 'button', onclick: () => options.onLeave() }, 'Leave room'),
    ),
    h(
      'section.ptl-card.ptl-codecard',
      null,
      h('span.ptl-label', null, 'Room code'),
      h('div.ptl-code-line', null, codeText, copy, copied),
      h('p.share.ptl-hint', null, shareHint(page, room)),
    ),
    joining,
    notice,
    errors,
    seated,
  );
  void (deck ? picker.show(deck) : picker.open());

  let shownLog = '';
  let seatedNow = false;
  return {
    element,
    update(view, connected, rules) {
      // A refusal shown while still waiting to be seated replaces "Joining room…" instead of sitting beside it.
      joining.hidden = view !== null || errors.childNodes.length > 0;
      seated.hidden = view === null;
      seatedNow = view !== null;
      if (!view) return;
      const rulesRoom = view.settings.mode === 'rules';
      const rows = seatRows(view);
      const open = Math.max(0, LIMITS.maxPlayers - rows.length);
      setChildren(seats, [
        ...rows.map((row) => seatPlate(row, rulesRoom)),
        ...Array.from({ length: open }, () => h('li.ptl-plate.open', null, h('span.ptl-avatar', { 'aria-hidden': 'true' }), h('span.ptl-plate-body', null, h('span.ptl-dim', null, 'Open seat')))),
      ]);
      setText(seatCount, `${rows.length} of ${LIMITS.maxPlayers} seats`);
      // Without a connection what the plates say may be out of date.
      seats.classList.toggle('stale', !connected);
      settings.update(view.settings, connected && !options.spectator);
      if (rulesRoom && rules) {
        if (!rulesLobby) {
          rulesLobby = createRulesLobby((file) => options.onOverrides?.(file));
          rulesSlot.replaceChildren(rulesLobby.element);
        }
        rulesLobby.update(view, rules, connected);
      }
      haveDeck = view.players.find((p) => p.seat === view.seat)?.hasDeck === true;
      if (haveDeck) refused.hidden = true;
      const state = startState(view);
      const offline = connected ? '' : ' Start works again once the connection is back.';
      setText(startText, state.text + offline);
      startText.classList.toggle('ready', state.canStart && connected);
      start.disabled = !state.canStart || !connected;
      start.title = start.disabled ? state.text + offline : 'Deal everyone in and begin';
      const notice = heldDeckNotice(view, picker.inForce);
      held.hidden = notice === null;
      setText(held, notice ?? '');
      const lines = view.log.slice(-LOG_SHOWN);
      if (lines.join('\n') !== shownLog) {
        shownLog = lines.join('\n');
        recent.replaceChildren(...lines.map((line) => h('div.log-line', null, line)));
      }
      activity.hidden = lines.length === 0;
    },
    showNotice(text) {
      notice.hidden = false;
      setText(notice, text);
    },
    showError(text) {
      // In the lobby, an error while this seat has no deck is almost always the deck being refused.
      if (seatedNow && !haveDeck && !options.spectator) {
        refused.hidden = false;
        setText(refused, 'Your deck was not taken: ' + text);
      }
      const line = h('p.form-error.ptl-alert.danger', { role: 'alert' }, text);
      errors.append(line);
      joining.hidden = true;
      setTimeout(() => {
        line.remove();
        joining.hidden = seatedNow || errors.childNodes.length > 0;
      }, ERROR_MS);
    },
  };
}
