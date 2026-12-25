// The player's side of being watched: whether watchers may see the hand (off until ticked in
// Settings), and where the player's mouse is on the table, sent only while somebody is watching.
import type { Aim, ClientMsg, ServerMsg } from '@proxytable/shared';
import { onServerMessage } from '../net/serverBus.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { h } from './dom.js';
import { aimAt } from './aim.js';
import { registerSettingsSection } from './settingsDialog.js';

export const SHARE_PREF = 'watch.share';
/** At most one pointing message in this long: well inside the server's limit. */
const GAP_MS = 100;

const sharing = (): boolean => getPref<unknown>(SHARE_PREF, false) === true;

export function createWatchShare(now: () => number = Date.now) {
  /** Set while this page holds a seat. */
  let send: ((m: ClientMsg) => boolean) | null = null;
  let watchers = 0;
  // As the text sent, so that a mouse that has not left its spot sends nothing.
  let wanted = 'null';
  let told = 'null';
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
    if (!send({ t: 'point', aim: JSON.parse(wanted) as Aim | null })) return;
    told = wanted;
    toldAt = now();
  }

  const off = onPref(SHARE_PREF, () => void send?.({ t: 'share', on: sharing() }));

  return {
    onServerMessage(message: ServerMsg | { t: 'spectator' }, sender: (m: ClientMsg) => boolean): void {
      if (message.t === 'seat') {
        send = sender;
        watchers = 0;
        told = 'null';
        send({ t: 'share', on: sharing() });
      } else if (message.t === 'spectator') send = null;
      else if (message.t === 'room') {
        // A new watcher has not been told where the pointer is.
        if (message.spectators > watchers) told = 'null';
        watchers = message.spectators;
        flush();
      }
    },
    point(aim: Aim | null): void {
      wanted = JSON.stringify(aim);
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
  document.addEventListener('mousemove', (e) => share.point(aimAt(e.target as Element | null, e.clientX, e.clientY)));
  // Gone from the window altogether.
  document.addEventListener('mouseout', (e) => void (e.relatedTarget === null && share.point(null)));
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
      h('p.muted', null, 'Anyone can watch a room, an opponent with a second window included. Watchers can always see where your mouse is on the table and which table card it is on; with this ticked, your hand too.'),
    );
  },
});
