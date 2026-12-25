// The Keywords tab: every keyword, searchable, each opening its plain-words explanation on a click.
import { h, setChildren } from './dom.js';
import { searchKeywords, type Keyword } from './keywords.js';

export class CompendiumPanel {
  readonly element: HTMLElement;
  private readonly list = h('div.kw-list');
  private readonly open = new Set<string>();
  private query = '';

  constructor() {
    const search = h('input.kw-search', { type: 'search', placeholder: 'Search: flying, scry, "blocked by two"…', ariaLabel: 'Search the keywords' });
    search.addEventListener('input', () => {
      this.query = search.value;
      this.draw();
    });
    this.element = h('section.compendium', null, search, this.list);
    this.draw();
  }

  private draw(): void {
    const found = searchKeywords(this.query);
    setChildren(this.list, found.length > 0 ? found.map((k) => this.entry(k)) : [h('p.muted', null, 'No keyword like that.')]);
  }

  private entry(k: Keyword): HTMLElement {
    const open = this.open.has(k.name);
    const name = h('button.kw-name', { type: 'button', onclick: () => {
      if (!this.open.delete(k.name)) this.open.add(k.name);
      this.draw();
    } }, k.name);
    name.setAttribute('aria-expanded', String(open));
    return h('div.kw-entry', null, name, open ? h('p.kw-said', null, k.text) : null);
  }
}
