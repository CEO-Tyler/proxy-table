// Rules demo (`?demo=rules` on the Vite dev server): a rules game against a computer player, with
// the server's own room and rules host run in the page (localRulesRoom.ts) and the fixture decks.
// You are seat 0; the other seat gives the game's default answer to everything after a short pause.
import { cardRefForEntry } from '../data/cardIndex.js';
import { createRoomClient } from '../net/roomClient.js';
import { deckCardData } from '../net/rulesCards.js';
import { deckChoice, summarizeDeck } from '../ui/lobbyModel.js';
import { adaptView, deckRefs, tokenEntries } from '../ui/rules/adapter.js';
import { RulesController } from '../ui/rules/controller.js';
import { Overrides, renderTable } from '../ui/table.js';
import { h } from '../ui/dom.js';
import type { Action, SeatView } from '@proxytable/rules';
import type { CardRef } from '@proxytable/shared';
import { demoIndex } from './demoCards.js';
import { FIXTURE_DECKS } from './fixtures.js';
import { LocalRulesRoom, seededRng } from './localRulesRoom.js';

const DECK_FILES = Object.keys(FIXTURE_DECKS);
const BOT_DELAY_MS = 400;

/** The deck choice (as the lobby sends it) for fixture deck i. */
export function fixtureDeck(i: number) {
  const index = demoIndex();
  const file = DECK_FILES[i % DECK_FILES.length]!;
  const list = FIXTURE_DECKS[file]!;
  const summary = summarizeDeck(file, list, index);
  const commanders = list.entries.filter((e) => e.zone === 'commander').map(cardRefForEntry);
  return deckChoice(summary, commanders);
}

/** What a player who always takes the default does: the prompt's default, cancel an unpayable cost, else pass. */
export function defaultMove(v: SeatView): Action | null {
  const p = v.myPrompt;
  if (p) return p.body.k === 'pay' && p.body.plan === null ? { t: 'cancel' } : { t: 'answer', prompt: p.id, answer: p.default };
  return v.myActions.find((x) => x.action.t === 'pass')?.action ?? null;
}

export function startRulesDemo(root: HTMLElement, images: (ref: CardRef) => Promise<string | null>): void {
  const index = demoIndex();
  const room = new LocalRulesRoom({ rng: seededRng(Date.now() % 100000) });
  const cardData = (d: { cards: readonly CardRef[]; commanders: readonly CardRef[] }) => deckCardData(d, index).cards;
  const mine = fixtureDeck(0);
  // A name of its own, not "You": the log speaks of each player by name ("Ann shuffles their library").
  const you = createRoomClient(room.connect('Ann'), mine, undefined, { cardData });
  const bot = createRoomClient(room.connect('Bob (computer)'), fixtureDeck(1), undefined, { cardData });
  const rules = new RulesController(you, { card: (name) => index.byName.get(name) });
  const botRules = new RulesController(bot, {});

  let botTimer: ReturnType<typeof setTimeout> | undefined;
  bot.onChange(() => {
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      const v = bot.rules.view;
      if (!v || v.result || !v.waiting.some((w) => w.seat === v.viewer)) return;
      const move = defaultMove(v);
      if (move) botRules.act(move);
    }, BOT_DELAY_MS);
  });

  const overrides = new Overrides(null);
  const tokenEntry = tokenEntries(index);
  const draw = (): void => {
    const roomView = you.view;
    const sv = you.rules.view;
    if (!roomView || !sv) {
      root.replaceChildren(h('p.pad', null, 'Starting the rules demo…'));
      return;
    }
    const shown = adaptView(roomView, sv, { refs: deckRefs(sv.viewer, mine.cards), tax: rules.tax, commanderSeats: rules.commanderSeats, tokenEntry });
    renderTable(shown, { index, overrides, root, images, title: 'Rules demo · no server', send: (m) => void you.send(m), rules });
  };
  you.onChange(draw);
  draw();
  // Both decks are in once their card data and deck messages have gone through; then start.
  setTimeout(() => you.send({ t: 'start' }), 50);
  (window as { proxyTableDemo?: unknown }).proxyTableDemo = { room, you, bot, rules };
}
