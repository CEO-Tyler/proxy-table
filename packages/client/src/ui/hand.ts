// The viewer's hand: a row of cards glowing by castability, with mulligan and draw controls.
import { h, setChildren } from './dom.js';
import type { Ui } from './uiTypes.js';
import { viewerOf } from './viewModel.js';

export interface HandEls {
  cards: HTMLElement;
  bar: HTMLElement;
}

export function renderHand(ui: Ui, els: HandEls): void {
  const { view } = ui;
  const me = viewerOf(view);
  setChildren(
    els.cards,
    view.hand.map((card) => ui.card('main', card, 'hand')),
  );
  els.cards.classList.toggle('empty', view.hand.length === 0);
  els.cards.dataset.empty = view.started ? 'Your hand is empty' : 'Your hand appears here when the game starts';

  const castable = view.hand.filter((c) => ui.casts.get(c.iid)?.verdict.status === 'castable').length;
  const owed = me?.owedBottom ?? 0;
  const title = h('span.hand-title', null, `Hand · ${view.hand.length}`);
  const summary = h('span.hand-summary', null, castable > 0 ? `${castable} castable` : '');
  const parts: HTMLElement[] = [title, summary];
  if (owed > 0) {
    parts.push(h('span.owed', null, `Put ${owed} card${owed === 1 ? '' : 's'} on the bottom of your library (drag onto the library)`));
  }
  parts.push(
    h('span.spacer'),
    h(
      'button.btn.small',
      {
        type: 'button',
        disabled: !view.started,
        title: 'London mulligan: shuffle your hand away, draw 7, then put one card per mulligan on the bottom',
        onclick: () => {
          if (window.confirm('Mulligan: shuffle your hand into your library and draw 7?')) ui.send({ t: 'mulligan' });
        },
      },
      me && me.mulligans > 0 ? `Mulligan (${me.mulligans})` : 'Mulligan',
    ),
    h(
      'button.btn.small',
      {
        type: 'button',
        disabled: view.hand.length === 0,
        title: 'Show every card in your hand to all players',
        onclick: () => ui.send({ t: 'reveal', iids: view.hand.map((c) => c.iid) }),
      },
      'Reveal hand',
    ),
  );
  els.bar.replaceChildren(...parts);
}
