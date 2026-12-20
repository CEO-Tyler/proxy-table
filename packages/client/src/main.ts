// The app entry: load the player's cards, then into the lobby.
import './ui/styles.css';
import { defaultStore } from './data/kvStore.js';
import { createSeatStore } from './net/seatStore.js';
import { loadFromFolder } from './ui/folderScreen.js';
import { enterLobby } from './ui/lobby.js';
import { Overrides } from './ui/overrides.js';

export async function startApp(root: HTMLElement): Promise<void> {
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
    enterLobby(fixtureServices(root));
    return;
  }
  const overrides = await Overrides.load(defaultStore());
  const index = await loadFromFolder(root, { rejoining: createSeatStore().session()?.room });
  enterLobby({ root, index, overrides });
}

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
void startApp(root);
