// The mana panel: a summary of untapped sources, and the list of the viewer's permanents the
// parser cannot read, where the player says what each one makes (stored per card name). Any other
// permanent can be set too, from its card menu; it stays listed once it has an override.
import type { ManaChoice } from '@proxytable/shared';
import { manaSummary, unknownSources } from './castable.js';
import { h } from './dom.js';
import { describeProfile, overrideFromPicks } from './overrides.js';
import type { Ui } from './uiTypes.js';

type Mana = ManaChoice[number];
const TYPES: readonly Mana[] = ['W', 'U', 'B', 'R', 'G', 'C'];

interface Editing {
  name: string;
  picks: Set<Mana>;
  amount: number;
}

export class SourcesPanel {
  readonly element = h('section.sources');
  private editing: Editing | null = null;
  private note = '';
  /** What is on screen, so unrelated state updates leave the panel (and an open dropdown) alone. */
  private drawn = '';
  private readonly fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true });

  constructor(private readonly ui: () => Ui) {
    this.fileInput.addEventListener('change', () => void this.importFile(this.fileInput));
  }

  render(): void {
    const ui = this.ui();
    const summary = manaSummary(ui.view, ui.index, ui.overrides);
    const list = unknownSources(ui.view, ui.index, ui.overrides, this.editing?.name);

    const editing = this.editing ? [this.editing.name, [...this.editing.picks], this.editing.amount] : null;
    const signature = JSON.stringify([summary, list, editing, this.note]);
    if (signature === this.drawn) return;
    this.drawn = signature;

    const pips = h('span.summary-pips');
    for (const t of TYPES) {
      const n = summary.colors[t];
      if (n) pips.append(h('span.pip', { dataset: { c: t }, title: `${n} untapped source${n === 1 ? '' : 's'} can make {${t}}` }, String(n)));
    }
    const head = h(
      'div.panel-head',
      { title: 'Untapped permanents that make mana. Summoning sickness is ignored for mana abilities.' },
      h('span.panel-title', null, 'Mana'),
      h('span.muted', null, `${summary.sources} source${summary.sources === 1 ? '' : 's'}`),
      pips,
      summary.unknown > 0 ? h('span.unknown-count', null, `+${summary.unknown} unknown`) : null,
    );

    const rows: HTMLElement[] = [];
    for (const source of list) {
      const status = source.override
        ? h('span.src-status.set', null, `makes ${describeProfile(source.override)}`)
        : source.reads
          ? h('span.src-status.read', null, `reads as ${describeProfile(source.reads)}`)
          : h('span.src-status.unknown', null, source.missing ? 'not in your database' : 'unknown: highlights say check');
      rows.push(
        h(
          'div.src-row',
          null,
          h('span.src-name', { title: source.name }, source.count > 1 ? `${source.name} ×${source.count}` : source.name),
          status,
          h(
            'button.mini',
            { type: 'button', onclick: () => this.edit(source.name) },
            source.override ? 'Change' : 'Set',
          ),
          source.override ? h('button.mini', { type: 'button', title: 'Forget this override', onclick: () => void this.save(source.name, null) }, 'Clear') : null,
        ),
      );
      if (this.editing?.name === source.name) rows.push(this.editor(this.editing));
    }

    this.element.replaceChildren(
      head,
      rows.length > 0 ? h('div.src-list', null, ...rows) : h('div.muted.src-empty', null, 'Every mana source on your battlefield is understood.'),
      h(
        'div.src-foot',
        null,
        h('button.mini', { type: 'button', title: 'Save every override as a JSON file', onclick: () => this.exportFile() }, 'Export'),
        h('button.mini', { type: 'button', title: 'Load overrides from a JSON file', onclick: () => this.fileInput.click() }, 'Import'),
        this.fileInput,
        this.note ? h('span.muted', null, this.note) : null,
      ),
    );
  }

  clear(name: string): void {
    void this.save(name, null);
  }

  /** Opens the editor for a card name, listed or not. */
  edit(name: string): void {
    const current = this.ui().overrides.get(name);
    const picks = new Set<Mana>();
    let amount = 1;
    if (current?.kind === 'known') {
      for (const choice of current.choices) if (choice[0]) picks.add(choice[0]);
      amount = current.choices[0]?.length ?? 1;
    }
    this.editing = { name, picks, amount };
    this.render();
    this.element.querySelector('.src-editor')?.scrollIntoView({ block: 'nearest' });
  }

  private editor(state: Editing): HTMLElement {
    const toggles = TYPES.map((t) =>
      h(
        'button.pip-toggle',
        {
          type: 'button',
          class: state.picks.has(t) ? 'on' : '',
          dataset: { c: t },
          title: t === 'C' ? 'Colorless' : `{${t}}`,
          onclick: () => {
            if (state.picks.has(t)) state.picks.delete(t);
            else state.picks.add(t);
            this.render();
          },
        },
        t,
      ),
    );
    const amount = h('select.mini', { title: 'Mana made by one tap' });
    for (let n = 1; n <= 5; n++) amount.append(new Option(`×${n}`, String(n), false, n === state.amount));
    amount.addEventListener('change', () => (state.amount = Number(amount.value)));
    return h(
      'div.src-editor',
      null,
      h('div.src-editor-row', null, h('span.muted', null, 'One tap makes one of:'), ...toggles, amount),
      h(
        'div.src-editor-row',
        null,
        h('button.mini', { type: 'button', onclick: () => void this.save(state.name, overrideFromPicks('any', state.amount)) }, 'Any color'),
        h('button.mini', { type: 'button', onclick: () => void this.save(state.name, { kind: 'none' }) }, 'No mana'),
        h('span.spacer'),
        h('button.mini', { type: 'button', onclick: () => ((this.editing = null), this.render()) }, 'Cancel'),
        h(
          'button.mini.accent',
          { type: 'button', disabled: state.picks.size === 0, onclick: () => void this.save(state.name, overrideFromPicks([...state.picks], state.amount)) },
          'Save',
        ),
      ),
    );
  }

  private async save(name: string, profile: Parameters<Ui['overrides']['set']>[1]): Promise<void> {
    if (this.editing?.name === name) this.editing = null;
    try {
      await this.ui().overrides.set(name, profile);
      this.note = '';
    } catch (error) {
      this.note = `Could not save: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.ui().rerender();
  }

  private exportFile(): void {
    const blob = new Blob([this.ui().overrides.export()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: 'proxy-table-mana-overrides.json' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const count = await this.ui().overrides.import(await file.text());
      this.note = `Imported ${count} override${count === 1 ? '' : 's'}.`;
    } catch (error) {
      this.note = `Import failed: ${error instanceof Error ? error.message : String(error)}`;
    }
    this.ui().rerender();
  }
}
