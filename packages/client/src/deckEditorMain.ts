// A page of its own for the deck editor (deck-editor.html), for checking it before the main menu has
// its button: the same folder screen as the app, then the editor. With ?fixtures (dev server only)
// it uses the invented cards and decks instead of a Cockatrice folder; "Back" then shows the join
// form's deck picker, to see My decks listed there.
import './ui/styles.css';
import { startCosmetics } from './store/apply.js';
import { withMyDecks, type CardIndex } from './data/cardIndex.js';
import { DeckPicker } from './ui/deckPicker.js';
import { openDeckEditor } from './ui/deckEditor/index.js';
import { h } from './ui/dom.js';
import { loadFromFolder } from './ui/folderScreen.js';

async function start(root: HTMLElement): Promise<void> {
  startCosmetics();
  const params = new URLSearchParams(location.search);
  let index: CardIndex;
  if (import.meta.env.DEV && params.has('fixtures')) {
    const { fixtureIndex } = await import('./demo/fixtures.js');
    index = withMyDecks(fixtureIndex());
  } else {
    index = await loadFromFolder(root, {});
  }
  const showEditor = (): void => {
    root.replaceChildren();
    openDeckEditor(root, { index, onClose: showPicker });
  };
  // What the join form shows: the same deck picker, on the same index.
  const showPicker = (): void => {
    const said = h('p.ptl-hint', { id: 'picked' }, 'No deck chosen.');
    const picker = new DeckPicker(index, (selection) => {
      said.textContent = selection ? 'Chosen: ' + selection.summary.name + ' (' + selection.summary.cards.length + ' cards, ' + selection.commanders.map((c) => c.name).join(' & ') + ')' : 'No deck chosen.';
    });
    root.replaceChildren(
      h(
        'div.ptl',
        { style: { maxWidth: '640px', margin: '24px auto', padding: '0 16px' } },
        h('h1', null, 'Deck picker (as in the join form)'),
        h('p', null, h('button.btn', { type: 'button', onclick: showEditor }, 'Open the deck editor')),
        picker.element,
        said,
      ),
    );
    void picker.open();
  };
  if (params.has('picker')) showPicker();
  else showEditor();
}

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
void start(root);
