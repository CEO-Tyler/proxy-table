// The viewer's hand: a row of cards glowing by castability, with mulligan and draw controls. The
// bar is built once and updated in place, so a click is never lost to a redraw.
import { h, setChildren, setText } from './dom.js';
import type { Ui } from './uiTypes.js';
import { viewerOf } from './viewModel.js';

export interface HandEls {
  cards: HTMLElement;
  bar: HTMLElement;
}

export class Hand {
  private readonly title = h('span.hand-title');
  private readonly summary = h('span.hand-summary');
  private readonly owed = h('span.owed');
  private readonly spacer = h('span.spacer');
  private readonly mulligan: HTMLButtonElement;
  private readonly reveal: HTMLButtonElement;

  constructor(
    private readonly ui: () => Ui,
    private readonly els: HandEls,
  ) {
    this.mulligan = h('button.btn.small', {
      type: 'button',
      title: 'London mulligan: shuffle your hand away, draw 7, then put one card per mulligan on the bottom',
      onclick: () => {
        if (window.confirm('Mulligan: shuffle your hand into your library and draw 7?')) this.ui().send({ t: 'mulligan' });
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
    setChildren(
      cards,
      view.hand.map((card) => ui.card('main', card, 'hand')),
    );
    cards.classList.toggle('empty', view.hand.length === 0);
    const watching = ui.rules?.spectator === true;
    cards.dataset.empty = watching
      ? 'You are watching this game: every hand stays hidden.'
      : view.started
        ? 'Your hand is empty'
        : 'Your hand appears here when the game starts';

    const castable = view.hand.filter((c) => ui.casts.get(c.iid)?.verdict.status === 'castable').length;
    const owed = me?.owedBottom ?? 0;
    setText(this.title, watching ? 'Watching' : `Hand · ${view.hand.length}`);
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
