import { CATEGORY_IDS, hasStoreKey, isCardKind } from '@proxytable/shared';
// The store: browse by kind, try an item, buy it with Pizza Rolls or win it from a chest, equip it.
import './store.css';
import './content/emotes.css';
import { TIERS } from '../cosmetics/rarity.js';
import { playSound } from './audio.js';
import { profileState } from '../progress/profile.js';
import { clearPreviewCard, onPreviewCard, previewCard, usePreviewCard } from './card.js';
import { chestsView } from './chests/view.js';
import { matches } from './search.js';
import { CATEGORIES, CURRENCY, ITEMS, PRICE } from './catalog.js';
import { EMOTES } from './content/emotes.js';
import { preview, type Preview } from './preview.js';
import type { Category, Rarity, StoreItem } from './types.js';
import { SLOTS, buy, coins, copies, earn, equipped, isEquipped, onWallet, owns, resetWallet, toggle, unlockAll } from './wallet.js';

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

const tier = (rarity: Rarity) => TIERS.find((t) => t.id === rarity)!;
const THEMES = [['all', 'All themes'], ['magic', 'Magic'], ['scrolls', 'Elder Scrolls'], ['hoops', 'Basketball'], ['usa', 'America'], ['original', 'Original']] as const;
const price = (item: StoreItem): string => {
  const amount = PRICE[item.rarity];
  return amount === null ? 'Chest only' : `${amount.toLocaleString('en-US')} ${CURRENCY}`;
};
const soundOf = (item: StoreItem): string | null => (item.category === 'sound' ? item.id : item.category === 'emote' ? EMOTES.find((e) => e.id === item.id)!.sound : null);

export interface StoreOptions {
  /** Shows a Back button that calls this. */
  onClose?: () => void;
  /** Which items are listed to begin with; 'owned' is the player's inventory. */
  show?: 'all' | 'owned';
}

const ITEMS_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

/** Fills `root` with the store. Returns a function that stops it. */
export function openStore(root: HTMLElement, { onClose, show: initial = 'all' }: StoreOptions = {}): () => void {
  // The inventory opens on the first kind the player has something of.
  let category: Category = (initial === 'owned' && CATEGORY_IDS.find((c) => ITEMS.some((i) => i.category === c && owns(i.id)))) || 'border';
  let rarity: Rarity | 'all' = 'all';
  let show: 'all' | 'owned' | 'locked' = initial;
  let chosen: StoreItem | null = null;
  let theme: (typeof THEMES)[number][0] = 'all';
  /** What is typed in each tab's search box. */
  const queries: Partial<Record<Category, string>> = {};
  let closed = false;
  /** Set while the Chests tab is the open one. */
  let chests: ReturnType<typeof chestsView> | null = null;
  const chestBox = make('div', 'st-chests');
  chestBox.hidden = true;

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
  const search = make('input', 'st-search');
  search.type = 'search';
  search.addEventListener('input', () => {
    queries[category] = search.value;
    list.scrollTop = 0;
    renderGrid();
  });
  const top = make('div', 'st-top');
  top.append(search, filters);
  list.append(top, note, grid);
  main.append(list, detail);
  if (onClose) head.append(button('st-btn', '← Back', () => close()));
  const picker = make('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.hidden = true;
  const cardBox = make('div', 'st-own');
  const message = make('span', 'st-message');
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (file) usePreviewCard(file).then(() => (message.textContent = ''), (error: Error) => (message.textContent = error.message));
  });
  const renderCardBox = (): void => {
    cardBox.replaceChildren(
      button('st-btn', previewCard() ? 'Change preview card' : 'Preview on my card', () => picker.click()),
      ...(previewCard() ? [button('st-btn', 'Remove', () => clearPreviewCard())] : []),
      message,
    );
  };
  renderCardBox();
  head.append(make('h1', '', 'Store'), cardBox, picker, make('span', 'st-gap'), balance);
  page.append(head, tabs, main, chestBox);
  root.append(page);

  // A tile gets its picture only while it is near the screen: hundreds of canvases at once would crawl.
  const tiles = new Map<Element, Preview>();
  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? mount(e.target as HTMLElement) : unmount(e.target as HTMLElement);
  }, { root: list, rootMargin: '200px' });
  function mount(tile: HTMLElement): void {
    if (tiles.has(tile)) return;
    const view = preview(ITEMS_BY_ID.get(tile.dataset.item!)!);
    tiles.set(tile, view);
    tile.firstElementChild!.replaceWith(view.element);
  }
  function unmount(tile: HTMLElement): void {
    if (!tiles.delete(tile)) return;
    tile.firstElementChild!.replaceWith(placeholder());
  }
  const placeholder = (): HTMLElement => make('div', 'st-stage st-empty');
  let big: Preview | null = null;

  const state = (item: StoreItem): string => (isEquipped(item.id) ? 'Equipped' : !owns(item.id) ? price(item) : copies(item.id) > 1 ? `Owned ×${copies(item.id)}` : 'Owned');

  function renderHead(): void {
    balance.replaceChildren(
      make('b', '', `${coins().toLocaleString('en-US')} ${CURRENCY}`),
      ...(profileState().test
        ? [button('st-btn', `+5,000 test ${CURRENCY}`, () => earn(5000)), button('st-btn', 'Unlock everything', () => unlockAll()), button('st-btn', 'Reset', () => resetWallet())]
        : [make('span', 'st-message', profileState().problem ?? '')]),
    );
  }

  function openChests(): void {
    if (chests) return;
    chests = chestsView();
    // Nothing behind the chests needs to keep drawing.
    watcher.disconnect();
    tiles.clear();
    grid.replaceChildren();
    chosen = null;
    renderDetail();
    main.hidden = true;
    chestBox.hidden = false;
    chestBox.replaceChildren(chests.element);
    renderTabs();
  }

  function closeChests(): void {
    chests?.close();
    chests = null;
    chestBox.replaceChildren();
    chestBox.hidden = true;
    main.hidden = false;
  }

  function renderTabs(): void {
    const chestTab = button(chests ? 'st-tab st-tab-chests on' : 'st-tab st-tab-chests', 'Chests', openChests);
    tabs.replaceChildren(
      ...CATEGORIES.map((c) => {
        const tab = button(c.id === category && !chests ? 'st-tab on' : 'st-tab', `${c.label} ${ITEMS.filter((i) => i.category === c.id).length}`, () => {
          closeChests();
          category = c.id;
          chosen = null;
          list.scrollTop = 0;
          render();
        });
        tab.dataset.category = c.id;
        return tab;
      }),
      chestTab,
    );
  }

  function renderFilters(): void {
    const pick = <T extends string>(current: T, values: readonly T[], set: (v: T) => void): HTMLElement => {
      const group = make('span', 'st-group');
      group.append(...values.map((v) => button(v === current ? `st-chip on ${v}` : `st-chip ${v}`, v, () => (set(v), renderFilters(), renderGrid()))));
      return group;
    };
    const slots = SLOTS[category];
    const select = (options: readonly (readonly [string, string])[], value: string, set: (v: string) => void): HTMLSelectElement => {
      const el = make('select', 'st-select');
      el.append(...options.map(([v, text]) => new Option(text, v)));
      el.value = value;
      el.addEventListener('change', () => {
        set(el.value);
        list.scrollTop = 0;
        renderGrid();
      });
      return el;
    };
    const label = CATEGORIES.find((c) => c.id === category)!.label.toLowerCase();
    search.placeholder = `Search ${label}…`;
    search.value = queries[category] ?? '';
    filters.replaceChildren(
      select([['all', 'All rarities'], ...TIERS.map((t) => [t.id, `${t.label} · ${t.price === null ? 'Chest only' : t.price.toLocaleString('en-US')}`] as const)], rarity, (v) => (rarity = v as Rarity | 'all')),
      select(THEMES, theme, (v) => (theme = v as typeof theme)),
      pick(show, ['all', 'owned', 'locked'], (v) => (show = v)),
      make('span', 'st-count', slots > 1 ? `${equipped(category).length} of ${slots} equipped` : ''),
    );
    note.textContent = CATEGORIES.find((c) => c.id === category)!.note;
  }

  function renderGrid(): void {
    watcher.disconnect();
    tiles.clear();
    const query = queries[category] ?? '';
    const items = ITEMS.filter(
      (i) => i.category === category && (rarity === 'all' || i.rarity === rarity) && (theme === 'all' || (i.flavour ?? 'original') === theme) && (show === 'all' || owns(i.id) === (show === 'owned')) && matches(i, query),
    );
    grid.replaceChildren(
      ...items.map((item) => {
        const tile = button(`st-tile ${item.rarity}`, '', () => {
          chosen = item;
          renderDetail();
          const sound = soundOf(item);
          if (sound) playSound(sound);
        });
        tile.dataset.item = item.id;
        const label = make('span', 'st-label');
        label.append(make('b', '', item.name), make('small', '', tier(item.rarity).label), make('em', '', state(item)));
        tile.style.setProperty('--tier', tier(item.rarity).color);
        tile.append(placeholder(), label);
        tile.addEventListener('mouseenter', () => tiles.get(tile)?.replay?.());
        watcher.observe(tile);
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

  function badge(rarity: Rarity): HTMLElement {
    const t = tier(rarity);
    const el = make('span', `st-rarity ${rarity}`, t.label);
    el.style.setProperty('--tier', t.color);
    return el;
  }

  function renderDetail(): void {
    big = null;
    detail.classList.toggle('open', !!chosen);
    if (!chosen) return detail.replaceChildren();
    const item = chosen;
    big = preview(item, 300, 340);
    const amount = PRICE[item.rarity];
    // A card item is bought again for another copy, and is put on a card in the deck editor.
    const another = owns(item.id) && isCardKind(item.category);
    const action = owns(item.id) && !another
      ? button('st-btn primary', isEquipped(item.id) ? 'Take off' : 'Equip', () => toggle(item.id))
      : amount === null
        ? button('st-btn primary', another ? 'More from chests · Go to Chests' : 'Chest only · Go to Chests', openChests)
        : button('st-btn primary', another ? `Buy another for ${price(item)}` : `Buy for ${price(item)}`, () => {
            void buy(item.id).then((bought) => bought === 'bought' && playSound('sound-coin'));
          });
    if ((another || !owns(item.id)) && amount !== null && (coins() < amount || !hasStoreKey(profileState().profile))) action.disabled = true;
    const actions = make('div', 'st-actions');
    actions.append(action);
    const sound = soundOf(item);
    if (sound) actions.append(button('st-btn', '▶ Hear it', () => playSound(sound)));
    if (big.replay) actions.append(button('st-btn', '▶ Replay', big.replay));
    detail.replaceChildren(button('st-btn st-close', '✕', () => ((chosen = null), renderDetail())), big.element, make('h2', '', item.name), badge(item.rarity), make('p', '', item.blurb), actions);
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
    // The grid is rebuilt on the way back from the chests.
    if (chests) return;
    renderFilters();
    if (show === 'all') refreshTiles();
    else renderGrid();
    renderDetail();
  });

  const uncard = onPreviewCard(() => {
    renderCardBox();
    if (chests) return;
    renderGrid();
    renderDetail();
  });

  let last = performance.now();
  function tick(now: number): void {
    if (closed) return;
    const dt = Math.min(50, now - last);
    last = now;
    for (const view of tiles.values()) view.frame?.(now, dt);
    big?.frame?.(now, dt);
    chests?.frame(now, dt);
    requestAnimationFrame(tick);
  }

  function close(): void {
    if (closed) return;
    closed = true;
    unwatch();
    uncard();
    watcher.disconnect();
    chests?.close();
    page.remove();
    onClose?.();
  }

  render();
  requestAnimationFrame(tick);
  return close;
}
