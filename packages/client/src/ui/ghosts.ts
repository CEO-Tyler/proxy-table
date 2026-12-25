// The watcher's view of the players' mice: a see-through pointer with the player's name, in their
// colour, over whatever they are over (aim.ts), with that card or pile lit up. It lies over the
// table and takes no clicks.
import type { Aim } from '@proxytable/shared';
import { placeOf } from './aim.js';
import { h, setChildren, setText } from './dom.js';

export interface Ghost {
  seat: number;
  name: string;
  aim: Aim;
  /** Also show the card they are on, large, beside the pointer. */
  preview: boolean;
}

interface Mark {
  element: HTMLElement;
  name: HTMLElement;
  preview: HTMLElement;
  shown: string;
}

/** Places worth lighting up when the pointer is on no card: the piles. */
const LIT_ZONES: readonly string[] = ['library', 'graveyard', 'exile', 'command'];

/** The room the card preview needs beside the pointer (see .ghost-preview). */
const PREVIEW_WIDTH = 180;
const PREVIEW_HEIGHT = 260;

export class GhostLayer {
  readonly element = h('div.ghosts', { ariaHidden: 'true' });
  private readonly marks = new Map<number, Mark>();
  private lit: HTMLElement[] = [];

  show(root: HTMLElement, ghosts: readonly Ghost[], art: (iid: string) => HTMLElement | null): void {
    for (const el of this.lit) {
      el.classList.remove('pov-point');
      delete el.dataset.ghost;
    }
    this.lit = [];
    const drawn: HTMLElement[] = [];
    for (const ghost of ghosts) {
      const place = placeOf(root, ghost.aim);
      if (!place) continue;
      const mark = this.mark(ghost.seat);
      setText(mark.name, ghost.name);
      // The same element moves, so that it glides from place to place.
      mark.element.style.transform = `translate(${Math.round(place.x)}px, ${Math.round(place.y)}px)`;
      // The preview hangs below and to the right; near those edges it goes the other way.
      mark.element.classList.toggle('near-bottom', place.y > (globalThis.innerHeight || Infinity) - PREVIEW_HEIGHT);
      mark.element.classList.toggle('near-right', place.x > (globalThis.innerWidth || Infinity) - PREVIEW_WIDTH);
      const wanted = ghost.preview && ghost.aim.iid !== undefined ? ghost.aim.iid : '';
      if (wanted !== mark.shown) {
        const picture = wanted ? art(wanted) : null;
        setChildren(mark.preview, picture ? [picture] : []);
        mark.shown = picture ? wanted : '';
      }
      mark.preview.hidden = mark.shown === '';
      drawn.push(mark.element);
      if (place.el.dataset.iid !== undefined || place.el.classList.contains('opp-hand-slot') || LIT_ZONES.includes(ghost.aim.zone)) {
        place.el.classList.add('pov-point');
        place.el.dataset.ghost = String(ghost.seat % 6);
        this.lit.push(place.el);
      }
    }
    setChildren(this.element, drawn);
  }

  private mark(seat: number): Mark {
    let mark = this.marks.get(seat);
    if (!mark) {
      const name = h('span.ghost-name');
      const preview = h('div.ghost-preview.card');
      preview.hidden = true;
      mark = { element: h('div.ghost-cursor', { dataset: { ghost: String(seat % 6) } }, h('span.ghost-arrow'), name, preview), name, preview, shown: '' };
      this.marks.set(seat, mark);
    }
    return mark;
  }
}
