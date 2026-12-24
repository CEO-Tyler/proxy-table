// The store: browse by kind, try an item, buy it with coins, equip it.
import './store.css';
import './content/emotes.css';
import { playSound } from './audio.js';
import { CATEGORIES, CURRENCY, ITEMS, PRICE } from './catalog.js';
import { EMOTES } from './content/emotes.js';
import { preview, type Preview } from './preview.js';
import type { Category, Rarity, StoreItem } from './types.js';
import { SLOTS, buy, coins, earn, equipped, isEquipped, onWallet, owns, resetWallet, toggle, unlockAll } from './wallet.js';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
};
const button = (className: string, text: string, onClick: () => void): HTMLButtonElement => {
  const el = make('button', className, text);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
};

const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary'];
const price = (item: StoreItem): string => `${PRICE[item.rarity].toLocaleString('en-US')} ${CURRENCY}`;
const soundOf = (item: StoreItem): string | null => (item.category === 'sound' ? item.id : item.category === 'emote' ? EMOTES.find((e) => e.id === item.id)!.sound : null);

export interface StoreOptions {
  /** Shows a Back button that calls this. */
  onClose?: () => void;
}

/** Fills `root` with the store. Returns a function that stops it. */
export function openStore(root: HTMLElement, { onClose }: StoreOptions = {}): () => void {
  let category: Category = 'border';
  let rarity: Rarity | 'all' = 'all';
  let show: 'all' | 'owned' | 'locked' = 'all';
  let chosen: StoreItem | null = null;
  let closed = false;

  const page = make('div', 'st');
  const head = make('header', 'st-head');
  const balance = make('div', 'st-balance');
  const tabs = make('nav', 'st-tabs');
  const filters = make('div', 'st-filters');
  const note = make('p', 'st-note');
  const grid = make('div', 'st-grid');
  const detail = make('aside', 'st-detail');
  const main = make('div', 'st-main');
  const list = make('div', 'st-list');
  list.append(filters, note, grid);
  main.append(list, detail);
  if (onClose) head.append(button('st-btn', '← Back', () => close()));
  head.append(make('h1', '', 'Store'), make('span', 'st-gap'), balance);
  page.append(head, tabs, main);
  root.append(page);

  // Only the tiles on screen are drawn: fifty canvases at once would crawl.
  const tiles = new Map<Element, Preview>();
  const visible = new Set<Element>();
  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
  }, { root: list });
  let big: Preview | null = null;

  const state = (item: StoreItem): string => (isEquipped(item.id) ? 'Equipped' : owns(item.id) ? 'Owned' : price(item));

  function renderHead(): void {
    balance.replaceChildren(
      make('b', '', `${coins().toLocaleString('en-US')} ${CURRENCY}`),
      button('st-btn', `+5,000 test ${CURRENCY.toLowerCase()}`, () => earn(5000)),
      button('st-btn', 'Unlock everything', () => unlockAll()),
      button('st-btn', 'Reset', () => resetWallet()),
    );
  }

  function renderTabs(): void {
    tabs.replaceChildren(
      ...CATEGORIES.map((c) => {
        const tab = button(c.id === category ? 'st-tab on' : 'st-tab', `${c.label} ${ITEMS.filter((i) => i.category === c.id).length}`, () => {
          category = c.id;
          chosen = null;
          list.scrollTop = 0;
          render();
        });
        tab.dataset.category = c.id;
        return tab;
      }),
    );
  }

  function renderFilters(): void {
    const pick = <T extends string>(current: T, values: readonly T[], set: (v: T) => void): HTMLElement => {
      const group = make('span', 'st-group');
      group.append(...values.map((v) => button(v === current ? `st-chip on ${v}` : `st-chip ${v}`, v, () => (set(v), renderFilters(), renderGrid()))));
      return group;
    };
    const slots = SLOTS[category];
    filters.replaceChildren(
      pick<Rarity | 'all'>(rarity, ['all', ...RARITIES], (v) => (rarity = v)),
      pick(show, ['all', 'owned', 'locked'], (v) => (show = v)),
      make('span', 'st-count', slots > 1 ? `${equipped(category).length} of ${slots} equipped` : ''),
    );
    note.textContent = CATEGORIES.find((c) => c.id === category)!.note;
  }

  function renderGrid(): void {
    watcher.disconnect();
    tiles.clear();
    visible.clear();
    const items = ITEMS.filter((i) => i.category === category && (rarity === 'all' || i.rarity === rarity) && (show === 'all' || owns(i.id) === (show === 'owned')));
    grid.replaceChildren(
      ...items.map((item) => {
        const tile = button(`st-tile ${item.rarity}`, '', () => {
          chosen = item;
          renderDetail();
          const sound = soundOf(item);
          if (sound) playSound(sound);
        });
        tile.dataset.item = item.id;
        const view = preview(item);
        const label = make('span', 'st-label');
        label.append(make('b', '', item.name), make('em', '', state(item)));
        tile.append(view.element, label);
        if (view.replay) tile.addEventListener('mouseenter', view.replay);
        if (view.frame) {
          tiles.set(tile, view);
          watcher.observe(tile);
        }
        return tile;
      }),
    );
    if (!items.length) grid.append(make('p', 'st-note', 'Nothing here with those filters.'));
  }

  function refreshTiles(): void {
    for (const tile of grid.querySelectorAll<HTMLElement>('.st-tile')) {
      const item = ITEMS.find((i) => i.id === tile.dataset.item)!;
      tile.querySelector('em')!.textContent = state(item);
      tile.classList.toggle('equipped', isEquipped(item.id));
    }
  }

  function renderDetail(): void {
    big = null;
    detail.classList.toggle('open', !!chosen);
    if (!chosen) return detail.replaceChildren();
    const item = chosen;
    big = preview(item, 300, 340);
    const action = owns(item.id)
      ? button('st-btn primary', isEquipped(item.id) ? 'Take off' : 'Equip', () => toggle(item.id))
      : button('st-btn primary', `Buy for ${price(item)}`, () => {
          if (buy(item.id) === 'bought') playSound('sound-coin');
        });
    if (!owns(item.id) && coins() < PRICE[item.rarity]) action.disabled = true;
    const actions = make('div', 'st-actions');
    actions.append(action);
    const sound = soundOf(item);
    if (sound) actions.append(button('st-btn', '▶ Hear it', () => playSound(sound)));
    if (big.replay) actions.append(button('st-btn', '▶ Replay', big.replay));
    detail.replaceChildren(button('st-btn st-close', '✕', () => ((chosen = null), renderDetail())), big.element, make('h2', '', item.name), make('span', `st-rarity ${item.rarity}`, item.rarity), make('p', '', item.blurb), actions);
  }

  function render(): void {
    renderHead();
    renderTabs();
    renderFilters();
    renderGrid();
    refreshTiles();
    renderDetail();
  }

  const unwatch = onWallet(() => {
    renderHead();
    renderFilters();
    if (show === 'all') refreshTiles();
    else renderGrid();
    renderDetail();
  });

  let last = performance.now();
  function tick(now: number): void {
    if (closed) return;
    const dt = Math.min(50, now - last);
    last = now;
    for (const tile of visible) tiles.get(tile)?.frame?.(now, dt);
    big?.frame?.(now, dt);
    requestAnimationFrame(tick);
  }

  function close(): void {
    if (closed) return;
    closed = true;
    unwatch();
    watcher.disconnect();
    page.remove();
    onClose?.();
  }

  render();
  requestAnimationFrame(tick);
  return close;
}
