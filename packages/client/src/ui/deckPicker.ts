// Choose a deck from the `decks` folder and its commander(s). Used by the join form and the waiting
// room.
import { LIMITS, type CardRef } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { h, setChildren } from './dom.js';
import { commanderChoices, selectDeck, settleDeck, type DeckSelection } from './lobbyModel.js';

const describe = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** How many missing card names are spelled out. */
const MISSING_SHOWN = 6;

export class DeckPicker {
  readonly element: HTMLElement;
  private readonly select = h('select.deck-select', null, h('option', { value: '' }, 'Choose a deck…'));
  private readonly info = h('div.deck-info');
  private readonly commanders = h('div.commanders');
  /** The deck in force: the last one that could be used. */
  private current: DeckSelection | null = null;
  private loading = false;
  /** Listing the decks on the way to restoring one. */
  private opening = false;
  /** Bumped by every load, so a slow one cannot overwrite a newer choice. */
  private loads = 0;

  constructor(
    private readonly index: CardIndex,
    /** `byPlayer` is true when the player put a different deck or commander in force. */
    private readonly onChange: (selection: DeckSelection | null, byPlayer: boolean) => void,
  ) {
    this.element = h('div.deck-picker', null, h('label.field', null, h('span', null, 'Deck'), this.select), this.info, this.commanders);
    this.select.addEventListener('change', () => void this.load(this.select.value, undefined, true));
  }

  /** What Join would use: nothing while a file is being read. */
  get selection(): DeckSelection | null {
    return this.loading ? null : this.current;
  }

  /** A deck file is being read, or is about to be. */
  get busy(): boolean {
    return this.loading || this.opening;
  }

  /** The deck in force, also while another is being read. */
  get inForce(): DeckSelection | null {
    return this.current;
  }

  /** Lists the decks and restores an earlier choice if that file is still there. */
  async open(initial?: { file: string | null; commanders?: CardRef[] | undefined }): Promise<void> {
    this.opening = Boolean(initial?.file);
    const files = await this.list();
    this.opening = false;
    if (!initial?.file || !files.includes(initial.file)) return this.onChange(this.current, false);
    this.select.value = initial.file;
    await this.load(initial.file, initial.commanders, false);
  }

  /** Shows a deck that is already in force (the one the server holds) without reading it again. */
  async show(selection: DeckSelection): Promise<void> {
    this.current = selection;
    this.render(null);
    // The file may have gone or been renamed since it was read; it is still the deck in force.
    if (!(await this.list()).includes(selection.file)) {
      this.select.append(h('option', { value: selection.file }, selection.summary.name));
    }
    if (this.current) this.select.value = this.current.file;
  }

  private async list(): Promise<string[]> {
    try {
      const decks = await this.index.listDecks();
      this.select.append(...decks.map((d) => h('option', { value: d.file }, d.name)));
      if (decks.length === 0 && !this.current) {
        this.info.replaceChildren(h('p.warn-text', null, 'No decks in the decks folder. Save one in Cockatrice, then reload this page.'));
      }
      return decks.map((d) => d.file);
    } catch (error) {
      this.info.replaceChildren(h('p.form-error', null, `Could not list the decks: ${describe(error)}`));
      return [];
    }
  }

  private async load(file: string, commanders: CardRef[] | undefined, byPlayer: boolean): Promise<void> {
    const load = ++this.loads;
    let attempt: DeckSelection | Error | null = null;
    if (file) {
      this.loading = true;
      this.commanders.replaceChildren();
      this.info.replaceChildren(h('p.muted', null, 'Reading the deck…'));
      this.onChange(this.current, false);
      try {
        attempt = await selectDeck(this.index, file, commanders);
      } catch (error) {
        attempt = error instanceof Error ? error : new Error(String(error));
      }
      if (load !== this.loads) return;
    }
    this.loading = false;
    const settled = settleDeck(this.current, attempt);
    this.current = settled.selection;
    // The list shows what is in force; with nothing in force it stays on the file that failed.
    if (this.current) this.select.value = this.current.file;
    this.render(settled.problem);
    this.onChange(this.current, byPlayer && settled.changed);
  }

  /** The deck in force and, if the last change was not made, why. */
  private render(problem: string | null): void {
    const notes: HTMLElement[] = [];
    if (this.current) {
      const { cards, missing } = this.current.summary;
      const names = missing.slice(0, MISSING_SHOWN).join(', ') + (missing.length > MISSING_SHOWN ? ', …' : '');
      notes.push(h('p.muted', null, `${cards.length} cards.`));
      if (missing.length > 0) {
        notes.push(h('p.warn-text', null, `Not in your card database, shown as placeholders (${missing.length}): ${names}`));
      }
    }
    if (problem) notes.push(h('p.form-error', { role: 'alert' }, problem));
    setChildren(this.info, notes);
    if (this.current) this.showCommanders();
    else this.commanders.replaceChildren();
  }

  private setCommanders(commanders: CardRef[]): void {
    if (!this.current) return;
    this.current = { ...this.current, commanders };
    this.render(null);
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
