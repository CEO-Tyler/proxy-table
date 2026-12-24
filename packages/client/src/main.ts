// The app entry: load the player's cards, then into the lobby.
import './ui/styles.css';
import type { CardIndex } from './data/cardIndex.js';
import { defaultStore } from './data/kvStore.js';
import { isDesktopApp } from './net/serverAddress.js';
import { createSeatStore } from './net/seatStore.js';
import { openDeckEditor } from './ui/deckEditor/index.js';
import { startCosmetics } from './store/apply.js';
import { openStore } from './store/store.js';
import { openHub } from './progress/hub.js';
import { hasStoreKey } from './progress/state.js';
import { button, make, showReceipt, xpBar } from './progress/ui.js';
import { loadFromFolder } from './ui/folderScreen.js';
import { enterLobby } from './ui/lobby.js';
import { Overrides } from './ui/overrides.js';

/**
 * The home screen's Deck editor button: the editor opens over the whole window and the home screen,
 * with its live room list, is still there underneath when the player comes back.
 */
function deckEditorOpener(index: CardIndex): () => void {
  let open = false;
  return () => {
    if (open) return;
    open = true;
    const layer = document.createElement('div');
    layer.className = 'deck-editor-layer';
    layer.style.cssText = 'position:fixed;inset:0;z-index:50;background:var(--pt-bg,#0d1017)';
    document.body.append(layer);
    openDeckEditor(layer, {
      index,
      onClose: () => {
        layer.remove();
        open = false;
      },
    });
  };
}

/** The store, over the lobby the same way the deck editor is. */
function storeOpener(): () => void {
  let open = false;
  return () => {
    if (open) return;
    open = true;
    const layer = document.createElement('div');
    layer.className = 'store-layer';
    document.body.append(layer);
    openStore(layer, {
      onClose: () => {
        layer.remove();
        open = false;
      },
    });
  };
}

/** Level, XP bar, the challenge screen, the Store Key and the post-game tally. */
function progression() {
  return {
    storeLocked: () => !hasStoreKey(),
    paid: showReceipt,
    card(): HTMLElement {
      const card = make('section', 'pg-card pg-head');
      card.append(
        xpBar(),
        button('ptl-btn', 'XP & Challenges', () => {
          const layer = make('div', 'store-layer');
          document.body.append(layer);
          openHub(layer, () => layer.remove());
        }),
      );
      return card;
    },
  };
}

export async function startApp(root: HTMLElement): Promise<void> {
  startCosmetics();
  // The desktop app looks for a newer version while the cards load; a browser gets the server's copy anyway.
  if (isDesktopApp()) void import('./desktop/update.js').then(async (m) => m.offerUpdate(await m.shellUpdateDeps(), m.updateBar(document.body))).catch(() => {});
  const params = new URLSearchParams(location.search);
  // Demo and fixtures exist only on the dev server; production builds leave them out.
  if (import.meta.env.DEV && params.has('demo')) {
    const { startDemo } = await import('./demo/demo.js');
    startDemo(root, { lobby: params.get('demo') === 'lobby', rules: params.get('demo') === 'rules' });
    return;
  }
  if (import.meta.env.DEV && params.has('fixtures')) {
    // The real lobby and game server, with invented cards and decks instead of a Cockatrice folder.
    const { fixtureServices } = await import('./demo/fixtures.js');
    const services = fixtureServices(root);
    enterLobby({ ...services, onDeckEditor: deckEditorOpener(services.index), onStore: storeOpener(), progression: progression() });
    return;
  }
  const overrides = await Overrides.load(defaultStore());
  const rejoining = createSeatStore().session()?.room;
  // The desktop app keeps its own card folder, kept up to date from the group's shared one; a browser reads the player's Cockatrice folder.
  if (isDesktopApp()) {
    const desktop = await import('./desktop/startScreen.js');
    const index = await desktop.prepareLibrary(root, { rejoining });
    const hosting = await import('./desktop/hostCard.js');
    // While this computer hosts, its own server comes first; otherwise the group's hosts in their order.
    const lobby = enterLobby({ root, index, overrides, onDeckEditor: deckEditorOpener(index), onStore: storeOpener(), progression: progression(), hosts: () => [...hosting.ownServer(), ...desktop.savedHosts()], homeExtra: desktop.libraryRow });
    let hostingNow = false;
    const host = hosting.theHosting(desktop.savedHosts);
    host.onChange(() => {
      const on = host.state.step === 'on';
      if (on !== hostingNow) lobby.findServer();
      hostingNow = on;
    });
    return;
  }
  const index = await loadFromFolder(root, { rejoining });
  enterLobby({ root, index, overrides, onDeckEditor: deckEditorOpener(index), onStore: storeOpener(), progression: progression() });
}

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
void startApp(root);
