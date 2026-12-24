// Emotes and sounds during a match. They travel as ordinary chat lines (":emote-gob-rage:"), so the
// server needs no change and an older client just shows the code.
import './content/emotes.css';
import './match.css';
import { h } from '../ui/dom.js';
import { getPref, setPref } from '../prefs.js';
import { playSound } from './audio.js';
import { EMOTES } from './content/emotes.js';
import { SOUNDS } from './content/sounds.js';
import { equipped, onWallet } from './wallet.js';

export type MatchCode = { kind: 'emote' | 'sound'; id: string };

const LINE = /^(.+?): :((?:emote|sound)-[a-z0-9-]+):$/;
const MUTE = 'store.muteEmotes';
/** The shortest wait between two of your own, so nobody can lean on the button. */
export const COOLDOWN_MS = 2500;

/** A chat line that is nothing but an emote or a sound, or null. */
export function matchLine(line: string): (MatchCode & { who: string }) | null {
  const found = LINE.exec(line);
  if (!found) return null;
  const [, who, id] = found as unknown as [string, string, string];
  if (EMOTES.some((e) => e.id === id)) return { who, kind: 'emote', id };
  if (SOUNDS.some((s) => s.id === id)) return { who, kind: 'sound', id };
  return null;
}

/** The lines in `next` that were not in `before`; the log only grows at the end and drops from the start. */
export function added(before: readonly string[], next: readonly string[]): string[] {
  for (let keep = Math.min(before.length, next.length); keep > 0; keep--) {
    const tail = before.length - keep;
    let same = true;
    for (let i = 0; i < keep; i++) {
      if (before[tail + i] !== next[i]) {
        same = false;
        break;
      }
    }
    if (same) return next.slice(keep);
  }
  return [...next];
}

/** What the log shows for an emote or sound line. */
export function logContent(code: MatchCode & { who: string }): HTMLElement {
  const row = h('span.log-emote', null, h('span', null, `${code.who}: `));
  if (code.kind === 'emote') {
    const face = h('span.log-face');
    face.innerHTML = EMOTES.find((e) => e.id === code.id)!.svg;
    row.append(face);
  } else {
    const sound = SOUNDS.find((s) => s.id === code.id)!;
    row.append(h('span.log-sound', null, `${sound.icon} ${sound.name}`));
  }
  return row;
}

/** Pops an emote or sound up over the table and plays it, unless muted. */
export function announce(code: MatchCode & { who: string }): void {
  if (getPref(MUTE, false) || typeof document === 'undefined' || !document.body) return;
  let stack = document.querySelector<HTMLElement>('.emote-stack');
  if (!stack) {
    stack = h('div.emote-stack');
    document.body.append(stack);
  }
  const bubble = h('div.emote-bubble');
  const picture = h('div.emote-picture');
  if (code.kind === 'emote') {
    const emote = EMOTES.find((e) => e.id === code.id)!;
    picture.innerHTML = emote.svg;
    playSound(emote.sound);
  } else {
    picture.textContent = SOUNDS.find((s) => s.id === code.id)!.icon;
    playSound(code.id);
  }
  bubble.append(picture, h('b', null, code.who));
  stack.append(bubble);
  setTimeout(() => bubble.remove(), 2800);
}

/** The button beside the chat box, with the equipped emotes and sounds behind it. */
export function emotePicker(send: (text: string) => void, now: () => number = Date.now): HTMLElement {
  const panel = h('div.emote-panel');
  panel.hidden = true;
  let last = -COOLDOWN_MS;
  const choose = (id: string): void => {
    if (now() - last < COOLDOWN_MS) return;
    last = now();
    panel.hidden = true;
    send(`:${id}:`);
  };
  const fill = (): void => {
    const faces = equipped('emote').flatMap((id) => {
      const emote = EMOTES.find((e) => e.id === id);
      if (!emote) return [];
      const button = h('button.emote-choice', { type: 'button', title: emote.name, onclick: () => choose(id) });
      button.innerHTML = emote.svg;
      return [button];
    });
    const sounds = equipped('sound').flatMap((id) => {
      const sound = SOUNDS.find((s) => s.id === id);
      return sound ? [h('button.btn.small', { type: 'button', onclick: () => choose(id) }, `${sound.icon} ${sound.name}`)] : [];
    });
    const mute = h('input', { type: 'checkbox' });
    mute.checked = getPref(MUTE, false);
    mute.addEventListener('change', () => setPref(MUTE, mute.checked));
    panel.replaceChildren(
      h('div.emote-row', null, ...faces),
      h('div.emote-row', null, ...sounds),
      h('label.emote-mute', null, mute, ' Mute emotes and sounds'),
    );
  };
  const toggle = h('button.btn.small.emote-toggle', { type: 'button', title: 'Emojis and soundboard', onclick: () => {
    if (panel.hidden) fill();
    panel.hidden = !panel.hidden;
  } }, '😀');
  onWallet(() => {
    if (!panel.hidden) fill();
  });
  return h('span.emote-picker', null, toggle, panel);
}
