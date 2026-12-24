// The Chests sandbox: every chest on one table, a row per theme. Clicking one opens it.
import '../store.css';
import '../content/emotes.css';
import './chests.css';
import { TIERS, tierOf, type Rarity } from '../../cosmetics/rarity.js';
import { onProfile, profileState } from '../../progress/profile.js';
import { drawChest } from './art.js';
import { odds, openChest } from './loot.js';
import { openOverlay, type Opening } from './opening.js';
import { CHESTS, CHEST_THEMES, type Chest, type ChestTheme } from './types.js';

const SHORT: Record<Rarity, string> = {
  generic: 'Gen', common: 'Com', uncommon: 'Unc', rare: 'Rare', epic: 'Epic', 'super-epic': 'S.Epic', legendary: 'Leg', 'super-legendary': 'S.Leg', 'super-epic-legendary': 'SEL',
};

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
};

interface Tile {
  chest: Chest;
  canvas: HTMLCanvasElement;
  /** 0..1, rising while pointed at. */
  stir: number;
  over: boolean;
}

export function chestsView(): { element: HTMLElement; frame(now: number, dt: number): void; close(): void } {
  const element = make('div', 'chv');
  const bar = make('div', 'chv-bar');
  const scroll = make('div', 'chv-scroll');
  element.append(bar, scroll);

  let opening: Opening | null = null;
  const tiles = new Map<Element, Tile>();
  const seen = new Set<Tile>();
  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const tile = tiles.get(e.target)!;
      if (e.isIntersecting) seen.add(tile);
      else {
        seen.delete(tile);
        // Give the pixels back while it is out of sight.
        tile.canvas.width = tile.canvas.height = 0;
      }
    }
  }, { root: scroll, rootMargin: '120px' });

  function open(tile: Tile): void {
    if (opening) return;
    const { test, profile } = profileState();
    // Off the testing screen only an earned chest opens.
    if (!test && !profile.chests.includes(tile.chest.id)) return;
    const r = tile.canvas.getBoundingClientRect();
    tile.canvas.style.visibility = 'hidden';
    opening = openOverlay(tile.chest, { x: r.left, y: r.top, width: r.width, height: r.height }, () => {
      opening = null;
      tile.canvas.style.visibility = '';
    }, test ? { draw: async (chest) => openChest(chest) } : { once: true });
  }

  function tileOf(chest: Chest): HTMLElement {
    const color = TIERS[tierOf(chest.tier)]!.color;
    const button = make('button', `chv-tile ${chest.tier}`);
    button.type = 'button';
    button.style.setProperty('--tier', color);
    const canvas = make('canvas');
    canvas.width = canvas.height = 0;
    const list = make('span', 'chv-odds');
    for (const { rarity, chance } of odds(chest.tier)) {
      const t = TIERS[tierOf(rarity)]!;
      const one = make('span', '', `${SHORT[rarity]} ${Number(chance.toFixed(1))}%`);
      one.style.color = t.color;
      one.title = `${t.label}: ${Number(chance.toFixed(2))}%`;
      list.append(one);
    }
    button.append(canvas, make('b', '', chest.name), list);
    const tile: Tile = { chest, canvas, stir: 0, over: false };
    button.addEventListener('pointerenter', () => (tile.over = true));
    button.addEventListener('pointerleave', () => (tile.over = false));
    button.addEventListener('click', () => open(tile));
    tiles.set(button, tile);
    watcher.observe(button);
    return button;
  }

  const rows = CHEST_THEMES.map((theme) => {
    const row = make('section', 'chv-row');
    const grid = make('div', 'chv-grid');
    grid.append(...CHESTS.filter((c) => c.theme === theme.id).map(tileOf));
    const head = make('h2', '', theme.name);
    head.append(make('small', '', theme.label));
    row.append(head, grid);
    scroll.append(row);
    return { id: theme.id, row };
  });

  let chosen: ChestTheme | 'all' = 'all';
  const chips = [{ id: 'all' as const, label: 'All themes' }, ...CHEST_THEMES].map((theme) => {
    const chip = make('button', 'st-chip', theme.label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      chosen = theme.id;
      scroll.scrollTop = 0;
      filter();
    });
    bar.append(chip);
    return { id: theme.id, chip };
  });
  const note = make('span', 'chv-note');
  bar.append(note);
  /** How many of each chest are waiting; the testing screen's are free. */
  function count(): void {
    const { test, profile } = profileState();
    note.textContent = test ? 'Test table: opening is free, and what comes out is yours.' : 'Open the chests you have earned. The rest show what they could hold.';
    for (const [button, { chest }] of tiles) {
      const held = profile.chests.filter((id) => id === chest.id).length;
      const name = button.querySelector('b')!;
      name.textContent = !test && held ? `${chest.name} ×${held}` : chest.name;
      (button as HTMLElement).style.opacity = test || held ? '' : '0.55';
    }
  }
  count();
  const off = onProfile(count);
  function filter(): void {
    for (const { id, chip } of chips) {
      chip.classList.toggle('on', id === chosen);
      chip.setAttribute('aria-pressed', String(id === chosen));
    }
    for (const { id, row } of rows) row.hidden = chosen !== 'all' && id !== chosen;
  }
  filter();

  let index = 0;
  function frame(now: number, dt: number): void {
    opening?.frame(now, dt);
    // The table is dimmed behind an opening: leave it still.
    if (opening) return;
    index = 0;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    for (const tile of seen) {
      const { canvas } = tile;
      const size = canvas.clientWidth;
      if (!size) continue;
      const pixels = Math.round(size * scale);
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      tile.stir = Math.max(0, Math.min(1, tile.stir + (tile.over ? dt : -dt) / 260));
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, size, size);
      drawChest(ctx, tile.chest, { x: 0, y: 0, width: size, height: size }, { t: now + index++ * 370, charge: tile.stir * 0.4, open: 0 });
    }
  }

  function close(): void {
    off();
    opening?.close();
    watcher.disconnect();
    seen.clear();
  }

  return { element, frame, close };
}
