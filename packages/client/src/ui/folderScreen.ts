// The first screen: choose (or reopen) the Cockatrice folder and load the card index.
//
// There are two ways to choose it. The folder picker can be remembered between visits, but exists
// only on https and localhost, and Chrome refuses some folders under AppData. The file input works
// everywhere, including the plain http address friends use, so it is always offered.
import { loadIndex, type CardIndex } from '../data/cardIndex.js';
import { hasRememberedFolder, pickCockatriceFolder, reopenCockatriceFolder, type DirHandleLike } from '../fs/cockatriceFolder.js';
import { dirFromFileList } from '../fs/fileListFolder.js';
import { h, setText } from './dom.js';
import { brand } from './lobbyKit.js';
import { folderTrouble, LOAD_STEPS, loadProgress } from './lobbyModel.js';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Draws the folder screen in `root` and resolves once a folder has loaded. The screen stays up.
 * `rejoining` is the room the player will be put back into afterwards.
 */
export function loadFromFolder(root: HTMLElement, options: { rejoining?: string | undefined } = {}): Promise<CardIndex> {
  return new Promise((resolve) => {
    const canPick = typeof (window as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
    const pick = h('button.ptl-btn.primary.big', { type: 'button', hidden: !canPick }, 'Choose Cockatrice folder');
    const browse = h(canPick ? 'button.ptl-btn' : 'button.ptl-btn.primary.big', { type: 'button' }, canPick ? 'Choose folder another way' : 'Choose Cockatrice folder');
    const reopen = h('button.ptl-btn', { type: 'button', hidden: true }, 'Use the last folder');
    const input = h('input', { type: 'file', hidden: true, multiple: true });
    input.setAttribute('webkitdirectory', '');

    // Progress: the steps, a bar for the file being read, and the loader's own lines below.
    const steps = LOAD_STEPS.map((label) => h('li.ptl-step', null, h('span.ptl-step-dot', { 'aria-hidden': 'true' }), label));
    const bar = h('span.ptl-bar-fill');
    const barBox = h('div.ptl-bar', { role: 'progressbar', 'aria-label': 'Loading your cards' }, bar);
    const status = h('pre.load-status');
    const progress = h(
      'div.ptl-progress',
      { hidden: true, 'aria-live': 'polite' },
      h('ol.ptl-steps', null, ...steps),
      barBox,
      h('p.ptl-hint', null, 'Pictures are not read now: each one is found the first time it is shown.'),
      status,
    );
    const troubleTitle = h('strong.ptl-alert-title');
    const troubleNext = h('p.ptl-alert-next');
    const troubleRaw = h('p.ptl-alert-raw');
    const trouble = h('div.ptl-alert.danger', { role: 'alert', hidden: true }, troubleTitle, troubleNext, troubleRaw);

    const setStep = (step: number, percent: number | null): void => {
      steps.forEach((el, i) => {
        el.classList.toggle('done', i < step);
        el.classList.toggle('now', i === step);
      });
      // A known percentage moves the bar; otherwise it shows the step's share and pulses.
      const shown = percent ?? Math.round((step / LOAD_STEPS.length) * 100);
      bar.style.width = `${Math.max(6, Math.min(100, step >= LOAD_STEPS.length ? 100 : shown))}%`;
      barBox.classList.toggle('busy', percent === null && step < LOAD_STEPS.length);
      barBox.setAttribute('aria-valuenow', String(shown));
    };
    const say = (line: string): void => {
      status.textContent = `${status.textContent ?? ''}${line}\n`.split('\n').slice(-8).join('\n');
      const at = loadProgress(line);
      if (at) setStep(at.step, at.percent);
    };
    const fail = (message: string): void => {
      const help = folderTrouble(message);
      setText(troubleTitle, help.title);
      setText(troubleNext, help.next);
      setText(troubleRaw, message);
      trouble.hidden = false;
    };

    root.replaceChildren(
      h(
        'div.ptl.ptl-center',
        null,
        h(
          'main.ptl-card.ptl-folder',
          null,
          brand('big'),
          h('p.ptl-lead', null, 'Play your group\'s own cards together, each from your own Cockatrice folder.'),
          options.rejoining ? h('p.ptl-alert.warn', null, `Choose your folder again to return to room ${options.rejoining}.`) : null,
          h('p.ptl-step-text', null, 'To start, choose your Cockatrice folder. Your cards, pictures and decks are read from it on this computer.'),
          h('div.ptl-actions.stack', null, pick, browse, reopen),
          trouble,
          progress,
          h(
            'details.ptl-help',
            { open: !canPick },
            h('summary', null, 'Where is my Cockatrice folder?'),
            h('p', null, 'It is usually here. Paste this into the folder window\'s address bar:'),
            h('p', null, h('code.ptl-path', null, '%LOCALAPPDATA%\\Cockatrice\\Cockatrice')),
            canPick ? h('p', null, 'If the browser will not open that folder, use "Choose folder another way".') : null,
            h(
              'p',
              null,
              'The browser may call this an "upload", but your files stay on your computer: nothing is sent to the server.',
            ),
            h(
              'p',
              null,
              'Chosen the other way, the page keeps a copy of the folder\'s file list. After you add or change a deck, reload this page and choose the folder again.',
            ),
          ),
          input,
        ),
      ),
    );

    let busy = false;
    const load = async (handle: DirHandleLike): Promise<void> => {
      if (busy) return;
      busy = true;
      pick.disabled = browse.disabled = reopen.disabled = true;
      status.textContent = '';
      trouble.hidden = true;
      progress.hidden = false;
      setStep(0, null);
      const began = performance.now();
      try {
        const index = await loadIndex(handle, say);
        say(`Loaded in ${((performance.now() - began) / 1000).toFixed(1)} s.`);
        for (const warning of index.warnings) say(`Warning: ${warning}`);
        resolve(index);
      } catch (error) {
        progress.hidden = true;
        fail(describe(error));
        busy = false;
        pick.disabled = browse.disabled = reopen.disabled = false;
      }
    };

    pick.addEventListener('click', () => {
      pickCockatriceFolder().then(load, (error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) fail(describe(error));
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
        fail(describe(error));
      }
    });
    reopen.addEventListener('click', () => {
      reopenCockatriceFolder().then(
        (handle) => (handle ? load(handle) : fail('Permission was not granted.')),
        (error: unknown) => fail(describe(error)),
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
