// Choose a deck from the `decks` folder and its commander(s). Used by the join form and the waiting
// room.
import { LIMITS, type CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { h, setChildren } from './dom.js';
import { commanderChoices, selectDeck, type DeckSelection } from './lobbyModel.js';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** How many missing card names are spelled out. */
const MISSING_SHOWN = 6;

export class DeckPicker {
  readonly element: HTMLElement;
  private readonly select = h('select.deck-select', null, h('option', { value: '' }, 'Choose a deck…'));
  private readonly info = h('div.deck-info');
  private readonly commanders = h('div.commanders');
  private current: DeckSelection | null = null;
  /** Bumped by every load, so a slow one cannot overwrite a newer choice. */
  private loads = 0;

  constructor(
    private readonly index: CardIndex,
    /** `byPlayer` is false while the picker restores an earlier choice. */
    private readonly onChange: (selection: DeckSelection | null, byPlayer: boolean) => void,
  ) {
    this.element = h('div.deck-picker', null, h('label.field', null, h('span', null, 'Deck'), this.select), this.info, this.commanders);
    this.select.addEventListener('change', () => void this.load(this.select.value, undefined, true));
  }

  get selection(): DeckSelection | null {
    return this.current;
  }

  /** Lists the decks and restores an earlier choice if that file is still there. */
  async open(initial?: { file: string | null; commanders?: CardRef[] | undefined }): Promise<void> {
    try {
      const decks = await this.index.listDecks();
      this.select.append(...decks.map((d) => h('option', { value: d.file }, d.name)));
      if (decks.length === 0) {
        this.info.replaceChildren(h('p.warn-text', null, 'No decks in the decks folder. Save one in Cockatrice, then reload this page.'));
      } else if (initial?.file && decks.some((d) => d.file === initial.file)) {
        this.select.value = initial.file;
        await this.load(initial.file, initial.commanders, false);
      }
    } catch (error) {
      this.info.replaceChildren(h('p.form-error', null, `Could not list the decks: ${describe(error)}`));
    }
  }

  private async load(file: string, commanders: CardRef[] | undefined, byPlayer: boolean): Promise<void> {
    const load = ++this.loads;
    this.current = null;
    this.commanders.replaceChildren();
    this.info.replaceChildren(file ? h('p.muted', null, 'Reading the deck…') : '');
    if (!file) return this.onChange(null, byPlayer);
    try {
      const selection = await selectDeck(this.index, file, commanders);
      if (load !== this.loads) return;
      this.current = selection;
      this.showInfo();
      this.showCommanders();
    } catch (error) {
      if (load !== this.loads) return;
      this.info.replaceChildren(h('p.form-error', { role: 'alert' }, describe(error)));
    }
    this.onChange(this.current, byPlayer);
  }

  private showInfo(): void {
    const { cards, missing } = this.current!.summary;
    const names = missing.slice(0, MISSING_SHOWN).join(', ') + (missing.length > MISSING_SHOWN ? ', …' : '');
    setChildren(this.info, [
      h('p.muted', null, `${cards.length} cards.`),
      ...(missing.length > 0
        ? [h('p.warn-text', null, `Not in your card database, shown as placeholders (${missing.length}): ${names}`)]
        : []),
    ]);
  }

  private setCommanders(commanders: CardRef[]): void {
    if (!this.current) return;
    this.current = { ...this.current, commanders };
    this.showCommanders();
    this.onChange(this.current, true);
  }

  private showCommanders(): void {
    const { summary, commanders } = this.current!;
    const chips = commanders.map((c, i) =>
      h(
        'span.chip',
        null,
        c.name,
        h(
          'button.mini',
          { type: 'button', title: `Remove ${c.name}`, onclick: () => this.setCommanders(commanders.filter((_, at) => at !== i)) },
          '×',
        ),
      ),
    );
    const { likely, rest } = commanderChoices(summary, commanders);
    const offered = [...likely, ...rest];
    const add = h(
      'select.commander-select',
      { disabled: commanders.length >= LIMITS.maxCommanders },
      h('option', { value: '' }, commanders.length === 0 ? 'No commander (pick one…)' : 'Add another…'),
      likely.length > 0 ? h('optgroup', { label: 'Likely commanders' }, ...likely.map((c, i) => h('option', { value: String(i) }, c.name))) : null,
      rest.length > 0 ? h('optgroup', { label: 'Other cards' }, ...rest.map((c, i) => h('option', { value: String(likely.length + i) }, c.name))) : null,
    );
    add.addEventListener('change', () => {
      const picked = add.value === '' ? undefined : offered[Number(add.value)];
      if (picked) this.setCommanders([...commanders, picked]);
    });
    this.commanders.replaceChildren(h('span.field-label', null, 'Commander'), h('div.chips', null, ...chips, add));
  }
}
