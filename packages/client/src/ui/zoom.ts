// The card detail panel: a large image (or text face) with the full rules text, shown for the
// card under the mouse. Transform and meld cards can be flipped to their other face here: for your
// own battlefield card that turns it over on the table, elsewhere it only changes this panel.
import type { Card, CardRef, CardView, Zone } from '@proxytable/shared';
import { cardArt, cardBack } from './cardFace.js';
import { h, manaCostEl } from './dom.js';
import type { Ui } from './uiTypes.js';
import { flipRef, flipTarget, lookup, transformChoice } from './viewModel.js';

export class ZoomPanel {
  readonly element: HTMLElement;
  private shown: { iid: string; flipped: boolean } | null = null;
  private last: { card: CardView; zone: Zone } | null = null;
  private lastReason: string | undefined;
  /** The shown card was gone at the last refresh; draw it again if it comes back. */
  private stale = false;

  constructor(private readonly ui: () => Ui) {
    this.element = h('section.zoom', null, h('div.zoom-empty', null, 'Point at a card to see it here.'));
  }

  show(card: CardView, zone: Zone): void {
    const same = this.shown?.iid === card.iid && this.last?.card.ref?.name === card.ref?.name;
    const flipped = same ? (this.shown?.flipped ?? false) : false;
    if (!this.stale && same && this.last && this.last.zone === zone && sameState(this.last.card, card)) return;
    this.stale = false;
    this.last = { card, zone };
    this.shown = { iid: card.iid, flipped };
    this.draw();
  }

  /** Called after each render so the panel follows changes to the shown card (counters, tapped). */
  refresh(find: (iid: string) => { card: CardView; zone: Zone } | undefined): void {
    if (!this.last) return;
    const now = find(this.last.card.iid);
    if (!now) {
      // The card is gone (or has a new id): it can no longer be turned over from here.
      this.element.querySelector('button.transform')?.remove();
      this.stale = true;
      return;
    }
    const reason = this.ui().casts.get(now.card.iid)?.reason;
    if (!this.stale && now.zone === this.last.zone && sameState(now.card, this.last.card) && reason === this.lastReason) return;
    this.stale = false;
    if (this.shown && now.card.ref?.name !== this.last.card.ref?.name) this.shown.flipped = false;
    this.last = now;
    this.draw();
  }

  private draw(): void {
    const ui = this.ui();
    const last = this.last;
    if (!last) return;
    const { card, zone } = last;
    const base = lookup(ui.index, card);
    if (card.ref === null) {
      this.element.replaceChildren(h('div.zoom-art', null, cardBack()), h('div.zoom-info', null, h('h3', null, 'Face-down card'), h('p.muted', null, 'Its owner knows what it is.')));
      return;
    }
    const change = card.owner === ui.view.seat && zone === 'battlefield' ? transformChoice(card, ui.index) : undefined;
    const other = !change && base ? flipTarget(base, ui.index.byName) : null;
    const flipped = this.shown?.flipped === true && other !== null;
    const data: Card | undefined = flipped && other ? ui.index.byName.get(other) : base;
    const ref: CardRef = flipped && other ? flipRef(card.ref, data, other) : card.ref;

    const info = card.owner === ui.view.seat && !flipped ? ui.casts.get(card.iid) : undefined;
    this.lastReason = ui.casts.get(card.iid)?.reason;
    const counters = Object.entries(card.counters).filter(([, n]) => n !== 0);
    const stats = data?.pt ?? (data?.loyalty ? `Loyalty ${data.loyalty}` : '');

    const turnOver = change
      ? h(
          'button.btn.small.transform',
          { type: 'button', title: 'Turn this card over on the table, for everyone', onclick: () => ui.send({ t: 'transform', iid: card.iid, ref: change.ref }) },
          change.ref ? `Transform: ${change.ref.name}` : 'Transform back',
        )
      : null;
    const flip = other
      ? h(
          'button.btn.small',
          {
            type: 'button',
            title: base?.layout === 'meld' ? 'Show the melded card' : 'Show the other face',
            onclick: () => {
              if (this.shown) this.shown.flipped = !this.shown.flipped;
              this.draw();
            },
          },
          flipped ? `Front: ${base?.name ?? card.ref.name}` : base?.layout === 'meld' ? `Meld: ${other}` : `Flip: ${other}`,
        )
      : null;

    this.element.replaceChildren(
      h('div.zoom-art', null, cardArt(ref, data, ui.images)),
      h(
        'div.zoom-info',
        null,
        h('div.zoom-title', null, h('h3', null, data?.name ?? ref.name), data?.manaCost ? manaCostEl(data.manaCost) : null),
        h('div.zoom-type', null, data?.typeLine ?? 'Not in your card database'),
        data?.text ? h('div.zoom-text', null, data.text) : null,
        stats ? h('div.zoom-stats', null, stats) : null,
        card.faceDown ? h('div.zoom-note', null, 'Face-down: others see only the back.') : null,
        card.tapped ? h('div.zoom-note', null, 'Tapped') : null,
        counters.length > 0 ? h('div.zoom-note', null, counters.map(([k, n]) => `${k}: ${n}`).join(' · ')) : null,
        info ? h(`div.zoom-verdict.${info.verdict.status}`, null, info.reason) : null,
        zone === 'hand' && info ? h('div.zoom-hint', null, 'Summoning sickness is ignored for mana. Cost changes from rules text are not counted.') : null,
        turnOver ?? flip,
      ),
    );
  }
}

function sameState(a: CardView, b: CardView): boolean {
  return a.tapped === b.tapped && a.faceDown === b.faceDown && JSON.stringify(a.counters) === JSON.stringify(b.counters) && a.ref?.name === b.ref?.name;
}
