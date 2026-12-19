// Temporary data-layer check page. Task 10 replaces this with the real client; until then it lets you
// pick the Cockatrice folder, see how long the index takes, and look at a deck's card art.
import { cardRefForEntry, loadIndex, type CardIndex } from './data/cardIndex.js';
import { imageUrl } from './data/imageResolver.js';
import { hasRememberedFolder, pickCockatriceFolder, reopenCockatriceFolder } from './fs/cockatriceFolder.js';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
root.innerHTML = `
  <h1>Proxy Table</h1>
  <p>Data layer check: choose your Cockatrice folder to load the card index.</p>
  <p><button id="pick">Choose Cockatrice folder</button> <button id="reopen" hidden>Use the last folder</button></p>
  <pre id="status"></pre>
  <p><select id="decks" hidden></select></p>
  <div id="cards" style="display:flex;flex-wrap:wrap;gap:8px"></div>`;

function find<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}
const status = find<HTMLPreElement>('status');
const deckSelect = find<HTMLSelectElement>('decks');
const cards = find<HTMLDivElement>('cards');
const reopenButton = find<HTMLButtonElement>('reopen');

let index: CardIndex | undefined;

function say(line: string): void {
  status.textContent = `${status.textContent ?? ''}${line}\n`.split('\n').slice(-12).join('\n');
}

async function start(handle: FileSystemDirectoryHandle): Promise<void> {
  status.textContent = '';
  cards.replaceChildren();
  index?.dispose();
  const began = performance.now();
  try {
    index = await loadIndex(handle, say);
    say(`Loaded in ${((performance.now() - began) / 1000).toFixed(1)} s.`);
    for (const warning of index.warnings) say(`Warning: ${warning}`);
    const decks = await index.listDecks();
    deckSelect.replaceChildren(...decks.map((deck) => new Option(deck.name, deck.file)));
    deckSelect.hidden = decks.length === 0;
    if (decks[0]) await showDeck(decks[0].file);
  } catch (error) {
    say(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function showDeck(file: string): Promise<void> {
  const current = index;
  if (!current) return;
  cards.replaceChildren();
  try {
    const deck = await current.loadDeck(file);
    const seen = new Set<string>();
    for (const entry of deck.entries) {
      if (seen.has(entry.name) || seen.size >= 40) continue;
      seen.add(entry.name);
      const figure = document.createElement('figure');
      figure.style.cssText = 'margin:0;width:150px;font:12px sans-serif';
      const caption = figure.appendChild(document.createElement('figcaption'));
      caption.textContent = entry.name;
      cards.append(figure);
      void imageUrl(current, cardRefForEntry(entry)).then((url) => {
        if (!url) {
          caption.textContent = `${entry.name} (no art)`;
          return;
        }
        const picture = new Image();
        picture.width = 150;
        picture.alt = entry.name;
        picture.src = url;
        picture.onerror = () => {
          picture.remove();
          caption.textContent = `${entry.name} (art failed to load)`;
        };
        figure.prepend(picture);
      }).catch(() => {
        caption.textContent = `${entry.name} (no art)`;
      });
    }
  } catch (error) {
    say(`Error: ${error instanceof Error ? error.message : String(error)}`);
  }
}

find('pick').addEventListener('click', () => {
  pickCockatriceFolder().then(start, (error: unknown) => {
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      say(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
});
reopenButton.addEventListener('click', () => {
  void reopenCockatriceFolder().then((handle) => (handle ? start(handle) : say('Permission was not granted.')));
});
deckSelect.addEventListener('change', () => void showDeck(deckSelect.value));

// Offer the folder from the last visit; load it straight away if the browser still allows it.
void reopenCockatriceFolder({ prompt: false }).then((handle) => {
  if (handle) void start(handle);
});
void hasRememberedFolder().then((remembered) => {
  reopenButton.hidden = !remembered;
});
