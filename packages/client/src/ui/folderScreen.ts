// The first screen: choose (or reopen) the Cockatrice folder and load the card index.
//
// There are two ways to choose it. The folder picker can be remembered between visits, but exists
// only on https and localhost, and Chrome refuses some folders under AppData. The file input works
// everywhere, including the plain http address friends use, so it is always offered.
import { loadIndex, type CardIndex } from '../data/cardIndex.js';
import { hasRememberedFolder, pickCockatriceFolder, reopenCockatriceFolder, type DirHandleLike } from '../fs/cockatriceFolder.js';
import { dirFromFileList } from '../fs/fileListFolder.js';
import { h } from './dom.js';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Draws the folder screen in `root` and resolves once a folder has loaded. The screen stays up.
 * `rejoining` is the room the player will be put back into afterwards.
 */
export function loadFromFolder(root: HTMLElement, options: { rejoining?: string | undefined } = {}): Promise<CardIndex> {
  return new Promise((resolve) => {
    const canPick = typeof (window as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
    const status = h('pre.load-status');
    const pick = h('button.btn.accent', { type: 'button', hidden: !canPick }, 'Choose Cockatrice folder');
    const browse = h(canPick ? 'button.btn' : 'button.btn.accent', { type: 'button' }, canPick ? 'Choose folder another way' : 'Choose Cockatrice folder');
    const reopen = h('button.btn', { type: 'button', hidden: true }, 'Use the last folder');
    const input = h('input', { type: 'file', hidden: true, multiple: true });
    input.setAttribute('webkitdirectory', '');
    const say = (line: string): void => {
      status.textContent = `${status.textContent ?? ''}${line}\n`.split('\n').slice(-12).join('\n');
    };
    root.replaceChildren(
      h(
        'div.start-screen',
        null,
        h('h1', null, 'Proxy Table'),
        options.rejoining ? h('p.warn-text', null, `Choose your folder again to return to room ${options.rejoining}.`) : null,
        h('p', null, 'Choose your Cockatrice folder to load your cards and decks. It is usually here (paste it into the folder window):'),
        h('p', null, h('code.path', null, '%LOCALAPPDATA%\\Cockatrice\\Cockatrice')),
        h('p.start-actions', null, pick, browse, reopen),
        h(
          'p.muted',
          null,
          `${canPick ? 'If the browser will not open that folder, use "Choose folder another way". ' : ''}` +
            'The browser may call this an "upload", but your files stay on your computer: nothing is sent to the server.' +
            ' Chosen this way, the page keeps a copy of the folder\'s file list, so after you add or change a deck, reload this page and choose the folder again.',
        ),
        input,
        status,
      ),
    );

    let busy = false;
    const load = async (handle: DirHandleLike): Promise<void> => {
      if (busy) return;
      busy = true;
      pick.disabled = browse.disabled = reopen.disabled = true;
      status.textContent = '';
      const began = performance.now();
      try {
        const index = await loadIndex(handle, say);
        say(`Loaded in ${((performance.now() - began) / 1000).toFixed(1)} s.`);
        for (const warning of index.warnings) say(`Warning: ${warning}`);
        resolve(index);
      } catch (error) {
        say(`Error: ${describe(error)}`);
        busy = false;
        pick.disabled = browse.disabled = reopen.disabled = false;
      }
    };

    pick.addEventListener('click', () => {
      pickCockatriceFolder().then(load, (error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) say(`Error: ${describe(error)}`);
      });
    });
    browse.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      if (!input.files || input.files.length === 0) return;
      try {
        const folder = dirFromFileList(input.files);
        // Cleared so that choosing the same folder again (after a mistake) fires `change` again.
        input.value = '';
        void load(folder);
      } catch (error) {
        say(`Error: ${describe(error)}`);
      }
    });
    reopen.addEventListener('click', () => {
      reopenCockatriceFolder().then(
        (handle) => (handle ? load(handle) : say('Permission was not granted.')),
        (error: unknown) => say(`Error: ${describe(error)}`),
      );
    });

    // Load the last folder straight away if the browser still allows it; otherwise offer it.
    if (!canPick) return;
    reopenCockatriceFolder({ prompt: false }).then(
      (handle) => (handle ? load(handle) : undefined),
      () => undefined,
    );
    hasRememberedFolder().then(
      (remembered) => (reopen.hidden = !remembered),
      () => undefined,
    );
  });
}
