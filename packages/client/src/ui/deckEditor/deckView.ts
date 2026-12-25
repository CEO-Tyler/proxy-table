// The picture view of the deck: every copy as a small card, in zones and groups, with a box to
// find a card by name and add it.
//
// What it shows and its mouse follow Cockatrice's Visual Deck View
// (https://github.com/Cockatrice/Cockatrice, licensed GPL-2.0):
//   cockatrice/src/interface/widgets/visual_deck_editor/visual_deck_editor_widget.cpp
//   cockatrice/src/interface/widgets/visual_deck_editor/visual_deck_display_options_widget.cpp
//   cockatrice/src/interface/widgets/cards/card_group_display_widgets/*.cpp (overlapped and flat groups)
import { lookOf } from '@proxytable/shared';
import { dress } from '../../cosmetics/worn.js';
import { onProfile, profile } from '../../progress/profile.js';
import { h, setChildren } from '../dom.js';
import { preferredRef, type DbCard } from './cardDb.js';
import { GROUP_BYS, SORT_KEYS, groupDeck, type SortKey } from './deckGroups.js';
import { cardBox, draggable, dropTarget, select, slider, type EditorCtx } from './kit.js';
import { MAIN, SIDE, changeCount, entryKey, swapEntry } from './model.js';

const CARD_RATIO = 1.396;
const SUGGESTIONS = 15;

export class DeckView {
  readonly element: HTMLElement;
  readonly quick = h('input.de-search', {
    type: 'search',
    placeholder: 'Type a card name here for suggestions from the database...',
    autocomplete: 'off',
    spellcheck: false,
    'aria-label': 'Quick search and add card',
  });
  private readonly suggestions = h('div.de-suggest', { role: 'listbox', hidden: true });
  private readonly body = h('div.de-stacks');
  private readonly layoutToggle = h('button.btn.mini', { type: 'button', onclick: () => this.toggleLayout() });
  private found: DbCard[] = [];
  private picked = 0;
  /** The card pictures now on screen, to mark the selected one without drawing them again. */
  private tiles: HTMLElement[] = [];
  private readonly offs: (() => void)[] = [];

  constructor(private readonly ctx: EditorCtx) {
    const { state } = ctx;
    const sortOrder = (first: SortKey): SortKey[] => [first, ...SORT_KEYS.filter((k) => k !== first)];
    const tools = h(
      'div.de-db-tools.second',
      null,
      h('label.de-inline', null, 'Group by:', select('Group by', GROUP_BYS, state.prefs.groupBy, (value) => (state.setPref('groupBy', value), this.draw()))),
      h('label.de-inline', null, 'Sort by:', select('Sort by', SORT_KEYS, state.prefs.sortBy, (value) => (state.setPref('sortBy', value), this.draw()))),
      this.layoutToggle,
      slider('Card Size', 50, 250, state.prefs.deckCardSize, (value) => (state.setPref('deckCardSize', value), this.draw())),
    );
    const add = h('button.btn.mini', { type: 'button', onclick: () => this.addPicked(false) }, 'Quick search and add card');
    this.element = h('section.de-deckview', { 'aria-label': 'Visual Deck View' }, h('div.de-db-tools', null, h('div.de-search-wrap.de-quick', null, this.quick, this.suggestions), add), tools, this.body);
    this.sortOrder = sortOrder;
    this.quick.addEventListener('input', () => this.suggest());
    this.quick.addEventListener('keydown', (event: Event) => this.quickKeys(event as KeyboardEvent));
    this.quick.addEventListener('blur', () => setTimeout(() => (this.suggestions.hidden = true), 150));
    dropTarget(this.body, (payload) => {
      if (payload.kind !== 'card') return;
      const card = state.findCard(payload.ref);
      if (card) state.add(card, MAIN, payload.ref);
    }, (payload) => payload.kind === 'card');
    // A click that did not come from a card unselects.
    this.body.addEventListener('click', (event: Event) => {
      for (let at = event.target as Node | null; at && at !== this.body; at = at.parentNode) {
        if ((at as HTMLElement).classList?.contains('de-stack-card')) return;
      }
      state.setCurrentRow(null);
    });
    this.offs.push(state.onDeck(() => this.draw()), state.onCurrent(() => this.markCurrent()), onProfile(() => this.draw()));
    this.draw();
  }

  private readonly sortOrder: (first: SortKey) => SortKey[];

  private toggleLayout(): void {
    this.ctx.state.setPref('deckLayout', this.ctx.state.prefs.deckLayout === 'Overlap' ? 'Flat' : 'Overlap');
    this.draw();
  }

  // ---- quick add ----

  private suggest(): void {
    const typed = this.quick.value.trim().toLowerCase();
    if (typed === '') {
      this.found = [];
      this.suggestions.hidden = true;
      return;
    }
    const starts: DbCard[] = [];
    const contains: DbCard[] = [];
    for (const card of this.ctx.state.db.cards) {
      const at = card.nameLower.indexOf(typed);
      if (at === 0) starts.push(card);
      else if (at > 0 && contains.length < SUGGESTIONS) contains.push(card);
      if (starts.length >= SUGGESTIONS) break;
    }
    this.found = [...starts, ...contains].slice(0, SUGGESTIONS);
    this.picked = 0;
    this.drawSuggestions();
  }

  private drawSuggestions(): void {
    this.suggestions.hidden = this.found.length === 0;
    setChildren(
      this.suggestions,
      this.found.map((card, i) => {
        const option = h('button.de-suggest-item', { type: 'button', role: 'option', tabIndex: -1, onclick: () => ((this.picked = i), this.addPicked(false)) }, h('span', null, card.name), h('span.de-dim', null, card.card.typeLine));
        option.setAttribute('aria-selected', String(i === this.picked));
        option.addEventListener('mouseenter', () => this.ctx.state.show(preferredRef(card.card)));
        return option;
      }),
    );
    const card = this.found[this.picked];
    if (card) this.ctx.state.show(preferredRef(card.card));
  }

  private quickKeys(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.found.length === 0) return;
      this.picked = (this.picked + (event.key === 'ArrowDown' ? 1 : this.found.length - 1)) % this.found.length;
      this.drawSuggestions();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.addPicked(event.ctrlKey || event.metaKey || event.shiftKey);
    } else if (event.key === 'Escape') {
      this.suggestions.hidden = true;
    }
  }

  private addPicked(toSideboard: boolean): void {
    if (this.found.length === 0) this.suggest();
    const card = this.found[this.picked];
    if (!card) return void this.ctx.toast('No card name contains "' + this.quick.value.trim() + '".');
    this.ctx.state.add(card.card, toSideboard ? SIDE : MAIN);
    this.suggestions.hidden = true;
    this.quick.focus();
    if (typeof this.quick.select === 'function') this.quick.select();
  }

  // ---- the cards ----

  private markCurrent(): void {
    for (const tile of this.tiles) tile.classList.toggle('current', tile.dataset.key === this.ctx.state.currentRow);
  }

  draw(): void {
    const { state } = this.ctx;
    this.tiles = [];
    const overlap = state.prefs.deckLayout === 'Overlap';
    this.layoutToggle.textContent = 'Toggle Layout: ' + state.prefs.deckLayout;
    this.layoutToggle.title = overlap ? 'Cards of a group overlap. Press for a flat grid.' : 'Cards lie side by side. Press to overlap them.';
    const width = Math.round(1.2 * state.prefs.deckCardSize);
    const height = Math.round(width * CARD_RATIO);
    this.body.dataset.layout = overlap ? 'overlap' : 'flat';
    this.body.style.setProperty?.('--de-stack-w', width + 'px');
    this.body.style.setProperty?.('--de-stack-h', height + 'px');
    const sections = groupDeck(state.deck.entries, state.cardOf, state.prefs.groupBy, this.sortOrder(state.prefs.sortBy));
    if (sections.length === 0) {
      setChildren(this.body, [h('p.de-empty', null, 'Add cards using the search bar or database tab to have them appear here')]);
      return;
    }
    setChildren(
      this.body,
      sections.map((section) =>
        h(
          'section.de-stack-zone',
          null,
          h('h3.de-zone-banner', null, section.title + ' (' + section.count + ')'),
          h(
            'div.de-stack-groups',
            null,
            ...section.groups.map((group) =>
              h(
                'div.de-stack-group',
                null,
                h('h4.de-group-banner', null, (group.name === '' ? '' : group.name + ' ') + '(' + group.count + ')'),
                h(
                  'div.de-stack-cards',
                  null,
                  ...group.rows.flatMap((row) => {
                    const key = entryKey(row.entry);
                    const ref = { name: row.entry.name, set: row.entry.set, num: row.entry.num };
                    // Every copy is its own picture, as in Cockatrice.
                    return Array.from({ length: Math.min(row.entry.count, 99) }, () => {
                      const tile = cardBox(this.ctx, ref, row.card, 'de-stack-card');
                      tile.dataset.key = key;
                      dress(tile, lookOf(profile(), ref.name), { still: true });
                      tile.tabIndex = -1;
                      if (state.currentRow === key) tile.classList.add('current');
                      tile.addEventListener('click', (event: Event) => {
                        if ((event as MouseEvent).altKey) return void state.apply(changeCount(state.deck, key, 1));
                        // A second click on the selected card lets it go.
                        state.show(ref);
                        state.setCurrentRow(state.currentRow === key ? null : key);
                      });
                      tile.addEventListener('dblclick', () => state.apply(swapEntry(state.deck, key)));
                      tile.addEventListener('contextmenu', (event: Event) => {
                        if (!(event as MouseEvent).altKey) return;
                        event.preventDefault();
                        state.apply(changeCount(state.deck, key, -1));
                      });
                      tile.addEventListener('mouseenter', () => {
                        if (state.currentRow === null) state.show(ref);
                      });
                      draggable(tile, () => ({ kind: 'row', key }));
                      this.tiles.push(tile);
                      return tile;
                    });
                  }),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  dispose(): void {
    for (const off of this.offs) off();
  }
}
