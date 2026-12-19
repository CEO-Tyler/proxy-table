// The app entry. `startApp()` is the seam the lobby and networking (Task 11) extend.
import './ui/styles.css';
import type { CardIndex } from './data/cardIndex.js';
import { defaultStore } from './data/kvStore.js';
import { h } from './ui/dom.js';
import { loadFromFolder } from './ui/folderScreen.js';
import { Overrides } from './ui/overrides.js';

/** What the app has once the player's cards are loaded. */
export interface AppServices {
  root: HTMLElement;
  index: CardIndex;
  overrides: Overrides;
}

export async function startApp(root: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  // Demo mode exists only on the dev server; production builds leave it out.
  if (import.meta.env.DEV && params.has('demo')) {
    const { startDemo } = await import('./demo/demo.js');
    startDemo(root, { lobby: params.get('demo') === 'lobby' });
    return;
  }
  const overrides = await Overrides.load(defaultStore());
  const index = await loadFromFolder(root);
  enterLobby({ root, index, overrides });
}

// ---- TASK 11: lobby and networking ---------------------------------------------------------
// Replace this body with the lobby (deck and commander choice, room code, connection). Then, for
// each server message: `state` -> renderTable(view, { index, overrides, root, send, title }) from
// './ui/table.js'; `error` -> tableNotice(text, root). Call disposeTable(root) on leaving.
function enterLobby({ root, index }: AppServices): void {
  const count = index.byName.size.toLocaleString('en-US');
  root.firstElementChild?.append(h('p', null, `${count} cards ready. The lobby (rooms and deck choice) is not built yet.`));
}

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
void startApp(root);
