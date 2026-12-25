// The viewer's hand: a fanned row of cards glowing by castability, with mulligan and draw controls.
// Each card sits in a slot that narrows as the hand grows, so the row never gets wider or taller
// than its strip. The bar is built once and updated in place, so a click is never lost to a redraw.
import { askConfirm } from './confirm.js';
import { h, setChildren, setText } from './dom.js';
import type { Ui } from './uiTypes.js';
import { viewerOf } from './viewModel.js';

export interface HandEls {
  cards: HTMLElement;
  bar: HTMLElement;
}

/** Where card `i` of `count` sits in the fan: -1 at the left end, 0 in the middle, 1 at the right end. */
export function fanPosition(i: number, count: number): number {
  return count <= 1 ? 0 : (i / (count - 1)) * 2 - 1;
}

export class Hand {
  private readonly title = h('span.hand-title');
  private readonly summary = h('span.hand-summary');
  private readonly owed = h('span.owed');
  private readonly spacer = h('span.spacer');
  private readonly mulligan: HTMLButtonElement;
  private readonly reveal: HTMLButtonElement;
  /** A slot per card, kept while the card is in hand. */
  private readonly slots = new Map<string, HTMLElement>();

  constructor(
    private readonly ui: () => Ui,
    private readonly els: HandEls,
  ) {
    this.mulligan = h('button.btn.small', {
      type: 'button',
      title: 'London mulligan: shuffle your hand away, draw 7, then put one card per mulligan on the bottom',
      onclick: () => {
        askConfirm('Mulligan: shuffle your hand into your library and draw 7?', 'Mulligan', () => this.ui().send({ t: 'mulligan' }));
      },
    });
    this.reveal = h(
      'button.btn.small',
      {
        type: 'button',
        title: 'Show every card in your hand to all players',
        onclick: () => this.ui().send({ t: 'reveal', iids: this.ui().view.hand.map((c) => c.iid) }),
      },
      'Reveal hand',
    );
  }

  render(): void {
    const ui = this.ui();
    const { view } = ui;
    const { cards, bar } = this.els;
    const me = viewerOf(view);
    const count = view.hand.length;
    const kept = new Set<string>();
    setChildren(
      cards,
      view.hand.map((card, i) => {
        kept.add(card.iid);
        let slot = this.slots.get(card.iid);
        if (!slot) {
          slot = h('div.hand-slot');
          this.slots.set(card.iid, slot);
        }
        // Where the card is in the fan, from -1 (left end) to 1 (right end).
        slot.dataset.fan = fanPosition(i, count).toFixed(2);
        if (typeof slot.style.setProperty === 'function') slot.style.setProperty('--fan', slot.dataset.fan);
        setChildren(slot, [ui.card('main', card, 'hand')]);
        return slot;
      }),
    );
    for (const iid of this.slots.keys()) if (!kept.has(iid)) this.slots.delete(iid);
    cards.dataset.count = String(count);
    cards.classList.toggle('empty', view.hand.length === 0);
    const { pov } = ui;
    const watching = ui.rules?.spectator === true || pov !== undefined;
    cards.dataset.empty = watching
      ? !pov
        ? 'You are watching this game: every hand stays hidden.'
        : pov.shared
          ? `${pov.name} has no cards in hand.`
          : `${pov.name} keeps their hand private.`
      : view.started
        ? 'Your hand is empty'
        : 'Your hand appears here when the game starts';

    const castable = view.hand.filter((c) => ui.casts.get(c.iid)?.verdict.status === 'castable').length;
    const owed = me?.owedBottom ?? 0;
    setText(this.title, pov?.shared ? `${pov.name}'s hand · ${view.hand.length}` : watching ? 'Watching' : `Hand · ${view.hand.length}`);
    setText(this.summary, castable > 0 ? `${castable} castable` : '');
    setText(this.owed, `Put ${owed} card${owed === 1 ? '' : 's'} on the bottom of your library (drag onto the library)`);
    setText(this.mulligan, me && me.mulligans > 0 ? `Mulligan (${me.mulligans})` : 'Mulligan');
    this.mulligan.disabled = !view.started;
    this.reveal.disabled = view.hand.length === 0;
    // A rules game asks about mulligans itself (the question above the hand).
    const tools = watching ? [] : ui.rules ? [this.reveal] : [this.mulligan, this.reveal];
    setChildren(bar, [this.title, this.summary, ...(owed > 0 ? [this.owed] : []), this.spacer, ...tools]);
  }
}
