// Each opponent's hand as a row of card backs. Only the player's name and the hand count are used:
// a back carries no id, name, art or anything else about a card.
import './opponentHand.css';
import type { PlayerView } from '@proxytable/shared';
import { cardBack } from './cardFace.js';
import { h, setText } from './dom.js';
import { registerTableFeature } from './tableFeatures.js';
import { opponentsOf } from './viewModel.js';

/** More backs than this overlap into a solid block anyway; the badge has the true count. */
const MAX_BACKS = 60;
const LEAVE_MS = 220;

let held = false;

/** The connection dropped: what differs in the next state is catching up, so do not animate it. */
export function holdHandAnimation(): void {
  held = true;
}

interface Strip {
  element: HTMLElement;
  name: HTMLElement;
  count: HTMLElement;
  fan: HTMLElement;
  backs: HTMLElement[];
}

function createStrip(): Strip {
  const name = h('span.opp-hand-name');
  const count = h('span.opp-hand-count', { title: 'Cards in hand' });
  const fan = h('div.opp-hand-fan');
  return { element: h('div.opp-hand', null, name, count, fan), name, count, fan, backs: [] };
}

function resize(strip: Strip, size: number, animate: boolean): void {
  while (strip.backs.length < size) {
    const slot = h('div.opp-hand-slot', null, cardBack());
    if (animate) slot.classList.add('entering');
    strip.backs.push(slot);
    strip.fan.append(slot);
  }
  while (strip.backs.length > size) {
    const slot = strip.backs.pop()!;
    if (animate) {
      slot.classList.add('leaving');
      setTimeout(() => slot.remove(), LEAVE_MS);
    } else slot.remove();
  }
}

registerTableFeature(({ opponentArea }) => {
  const strips = new Map<number, Strip>();
  held = false;
  return {
    update(view: PlayerView, previous: PlayerView | null) {
      const still = previous === null || held || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      // A redraw of the same state does not use up the hold.
      if (view !== previous) held = false;
      for (const p of opponentsOf(view).slice(0, 3)) {
        const area = opponentArea(p.seat);
        if (!area) continue;
        let strip = strips.get(p.seat);
        const fresh = !strip || strip.element.parentNode !== area;
        if (!strip || fresh) {
          strip = createStrip();
          strips.set(p.seat, strip);
          area.insertBefore(strip.element, area.childNodes[1] ?? null); // under the heading
        }
        setText(strip.name, p.name);
        setText(strip.count, String(p.handCount));
        resize(strip, Math.min(p.handCount, MAX_BACKS), !still && !fresh);
      }
    },
  };
});
