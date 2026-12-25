// The player's side of being watched: whether watchers may see the hand (off until ticked in
// Settings), and which card the player is pointing at, sent only while somebody is watching.
import type { ClientMsg, ServerMsg } from '@proxytable/shared';
import { onServerMessage } from '../net/serverBus.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { h } from './dom.js';
import { registerSettingsSection } from './settingsDialog.js';

export const SHARE_PREF = 'watch.share';
/** At most one pointing message in this long: well inside the server's limit. */
const GAP_MS = 150;

const sharing = (): boolean => getPref<unknown>(SHARE_PREF, false) === true;

export function createWatchShare(now: () => number = Date.now) {
  /** Set while this page holds a seat. */
  let send: ((m: ClientMsg) => boolean) | null = null;
  let watchers = 0;
  let wanted: string | null = null;
  let told: string | null = null;
  let toldAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush(): void {
    clearTimeout(timer);
    timer = undefined;
    if (!send || watchers === 0 || wanted === told) return;
    const wait = toldAt + GAP_MS - now();
    if (wait > 0) {
      timer = setTimeout(flush, wait);
      return;
    }
    if (!send({ t: 'point', iid: wanted })) return;
    told = wanted;
    toldAt = now();
  }

  const off = onPref(SHARE_PREF, () => void send?.({ t: 'share', on: sharing() }));

  return {
    onServerMessage(message: ServerMsg | { t: 'spectator' }, sender: (m: ClientMsg) => boolean): void {
      if (message.t === 'seat') {
        send = sender;
        watchers = 0;
        told = null;
        send({ t: 'share', on: sharing() });
      } else if (message.t === 'spectator') send = null;
      else if (message.t === 'room') {
        // A new watcher has not been told where the pointer is.
        if (message.spectators > watchers) told = null;
        watchers = message.spectators;
        flush();
      }
    },
    point(iid: string | null): void {
      wanted = iid;
      flush();
    },
    destroy(): void {
      clearTimeout(timer);
      off();
    },
  };
}

const share = createWatchShare();
onServerMessage(share.onServerMessage);

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  const cardAt = (target: EventTarget | null): string | null => (target as Element | null)?.closest?.<HTMLElement>('[data-iid]')?.dataset.iid ?? null;
  document.addEventListener('mouseover', (e) => share.point(cardAt(e.target)));
}

registerSettingsSection({
  id: 'watchers',
  title: 'Watchers',
  group: 'board',
  order: 40,
  render(body) {
    const box = h('input', { type: 'checkbox', checked: sharing() });
    box.addEventListener('change', () => setPref(SHARE_PREF, box.checked));
    body.append(
      h('label.check', null, box, 'Let watchers see my hand'),
      h('p.muted', null, 'Anyone can watch a room, an opponent with a second window included. Watchers can always see which table card you point at; with this ticked, your hand too.'),
    );
  },
});
