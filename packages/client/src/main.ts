// The app entry: load the player's cards, then into the lobby.
import './ui/styles.css';
import type { CardIndex } from './data/cardIndex.js';
import { defaultStore } from './data/kvStore.js';
import { isDesktopApp } from './net/serverAddress.js';
import { createSeatStore } from './net/seatStore.js';
import { openDeckEditor } from './ui/deckEditor/index.js';
import { startCosmetics } from './store/apply.js';
import { openStore } from './store/store.js';
import { openInventory } from './store/inventory.js';
import { openHub } from './progress/hub.js';
import { STARTERS, hasStoreKey, itemEntry } from '@proxytable/shared';
import { browserBacking, onProfile, openProfile, payGame, profile, profileState, useDeck, type ProfileBacking } from './progress/profile.js';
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
function storeOpener(): (show?: 'all' | 'owned') => void {
  let open = false;
  return (show = 'all') => {
    if (open) return;
    open = true;
    const layer = document.createElement('div');
    layer.className = 'store-layer';
    document.body.append(layer);
    openStore(layer, {
      show,
      onClose: () => {
        layer.remove();
        open = false;
      },
    });
  };
}

/** The main menu's card (level, XP, Pizza Rolls, inventory), the Store Key and the post-game tally. */
function progression(openShop: () => void, openDeckEditor: () => void) {
  return {
    storeLocked: () => !hasStoreKey(profile()),
    deck: useDeck,
    paid(result: Parameters<typeof payGame>[0]): void {
      const receipt = payGame(result);
      if (receipt) showReceipt(receipt);
    },
    onChange: (fn: () => void) => void onProfile(fn),
    card(): HTMLElement {
      const card = make('section', 'pg-card pg-head');
      const purse = make('b');
      const note = make('p', 'pg-dim');
      const say = (): void => {
        const { profile: p, problem } = profileState();
        const items = new Set([...STARTERS, ...p.owned.filter((id) => itemEntry(id))]).size;
        const waiting = p.chests.length + p.drafts.length;
        purse.textContent = `${p.rolls.toLocaleString('en-US')} Pizza Rolls · ${items.toLocaleString('en-US')} items${waiting ? ` · ${waiting} chest${waiting > 1 ? 's' : ''} waiting` : ''}`;
        note.textContent = problem ?? '';
        note.hidden = !problem;
      };
      say();
      const off = onProfile(() => (card.isConnected ? say() : off()));
      card.append(
        xpBar(),
        purse,
        button('ptl-btn', 'Inventory', () => {
          const layer = make('div', 'store-layer');
          document.body.append(layer);
          openInventory(layer, { onClose: () => layer.remove(), onShop: openShop, onDeckEditor: openDeckEditor });
        }),
        button('ptl-btn', 'XP & Challenges', () => {
          const layer = make('div', 'store-layer');
          document.body.append(layer);
          openHub(layer, () => layer.remove());
        }),
        note,
      );
      return card;
    },
  };
}

/** Where this player's profile is kept: a file in the desktop app, else this browser. */
async function profileBacking(): Promise<ProfileBacking> {
  if (!isDesktopApp()) return browserBacking();
  try {
    return await (await import('./desktop/profileFile.js')).profileFile();
  } catch (error) {
    const fail = (): Promise<never> => Promise.reject(error);
    return { read: fail, write: fail };
  }
}

export async function startApp(root: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  const demo = import.meta.env.DEV && params.has('demo');
  const fixtures = import.meta.env.DEV && params.has('fixtures');
  // Loaded before anything is drawn. Demo and fixtures never open it: they show the test profile.
  if (!demo && !fixtures) await openProfile(await profileBacking());
  startCosmetics();
  // The desktop app looks for a newer version while the cards load; a browser gets the server's copy anyway.
  if (isDesktopApp()) void import('./desktop/update.js').then(async (m) => m.offerUpdate(await m.shellUpdateDeps(), m.updateBar(document.body))).catch(() => {});
  // Demo and fixtures exist only on the dev server; production builds leave them out.
  if (demo) {
    const { startDemo } = await import('./demo/demo.js');
    startDemo(root, { lobby: params.get('demo') === 'lobby', rules: params.get('demo') === 'rules' });
    return;
  }
  if (fixtures) {
    // The real lobby and game server, with invented cards and decks instead of a Cockatrice folder.
    const { fixtureServices } = await import('./demo/fixtures.js');
    const services = fixtureServices(root);
    const shop = storeOpener();
    const editor = deckEditorOpener(services.index);
    enterLobby({ ...services, onDeckEditor: editor, onStore: shop, progression: progression(shop, editor) });
    return;
  }
  const shop = storeOpener();
  const overrides = await Overrides.load(defaultStore());
  const rejoining = createSeatStore().session()?.room;
  // The desktop app keeps its own card folder, kept up to date from the group's shared one; a browser reads the player's Cockatrice folder.
  if (isDesktopApp()) {
    const desktop = await import('./desktop/startScreen.js');
    const index = await desktop.prepareLibrary(root, { rejoining });
    const hosting = await import('./desktop/hostCard.js');
    // While this computer hosts, its own server comes first; otherwise the group's hosts in their order.
    const editor = deckEditorOpener(index);
    const lobby = enterLobby({ root, index, overrides, onDeckEditor: editor, onStore: shop, progression: progression(shop, editor), hosts: () => [...hosting.ownServer(), ...desktop.savedHosts()], homeExtra: desktop.libraryRow });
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
  const editor = deckEditorOpener(index);
  enterLobby({ root, index, overrides, onDeckEditor: editor, onStore: shop, progression: progression(shop, editor) });
}

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
void startApp(root);
