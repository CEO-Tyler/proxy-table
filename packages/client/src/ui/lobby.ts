// From "cards loaded" to playing: the join form, the waiting room, the table, and back. All game
// state comes from the server; this only decides which screen shows the latest view.
import type { CardIndex } from '../data/cardIndex.js';
import { connect, serverUrl } from '../net/connection.js';
import { createRoomClient, type RoomClient } from '../net/roomClient.js';
import type { OverrideFile } from '@proxytable/rules';
import { deckCardData } from '../net/rulesCards.js';
import { adaptView, deckRefs, withEngineCards } from './rules/adapter.js';
import { RulesController } from './rules/controller.js';
import { noteSend } from '../net/serverBus.js';
import { browserStrings, createSeatStore, type SavedSession } from '../net/seatStore.js';
import { h } from './dom.js';
import { brand } from './lobbyKit.js';
import { createJoinForm, type JoinRequest } from './joinForm.js';
import { deckChoice, selectDeck, type DeckSelection } from './lobbyModel.js';
import { createNetBanner } from './netBanner.js';
import { holdHandAnimation } from './opponentHand.js';
import type { Overrides } from './overrides.js';
import { disposeTable, renderTable, tableNotice } from './table.js';
import { createWaitingRoom, type WaitingRoom } from './waitingRoom.js';

const NAME_KEY = 'proxytable:name';
const DECK_KEY = 'proxytable:deck';

export interface LobbyServices {
  root: HTMLElement;
  index: CardIndex;
  overrides: Overrides;
}

export function enterLobby({ root, index, overrides }: LobbyServices): void {
  const seats = createSeatStore();
  const preferences = browserStrings('localStorage');
  const prefer = (key: string, value: string): void => {
    try {
      preferences.setItem(key, value);
    } catch {
      // Only a convenience.
    }
  };

  let client: RoomClient | null = null;
  let waiting: WaitingRoom | null = null;
  let atTable = false;
  let deck: DeckSelection | null = null;
  let playerName = '';
  /** The rules game being shown, in a room played with the rules engine. */
  let rulesGame: RulesController | null = null;
  /** The card index of a rules game, which also knows what the engine reads on cards the index lacks. */
  let rulesIndex: CardIndex | null = null;
  const banner = createNetBanner(document.body, { retry: () => client?.retry(), leave: () => leave() });

  function closeTable(): void {
    if (atTable) disposeTable(root);
    atTable = false;
  }

  function showJoin(last?: SavedSession | null, error?: string, leftRoom?: string): void {
    closeTable();
    waiting = null;
    banner.hide();
    root.replaceChildren(
      createJoinForm({
        index,
        initial: {
          name: last?.name ?? (playerName || (preferences.getItem(NAME_KEY) ?? '')),
          room: last?.room ?? '',
          deckFile: deck?.file ?? last?.deckFile ?? preferences.getItem(DECK_KEY),
          commanders: deck?.commanders ?? (last?.deckFile ? last.commanders : undefined),
        },
        error,
        leftRoom,
        onJoin: (request: JoinRequest) => {
          if (request.spectate) return join(request.room, '', null, { spectate: true });
          prefer(NAME_KEY, request.name);
          join(request.room, request.name, request.deck, request.mode ? { mode: request.mode } : {});
        },
      }),
    );
  }

  function remember(room: string): void {
    if (deck) prefer(DECK_KEY, deck.file);
    seats.saveSession({ room, name: playerName, deckFile: deck?.file ?? null, commanders: deck?.commanders ?? [] });
  }

  function showWaitingRoom(room: string): void {
    closeTable();
    waiting = createWaitingRoom({
      index,
      room,
      page: location,
      deck,
      spectator: client?.spectator === true,
      onOverrides: (file) => void client?.send({ t: 'rulesOverrides', file: file as OverrideFile | null }),
      onStart: () => client?.send({ t: 'start' }),
      onDeck: (selection) => {
        deck = selection;
        remember(room);
        client?.setDeck(deckChoice(selection.summary, selection.commanders));
      },
      onSettings: (change) => void client?.send({ t: 'settings', ...change }),
      onLeave: () => leave(),
    });
    root.replaceChildren(waiting.element);
  }

  function render(): void {
    if (!client) return;
    const { view, status, room } = client;
    banner.show(status);
    if (status.state !== 'joined') holdHandAnimation();
    // A join the server refused before showing anything: back to the form with its reason.
    if (status.state === 'refused' && !view) {
      const last = seats.session();
      drop();
      return showJoin(last, status.text);
    }
    const rulesView = client.rules.view;
    // A rules game is drawn once the engine's first view is in (it follows the start's state).
    if (view?.started && (view.settings.mode !== 'rules' || rulesView)) {
      waiting = null;
      atTable = true;
      let shown = view;
      let rules: RulesController | undefined;
      if (view.settings.mode === 'rules' && rulesView) {
        rulesGame ??= new RulesController(client, { card: (name) => index.byName.get(name) });
        rules = rulesGame;
        const game = rulesGame;
        rulesIndex ??= withEngineCards(index, () => game.view);
        const mine = rulesView.viewer === null ? [] : [...(deck?.summary.cards ?? [])];
        shown = adaptView(view, rulesView, { refs: deckRefs(rulesView.viewer, mine), tax: rules.tax, commanderSeats: rules.commanderSeats });
      }
      renderTable(shown, {
        index: rules && rulesIndex ? rulesIndex : index,
        overrides,
        root,
        send: (m) => void (client ? client.send(m) : noteSend(false)),
        title: client.spectator ? `Watching room ${room}` : `Room ${room}`,
        ...(rules ? { rules } : {}),
        onLeave: () => {
          const why = client?.spectator
            ? 'Stop watching this game?'
            : rules
              ? 'Leave this game? Your seat is kept: join the same room with the same name to return. While you are away the game answers for you after a while. To give up for good, use Concede.'
              : 'Leave this game? Your seat is kept: join the same room with the same name to return.';
          if (window.confirm(why)) leave();
        },
      });
      return;
    }
    // Still before the start.
    if (!waiting) showWaitingRoom(room);
    waiting!.update(view, status.state === 'joined', client.rules);
    if (client.notice !== null) waiting!.showNotice(client.notice);
  }

  function join(room: string, name: string, selection: DeckSelection | null, how: { mode?: 'rules'; spectate?: true } = {}): void {
    drop();
    deck = selection;
    playerName = name;
    if (!how.spectate) remember(room);
    client = createRoomClient(
      connect(serverUrl(location), room, name, { seats, ...how }),
      deck ? deckChoice(deck.summary, deck.commanders) : null,
      seats,
      { cardData: (d) => deckCardData(d, index).cards },
    );
    client.onChange(render);
    client.onError((text) => (atTable ? tableNotice(text, root) : waiting?.showError(text)));
    showWaitingRoom(room);
    render();
  }

  /** Forgets the connection and the room to return to. In a game the seat key stays; a lobby seat is given up. */
  function drop(): void {
    rulesGame?.destroy();
    rulesGame = null;
    rulesIndex = null;
    client?.leave();
    client = null;
    seats.clearSession();
  }

  function leave(): void {
    const last = seats.session();
    const leftRoom = client?.view?.started ? client.room : undefined;
    drop();
    showJoin(last, undefined, leftRoom);
  }

  /** After a refresh: straight back to the same seat. The deck only matters if the server lost it. */
  async function rejoin(session: SavedSession): Promise<void> {
    root.replaceChildren(h('div.ptl.ptl-center', null, h('div.ptl-card.ptl-returning', null, brand('big'), h('p.ptl-lead', null, `Returning to room ${session.room}…`))));
    const selection = session.deckFile ? await selectDeck(index, session.deckFile, session.commanders).catch(() => null) : null;
    join(session.room, session.name, selection);
  }

  const session = seats.session();
  if (session && seats.seatKey(session.room) !== undefined) void rejoin(session);
  else showJoin(session);
}
