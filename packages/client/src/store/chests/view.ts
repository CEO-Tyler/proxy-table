// The Chests sandbox: one chest a theme and one for everything. Clicking one opens it.
import '../store.css';
import '../content/emotes.css';
import './chests.css';
import { STORE_TIERS } from '../rarities.js';
import { drawChest } from './art.js';
import { DROPS, poolOf } from './loot.js';
import { openOverlay, type Opening } from './opening.js';
import { CHESTS, type Chest } from './types.js';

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
  const scroll = make('div', 'chv-scroll');
  element.append(make('div', 'chv-bar', 'Test table: opening is free, and what comes out is yours. Drop rates are placeholders.'), scroll);

  let opening: Opening | null = null;
  const tiles: Tile[] = [];

  function open(tile: Tile): void {
    if (opening) return;
    const r = tile.canvas.getBoundingClientRect();
    opening = openOverlay(tile.chest, { x: r.left, y: r.top, width: r.width, height: r.height }, () => (opening = null));
  }

  const grid = make('div', 'chv-grid');
  grid.append(
    ...CHESTS.map((chest) => {
      const button = make('button', `chv-tile ${chest.theme}`);
      button.type = 'button';
      button.style.setProperty('--tier', '#ffae22');
      const canvas = make('canvas');
      canvas.width = canvas.height = 0;
      const list = make('span', 'chv-odds');
      for (const { rarity, chance } of DROPS) {
        const tier = STORE_TIERS.find((t) => t.id === rarity)!;
        const one = make('span', '', `${tier.label} ${chance}%`);
        one.style.color = tier.color;
        list.append(one);
      }
      const inside = STORE_TIERS.reduce((n, t) => n + poolOf(chest.theme, t.id).length, 0);
      button.append(canvas, make('b', '', chest.name), make('small', '', `${inside.toLocaleString('en-US')} items inside`), list);
      const tile: Tile = { chest, canvas, stir: 0, over: false };
      button.addEventListener('pointerenter', () => (tile.over = true));
      button.addEventListener('pointerleave', () => (tile.over = false));
      button.addEventListener('click', () => open(tile));
      tiles.push(tile);
      return button;
    }),
  );
  scroll.append(grid);

  function frame(now: number, dt: number): void {
    opening?.frame(now, dt);
    // The table is dimmed behind an opening: leave it still.
    if (opening) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    tiles.forEach((tile, i) => {
      const { canvas } = tile;
      const size = canvas.clientWidth;
      if (!size) return;
      const pixels = Math.round(size * scale);
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      tile.stir = Math.max(0, Math.min(1, tile.stir + (tile.over ? dt : -dt) / 260));
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, size, size);
      drawChest(ctx, tile.chest, { x: 0, y: 0, width: size, height: size }, { t: now + i * 370, charge: tile.stir * 0.4, open: 0 });
    });
  }

  return { element, frame, close: () => opening?.close() };
}
