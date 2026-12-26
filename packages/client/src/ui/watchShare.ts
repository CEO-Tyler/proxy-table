// The player's side of being watched: whether watchers may see the hand (off until ticked in
// Settings, for the seat the player holds and no later one), a line on the hand while they can, and
// where the player's mouse is on the table, sent only while somebody is watching.
//
// The server is always told what this window believes: the line on the hand follows what the server
// was last told, so it is never gone while watchers may still see the hand.
import './watchShare.css';
import type { Aim, ClientMsg, ServerMsg } from '@proxytable/shared';
import { onServerMessage } from '../net/serverBus.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { h } from './dom.js';
import { aimAt } from './aim.js';
import { registerSettingsSection } from './settingsDialog.js';

/**
 * Holds a mark of the seat the box was ticked in, not a yes or no: so a reload of that room still
 * shares, and the next room starts with the hand private again, even one that was given the same
 * code. (A plain `true` or a room's code, saved by an older version, is no seat.)
 */
export const SHARE_PREF = 'watch.share';
/** At most one pointing message in this long: well inside the server's limit. */
const GAP_MS = 100;

/**
 * A short number made of the text, from which the text cannot be had back. The seat key is a secret
 * kept only in this tab; this is what stands for it in the saved setting, which every window can read.
 */
function digest(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * The mark of the seat this page holds; null before the first. A seat's key is the server's own for
 * that seat of that room, and a reload is given the same one again: no other room has it.
 */
let seat: string | null = null;

export const isSharing = (): boolean => seat !== null && getPref(SHARE_PREF, '') === seat;
/** Ticks or unticks it for the seat the player holds. */
export function setSharing(on: boolean): void {
  setPref(SHARE_PREF, on && seat !== null ? seat : undefined);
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

  /** What the server was last told for this seat; null: nothing yet. */
  let sentOn: boolean | null = null;

  /**
   * Tells the server whenever the setting is not what it was last told, and only then moves the
   * line on the hand. The setting is one saved value that any window may change, so it is read
   * again each time rather than trusted to have stayed.
   */
  function check(): void {
    const on = isSharing();
    if (send && on !== sentOn && send({ t: 'share', on })) sentOn = on;
    show(send !== null && watchers > 0 && sentOn === true);
  }

  const off = onPref(SHARE_PREF, check);

  return {
    onServerMessage(message: ServerMsg | { t: 'spectator' }, sender: (m: ClientMsg) => boolean): void {
      if (message.t === 'seat') {
        send = sender;
        seat = 'seat:' + digest(`${message.room ?? ''}/${message.seatKey}`);
        watchers = 0;
        told = 'null';
        // The server starts every sitting-down with the hand private, so it is told afresh.
        sentOn = null;
        check();
      } else if (message.t === 'spectator') {
        send = null;
        sentOn = null;
        check();
      } else if (message.t === 'room') {
        // A new watcher has not been told where the pointer is.
        if (message.spectators > watchers) told = 'null';
        watchers = message.spectators;
        flush();
        check();
      }
    },
    check,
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
  // Another window changed the saved setting: this one is told by the browser, and tells the server.
  if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('storage', () => share.check());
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
    // The box shows what is saved now, so the server is brought to the same.
    share.check();
    const box = h('input', { type: 'checkbox', checked: isSharing(), disabled: seat === null });
    box.addEventListener('change', () => setSharing(box.checked));
    body.append(
      h('label.check', null, box, 'Let watchers see my hand in this room'),
      h('p.muted', null, 'Anyone can watch a room, an opponent with a second window included. Watchers can always see where your mouse is on the table and which table card it is on; with this ticked, your hand too. It is for the room you are in: the log tells the table, your hand says so while somebody is watching, and in your next room it is off again.'),
    );
  },
});
