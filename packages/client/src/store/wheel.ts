// The emoji and sound wheels: which key does what, and the ring of six to pick from.
import { WHEEL_KINDS, type Profile, type WheelKind } from '@proxytable/shared';
import { h } from '../ui/dom.js';
import { isTyping, type KeyLike } from '../ui/rules/keys.js';
import { EMOTES } from './content/emotes.js';
import { SOUNDS } from './content/sounds.js';
import './wheel.css';

export const WHEEL_LABEL: Readonly<Record<WheelKind, string>> = { emote: 'Emojis', sound: 'Sounds' };

/** Keys the table already answers to (ui/rules/keys.ts). */
const GAME_KEYS = new Set([' ', '?', 'e', 'n', 'b', 'f', 'z', 'u', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

/** Why a key cannot be given to a wheel (`open`) or one of its positions; null when it can. */
export function usableKey(keys: Profile['keys'], kind: WheelKind, at: number | 'open', key: string): string | null {
  const k = key.toLowerCase();
  if (k.length !== 1) return 'Use a single letter, number or symbol.';
  if (GAME_KEYS.has(k)) return 'The game already uses that key.';
  for (const other of WHEEL_KINDS) {
    if (keys[other].open === k && !(other === kind && at === 'open')) return 'That key opens a wheel.';
    if (keys[other].slots.some((s, i) => s === k && !(other === kind && at === i))) return 'Another position has that key.';
  }
  return null;
}

export type WheelPress = { open: WheelKind } | { use: string };

/** What a key press means for the wheels; null for nothing, or while the player is typing. */
export function wheelAction(p: Pick<Profile, 'keys' | 'equipped'>, e: KeyLike): WheelPress | null {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented || isTyping(e.target)) return null;
  const key = e.key.toLowerCase();
  for (const kind of WHEEL_KINDS) {
    if (p.keys[kind].open === key) return { open: kind };
    const id = p.equipped[kind]?.[p.keys[kind].slots.indexOf(key)];
    if (id) return { use: id };
  }
  return null;
}

/** An item's face on the wheel: the emoji's picture, or the sound's icon and name. */
export function slotFace(id: string): HTMLElement {
  const face = h('span.wh-face');
  const emote = EMOTES.find((e) => e.id === id);
  const sound = SOUNDS.find((s) => s.id === id);
  if (emote) {
    face.innerHTML = emote.svg;
    face.title = emote.name;
  } else if (sound) face.append(h('span.wh-icon', null, sound.icon), h('small', null, sound.name));
  return face;
}

/** Six buttons in a circle, clockwise from the top. `draw` fills one. */
export function ring(count: number, draw: (at: number) => HTMLElement): HTMLElement {
  const wheel = h('div.wh-ring');
  for (let at = 0; at < count; at++) {
    const angle = (at / count) * 2 * Math.PI - Math.PI / 2;
    const slot = draw(at);
    slot.classList.add('wh-slot');
    slot.style.left = `${50 + 36 * Math.cos(angle)}%`;
    slot.style.top = `${50 + 36 * Math.sin(angle)}%`;
    wheel.append(slot);
  }
  return wheel;
}
