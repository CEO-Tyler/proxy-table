// The player's side of being watched: whether watchers may see the hand (off until ticked in
// Settings, for the room the player is in and no later one), a line on the hand while they can, and
// where the player's mouse is on the table, sent only while somebody is watching.
import './watchShare.css';
import type { Aim, ClientMsg, ServerMsg } from '@proxytable/shared';
import { onServerMessage } from '../net/serverBus.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { h } from './dom.js';
import { aimAt } from './aim.js';
import { registerSettingsSection } from './settingsDialog.js';

/**
 * Holds the room the box was ticked in, not a yes or no: so a reload of that room still shares, and
 * the next room starts with the hand private again. (A plain `true` saved by an older version is no room.)
 */
export const SHARE_PREF = 'watch.share';
/** At most one pointing message in this long: well inside the server's limit. */
const GAP_MS = 100;

/** The room this page holds a seat in; null before the first. */
let room: string | null = null;
const mark = (id: string): string => 'room:' + id;

export const isSharing = (): boolean => room !== null && getPref(SHARE_PREF, '') === mark(room);
/** Ticks or unticks it for the room the player is in. */
export function setSharing(on: boolean): void {
  setPref(SHARE_PREF, on && room !== null ? mark(room) : undefined);
}

/** show: called with whether watchers can see the hand right now (it is shared, and somebody watches). */
export function createWatchShare(now: () => number = Date.now, show: (seen: boolean) => void = () => {}) {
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

  const seen = (): void => show(send !== null && watchers > 0 && isSharing());

  const off = onPref(SHARE_PREF, () => {
    send?.({ t: 'share', on: isSharing() });
    seen();
  });

  return {
    onServerMessage(message: ServerMsg | { t: 'spectator' }, sender: (m: ClientMsg) => boolean): void {
      if (message.t === 'seat') {
        send = sender;
        room = message.room ?? '';
        watchers = 0;
        told = 'null';
        send({ t: 'share', on: isSharing() });
        seen();
      } else if (message.t === 'spectator') {
        send = null;
        seen();
      } else if (message.t === 'room') {
        // A new watcher has not been told where the pointer is.
        if (message.spectators > watchers) told = 'null';
        watchers = message.spectators;
        flush();
        seen();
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

/**
 * The line on the player's own hand while watchers can see it. The hand's bar is rebuilt at every
 * render (hand.ts), so the line is put back whenever it has gone; with no hand on the page, at the
 * main menu or in the waiting room, there is nowhere to put it and nothing to say.
 */
function handLine(): (seen: boolean) => void {
  const line = h('span.hand-shared', { title: 'You ticked "Let watchers see my hand" for this room, in Settings' }, 'Watchers can see your hand');
  let shown = false;
  const place = (): void => {
    if (!shown) return;
    const bar = document.querySelector('.hand-bar');
    if (bar && line.parentNode !== bar) bar.append(line);
  };
  if (typeof MutationObserver === 'function') new MutationObserver(place).observe(document.body, { childList: true, subtree: true });
  return (seen) => {
    shown = seen;
    if (seen) place();
    else line.remove();
  };
}

const inPage = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
const share = createWatchShare(Date.now, inPage ? handLine() : undefined);
onServerMessage(share.onServerMessage);

if (inPage) {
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
    const box = h('input', { type: 'checkbox', checked: isSharing(), disabled: room === null });
    box.addEventListener('change', () => setSharing(box.checked));
    body.append(
      h('label.check', null, box, 'Let watchers see my hand in this room'),
      h('p.muted', null, 'Anyone can watch a room, an opponent with a second window included. Watchers can always see where your mouse is on the table and which table card it is on; with this ticked, your hand too. It is for the room you are in: the log tells the table, your hand says so while somebody is watching, and in your next room it is off again.'),
    );
  },
});
