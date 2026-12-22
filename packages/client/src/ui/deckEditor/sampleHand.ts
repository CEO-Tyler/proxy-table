// The sample hand tab: a hand drawn from the shuffled main deck, and the odds of drawing what you
// are looking for.
//
// Both follow Cockatrice (https://github.com/Cockatrice/Cockatrice, licensed GPL-2.0):
//   cockatrice/src/interface/widgets/visual_deck_editor/visual_deck_editor_sample_hand_widget.cpp
//   cockatrice/src/interface/widgets/deck_analytics/analyzer_modules/draw_probability/draw_probability_widget.cpp
// Different on purpose: the commanders are left out of the hand and of the odds (they start in the
// command zone).
import { drawProbability, type CardRef } from '@proxytable/shared';
import type { IndexCard } from '../../data/cardIndex.js';
import { h, setChildren } from '../dom.js';
import { cardBox, select, type EditorCtx } from './kit.js';

const CRITERIA = ['Card Name', 'Type', 'Subtype', 'Mana Value'] as const;
type Criterion = (typeof CRITERIA)[number];
const AMOUNTS = ['At least', 'Exactly'] as const;

interface LibraryCard {
  ref: CardRef;
  card: IndexCard | undefined;
}

/** The odds table's rows: each category of the criterion with its copies in the library. */
export function oddsRows(library: readonly LibraryCard[], criterion: Criterion, quantity: number, drawn: number, exactly: boolean): { category: string; qty: number; odds: number }[] {
  const counts = new Map<string, number>();
  const count = (category: string): void => void counts.set(category, (counts.get(category) ?? 0) + 1);
  for (const { ref, card } of library) {
    if (criterion === 'Card Name') count(ref.name);
    else if (!card) continue;
    else if (criterion === 'Type') count(card.mainType === '' ? 'unknown' : card.mainType);
    else if (criterion === 'Mana Value') count(String(Math.trunc(card.cmc)));
    else {
      const dash = card.typeLine.search(/\s[\u{2014}-]\s/u);
      const subtypes = dash < 0 ? [] : card.typeLine.slice(dash + 3).split(' ').filter((w) => w !== '' && w !== '//');
      for (const subtype of new Set(subtypes)) count(subtype);
    }
  }
  return [...counts]
    .map(([category, qty]) => ({ category, qty, odds: drawProbability(library.length, qty, drawn, quantity, exactly) * 100 }))
    .sort((a, b) => b.odds - a.odds || (criterion === 'Mana Value' ? Number(a.category) - Number(b.category) : a.category.localeCompare(b.category, 'en')));
}

export class SampleHand {
  readonly element: HTMLElement;
  private readonly hand = h('div.de-hand');
  private readonly odds = h('div.de-odds');
  private size = 7;
  private criterion: Criterion = 'Card Name';
  private amount: (typeof AMOUNTS)[number] = 'At least';
  private quantity = 1;
  private drawn = 7;
  private visible = false;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly ctx: EditorCtx,
    private readonly random: () => number = Math.random,
  ) {
    const size = this.number('Sample hand size', 1, 60, this.size, (value) => (this.size = value));
    const draw = h('button.btn', { type: 'button', onclick: () => this.draw() }, 'Draw a new sample hand');
    const sentence = h(
      'p.de-odds-form',
      null,
      'Probability of drawing ',
      select('What to look for', CRITERIA, this.criterion, (value) => ((this.criterion = value), this.drawOdds())),
      ' ',
      select('How many', AMOUNTS, this.amount, (value) => ((this.amount = value), this.drawOdds())),
      ' ',
      this.number('Number of cards wanted', 1, 60, this.quantity, (value) => ((this.quantity = value), this.drawOdds())),
      ' card(s) having drawn at least ',
      this.number('Number of cards drawn', 1, 60, this.drawn, (value) => ((this.drawn = value), this.drawOdds())),
      ' cards',
    );
    this.element = h(
      'section.de-sample',
      { 'aria-label': 'Sample Hand' },
      h('div.de-db-tools', null, draw, h('label.de-inline', null, 'Hand size', size)),
      h('div.de-an-scroll', null, this.hand, h('section.de-an-panel', null, h('header', null, h('h3', null, 'Draw Probability')), sentence, this.odds)),
    );
    this.offs.push(ctx.state.onDeck(() => this.visible && this.drawOdds()));
  }

  private number(label: string, min: number, max: number, value: number, onChange: (value: number) => void): HTMLInputElement {
    const input = h('input.de-num', { type: 'number', min: String(min), max: String(max), value: String(value), title: label, 'aria-label': label });
    input.addEventListener('input', () => onChange(Math.max(min, Math.min(max, Math.floor(Number(input.value)) || min))));
    return input;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) return;
    if (this.hand.childNodes.length === 0) this.draw();
    this.drawOdds();
  }

  /** The main deck, a card per copy, without the commanders. */
  private library(): LibraryCard[] {
    const { state } = this.ctx;
    return state.deck.entries
      .filter((e) => e.zone === 'main')
      .flatMap((e) => {
        const item = { ref: { name: e.name, set: e.set, num: e.num }, card: state.cardOf(e) };
        return Array.from({ length: Math.min(e.count, 250) }, () => item);
      });
  }

  draw(): void {
    const library = this.library();
    if (library.length === 0) return setChildren(this.hand, [h('p.de-empty', null, 'The main deck is empty, so there is no hand to draw.')]);
    // Fisher-Yates.
    for (let i = library.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [library[i], library[j]] = [library[j] as LibraryCard, library[i] as LibraryCard];
    }
    const hand = library.slice(0, this.size).sort((a, b) => (a.card?.cmc ?? 0) - (b.card?.cmc ?? 0) || a.ref.name.localeCompare(b.ref.name, 'en'));
    setChildren(
      this.hand,
      hand.map(({ ref, card }) => {
        const tile = cardBox(this.ctx, ref, card, 'de-hand-card');
        tile.tabIndex = 0;
        tile.addEventListener('click', () => this.ctx.state.show(ref));
        tile.addEventListener('mouseenter', () => this.ctx.state.show(ref));
        tile.addEventListener('focus', () => this.ctx.state.show(ref));
        return tile;
      }),
    );
  }

  private drawOdds(): void {
    const rows = oddsRows(this.library(), this.criterion, this.quantity, this.drawn, this.amount === 'Exactly');
    if (rows.length === 0) return setChildren(this.odds, [h('p.de-dim', null, 'Add cards to the main deck to see the odds.')]);
    setChildren(this.odds, [
      h(
        'table.de-table',
        null,
        h('thead', null, h('tr', null, h('th', null, 'Category'), h('th', null, 'Qty'), h('th', null, 'Odds (%)'))),
        h('tbody', null, ...rows.map((row) => h('tr', null, h('th', { scope: 'row' }, row.category), h('td', null, String(row.qty)), h('td', null, row.odds.toFixed(2))))),
      ),
    ]);
  }

  dispose(): void {
    for (const off of this.offs) off();
  }
}
