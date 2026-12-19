// The first screen: choose (or reopen) the Cockatrice folder and load the card index.
import { loadIndex, type CardIndex } from '../data/cardIndex.js';
import { hasRememberedFolder, pickCockatriceFolder, reopenCockatriceFolder, type DirHandleLike } from '../fs/cockatriceFolder.js';
import { h } from './dom.js';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Draws the folder screen in `root` and resolves once a folder has loaded. The screen stays up. */
export function loadFromFolder(root: HTMLElement): Promise<CardIndex> {
  return new Promise((resolve) => {
    const status = h('pre.load-status');
    const pick = h('button.btn.accent', { type: 'button' }, 'Choose Cockatrice folder');
    const reopen = h('button.btn', { type: 'button', hidden: true }, 'Use the last folder');
    const say = (line: string): void => {
      status.textContent = `${status.textContent ?? ''}${line}\n`.split('\n').slice(-12).join('\n');
    };
    root.replaceChildren(
      h(
        'div.start-screen',
        null,
        h('h1', null, 'Proxy Table'),
        h('p', null, 'Choose your Cockatrice folder to load your cards and decks. Nothing in it is uploaded.'),
        h('p.start-actions', null, pick, reopen),
        status,
      ),
    );

    let busy = false;
    const load = async (handle: DirHandleLike): Promise<void> => {
      if (busy) return;
      busy = true;
      pick.disabled = reopen.disabled = true;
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
        pick.disabled = reopen.disabled = false;
      }
    };

    pick.addEventListener('click', () => {
      pickCockatriceFolder().then(load, (error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) say(`Error: ${describe(error)}`);
      });
    });
    reopen.addEventListener('click', () => {
      reopenCockatriceFolder().then(
        (handle) => (handle ? load(handle) : say('Permission was not granted.')),
        (error: unknown) => say(`Error: ${describe(error)}`),
      );
    });

    // Load the last folder straight away if the browser still allows it; otherwise offer it.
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
