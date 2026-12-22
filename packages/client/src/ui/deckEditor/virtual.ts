// A list that only builds the rows on screen: one tall spacer inside a scrolling box, and the rows
// in view placed inside it. Tens of thousands of rows cost the same as thirty.
import { h } from '../dom.js';

export interface VirtualOptions {
  /** Height of every row in pixels. */
  rowHeight: number;
  /** Builds the row at an index. Called again whenever the row comes into view. */
  renderRow: (index: number) => HTMLElement;
  /** Rows built beyond each edge of the view. */
  overscan?: number;
  /** The height of the scrolling box; the tests give one, the browser is asked otherwise. */
  viewportHeight?: () => number;
  className?: string;
}

export class VirtualList {
  readonly element: HTMLElement;
  private readonly spacer = h('div.de-vspacer');
  private readonly rows = new Map<number, HTMLElement>();
  private count = 0;
  private rowHeight: number;
  private frame = 0;

  constructor(private readonly options: VirtualOptions) {
    this.rowHeight = options.rowHeight;
    this.element = h('div.de-vlist', null, this.spacer);
    if (options.className) this.element.className += ' ' + options.className;
    this.element.addEventListener('scroll', () => this.schedule());
  }

  get length(): number {
    return this.count;
  }

  /** How many rows are built right now. */
  get built(): number {
    return this.rows.size;
  }

  private viewport(): number {
    return this.options.viewportHeight ? this.options.viewportHeight() : this.element.clientHeight;
  }

  /** Rows that fit in the view (at least one). */
  get pageSize(): number {
    return Math.max(1, Math.floor(this.viewport() / this.rowHeight));
  }

  /** A new number of rows (and, if given, a new row height); every row is rebuilt. */
  setCount(count: number, rowHeight?: number): void {
    this.count = count;
    if (rowHeight !== undefined) this.rowHeight = rowHeight;
    this.spacer.style.height = count * this.rowHeight + 'px';
    this.refresh();
  }

  /** Rebuilds the rows in view (the data behind them changed). */
  refresh(): void {
    for (const row of this.rows.values()) row.remove();
    this.rows.clear();
    this.render();
  }

  /** Rebuilds one row if it is in view. */
  refreshRow(index: number): void {
    const old = this.rows.get(index);
    if (!old) return;
    const row = this.place(index);
    old.replaceWith(row);
    this.rows.set(index, row);
  }

  private place(index: number): HTMLElement {
    const row = this.options.renderRow(index);
    row.style.position = 'absolute';
    row.style.top = index * this.rowHeight + 'px';
    row.style.height = this.rowHeight + 'px';
    return row;
  }

  private schedule(): void {
    if (typeof requestAnimationFrame !== 'function') return this.render();
    if (this.frame !== 0) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  /** Builds the rows in view and drops the ones that left it. Reads the layout once, then only writes. */
  render(): void {
    const top = this.element.scrollTop;
    const height = this.viewport();
    const overscan = this.options.overscan ?? 6;
    const first = Math.max(0, Math.floor(top / this.rowHeight) - overscan);
    const last = Math.min(this.count - 1, Math.ceil((top + height) / this.rowHeight) + overscan);
    for (const [index, row] of this.rows) {
      if (index < first || index > last) {
        row.remove();
        this.rows.delete(index);
      }
    }
    for (let index = first; index <= last; index++) {
      if (this.rows.has(index)) continue;
      const row = this.place(index);
      this.rows.set(index, row);
      this.spacer.append(row);
    }
  }

  /** Scrolls just enough to bring a row into view. */
  reveal(index: number): void {
    const top = index * this.rowHeight;
    const height = this.viewport();
    const scroll = this.element.scrollTop;
    if (top < scroll) this.element.scrollTop = top;
    else if (top + this.rowHeight > scroll + height) this.element.scrollTop = top + this.rowHeight - height;
    else return;
    this.render();
  }

  scrollToTop(): void {
    this.element.scrollTop = 0;
  }

  rowElement(index: number): HTMLElement | undefined {
    return this.rows.get(index);
  }

  dispose(): void {
    if (this.frame !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.frame);
  }
}
