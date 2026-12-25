// The host's controls for the computer player, in a rules room before the start: seat it, choose its
// deck (a copy of yours until you say otherwise), how well it plays and whether it talks. Its deck
// goes to the server for its seat, just as yours goes for yours. docs/COMPUTER-PLAYER.md.
import { LIMITS, type BotInfo, type BotLevel, type BotMsg, type PlayerView } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { chunkCards, deckCardData } from '../net/rulesCards.js';
import { DeckPicker } from './deckPicker.js';
import { h, setText } from './dom.js';
import { heading } from './lobbyKit.js';
import { deckChoice, type DeckSelection } from './lobbyModel.js';

export const BOT_NAME = 'J.A.R.V.I.S.';

export const LEVELS: readonly { level: BotLevel; title: string; line: string }[] = [
  { level: 'gentle', title: 'Gentle', line: 'Misses things. For a first look at a new deck.' },
  { level: 'steady', title: 'Steady', line: 'Plays as well as it can.' },
];

/** The messages that give the computer player in `seat` this deck. */
export function deckMessages(seat: number, deck: DeckSelection, index: CardIndex): BotMsg[] {
  const { cards, commanders } = deckChoice(deck.summary, deck.commanders);
  const give = (msg: Extract<BotMsg, { op: 'give' }>['msg']): BotMsg => ({ t: 'bot', op: 'give', seat, msg });
  return [
    ...chunkCards(deckCardData({ cards, commanders }, index).cards).map((chunk, i) => give({ t: 'rulesCards', cards: chunk, ...(i === 0 ? { reset: true } : {}) })),
    give({ t: 'deck', cards, commanders }),
  ];
}

export interface BotPanelOptions {
  index: CardIndex;
  /** The host's own deck in force; null while there is none. */
  mine(): DeckSelection | null;
  send(m: BotMsg): void;
}

export interface BotPanel {
  element: HTMLElement;
  /** `bots` undefined: the server does not say, so it has no computer player to offer. */
  update(view: PlayerView, bots: readonly BotInfo[] | undefined, connected: boolean): void;
}

interface Row {
  element: HTMLElement;
  update(info: BotInfo, hasDeck: boolean, connected: boolean): void;
}

export function createBotPanel(options: BotPanelOptions): BotPanel {
  const { index, send } = options;
  /** By name, since seats move down when one is freed. */
  const rows = new Map<string, Row>();
  const list = h('div.ptl-bots');
  const add = h('button.ptl-btn.ptl-bot-add', { type: 'button', onclick: () => send({ t: 'bot', op: 'add' }) });
  const hint = h('p.ptl-hint');
  const element = h('section.ptl-card.ptl-botcard', { hidden: true }, heading('Computer player'), hint, list, add);

  function makeRow(name: string): Row {
    let seat = -1;
    /** Its own deck; null: a copy of the host's, whichever that is. */
    let own: DeckSelection | null = null;
    /** The deck last sent, so that each goes once. */
    let sent: DeckSelection | null = null;
    const playing = h('p.ptl-bot-deck');
    const copy = h('button.ptl-btn.ptl-bot-copy', { type: 'button' }, 'Copy my deck');
    const picker = new DeckPicker(index, (selection, byPlayer) => {
      if (!selection || !byPlayer) return;
      own = selection;
      deal(true);
    });
    const other = h('details.ptl-bot-decks', null, h('summary', null, 'Choose another deck'), picker.element);
    other.addEventListener('toggle', () => void (other.open && picker.inForce === null && picker.open()));
    copy.addEventListener('click', () => {
      own = null;
      other.open = false;
      deal(true);
    });
    const line = h('span.ptl-hint');
    const level = h('select', { 'aria-label': `How well ${name} plays` }, ...LEVELS.map((l) => h('option', { value: l.level }, l.title)));
    level.addEventListener('change', () => send({ t: 'bot', op: 'set', seat, level: level.value as BotLevel }));
    const talks = h('input', { type: 'checkbox' });
    talks.addEventListener('change', () => send({ t: 'bot', op: 'set', seat, quiet: !talks.checked }));
    const remove = h('button.ptl-btn.ghost.ptl-bot-remove', { type: 'button', onclick: () => send({ t: 'bot', op: 'remove', seat }) }, 'Remove');

    /** Sends the deck it should have, when it does not have it. */
    function deal(connected: boolean): void {
      const want = own ?? options.mine();
      setText(playing, want === null ? 'Choose your deck and it plays a copy of it, or choose one for it below.' : own ? `Playing ${own.summary.name}` : `Playing a copy of your deck, ${want.summary.name}`);
      copy.hidden = own === null;
      if (!connected || want === null || want === sent) return;
      sent = want;
      for (const m of deckMessages(seat, want, index)) send(m);
    }

    return {
      element: h(
        'div.ptl-bot',
        null,
        h('div.ptl-bot-top', null, h('strong', null, name), h('span.ptl-spacer'), remove),
        h('div.ptl-bot-settings', null, h('label', null, 'Plays ', level), line, h('label.ptl-bot-talks', null, talks, ' Makes remarks')),
        playing,
        h('div.ptl-actions', null, copy),
        other,
      ),
      update(info, hasDeck, connected) {
        seat = info.seat;
        level.value = info.level;
        setText(line, LEVELS.find((l) => l.level === info.level)?.line ?? '');
        talks.checked = !info.quiet;
        for (const control of [level, talks, remove, copy]) control.disabled = !connected;
        // A server that restarted has lost it.
        if (!connected && !hasDeck) sent = null;
        deal(connected);
      },
    };
  }

  return {
    element,
    update(view, bots, connected) {
      element.hidden = bots === undefined || view.seat !== 0 || view.started;
      if (element.hidden || bots === undefined) return;
      const names = new Map(bots.map((b) => [view.players.find((p) => p.seat === b.seat)?.name ?? BOT_NAME, b]));
      for (const [name, row] of [...rows]) {
        if (names.has(name)) continue;
        row.element.remove();
        rows.delete(name);
      }
      for (const [name, info] of names) {
        let row = rows.get(name);
        if (!row) {
          row = makeRow(name);
          rows.set(name, row);
          list.append(row.element);
        }
        row.update(info, view.players.find((p) => p.seat === info.seat)?.hasDeck === true, connected);
      }
      const full = view.players.length >= LIMITS.maxPlayers;
      add.hidden = full;
      add.disabled = !connected;
      setText(add, bots.length === 0 ? `Play against ${BOT_NAME}` : 'Add another');
      setText(hint, bots.length === 0 ? 'No one around? The computer can take a seat, to test a deck against.' : 'A game with a computer player is practice: it earns no XP and is not in your history.');
    },
  };
}
