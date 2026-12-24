// The sample page: the six borders side by side, the LeBron entrance, and a crate to open.
import '../ui/theme.css';
import './sample.css';
import type { FrameEffect, Rect } from '../cosmetics/types.js';
import { SAMPLE_BORDERS } from './borders.js';
import { spin, type Prize } from './crate.js';
import { LEBRON } from './lebron.js';

const TIERS: Record<string, { label: string; color: string; weight: number }> = {
  common: { label: 'Common', color: '#b0b8c8', weight: 50 },
  uncommon: { label: 'Uncommon', color: '#4ad66d', weight: 26 },
  rare: { label: 'Rare', color: '#3b9dff', weight: 13 },
  epic: { label: 'Epic', color: '#b86bff', weight: 7 },
  legendary: { label: 'Legendary', color: '#ffb020', weight: 3 },
  'super-epic-legendary': { label: 'Super Epic Legendary', color: '#ff3d6e', weight: 1 },
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

/** A canvas of the given size with its drawing scaled for the screen. */
function canvas(width: number, height: number): { node: HTMLCanvasElement; clear: () => CanvasRenderingContext2D } {
  const node = el('canvas');
  const scale = Math.min(2, window.devicePixelRatio || 1);
  node.width = width * scale;
  node.height = height * scale;
  node.style.width = `${width}px`;
  node.style.height = `${height}px`;
  const ctx = node.getContext('2d')!;
  return {
    node,
    clear() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, node.width, node.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      return ctx;
    },
  };
}

function face(c: CanvasRenderingContext2D, r: Rect): void {
  c.fillStyle = '#1c2538';
  c.beginPath();
  c.roundRect(r.x, r.y, r.width, r.height, r.width * 0.06);
  c.fill();
  c.fillStyle = '#2d3a57';
  c.fillRect(r.x + r.width * 0.08, r.y + r.height * 0.14, r.width * 0.84, r.height * 0.4);
  c.fillStyle = '#e8ecf6';
  c.font = `bold ${r.width * 0.09}px system-ui, sans-serif`;
  c.textAlign = 'left';
  c.fillText('Your Card', r.x + r.width * 0.08, r.y + r.height * 0.09);
  c.textAlign = 'right';
  c.fillText('3/3', r.x + r.width * 0.9, r.y + r.height * 0.94);
}

const W = 300;
const H = 380;
const CARD: Rect = { x: 75, y: 90, width: 150, height: 210 };
const frames: ((now: number, dt: number) => void)[] = [];

function stage(width: number, height: number, rect: Rect): { node: HTMLElement; under: ReturnType<typeof canvas>; over: ReturnType<typeof canvas>; card: ReturnType<typeof canvas> } {
  const node = el('div', 'sm-stage');
  node.style.width = `${width}px`;
  node.style.height = `${height}px`;
  const under = canvas(width, height);
  const card = canvas(width, height);
  const over = canvas(width, height);
  face(card.clear(), rect);
  node.append(under.node, card.node, over.node);
  return { node, under, over, card };
}

const prizes: Prize[] = [];
const grid = el('div', 'sm-grid');
for (const border of SAMPLE_BORDERS) {
  const tier = TIERS[border.rarity]!;
  const show = stage(W, H, CARD);
  const effect: FrameEffect = border.create(CARD);
  let t = 0;
  frames.push((_now, dt) => {
    t += dt;
    effect.draw(show.under.clear(), show.over.clear(), t, dt);
  });
  const box = el('figure', 'sm-item');
  box.style.setProperty('--tier', tier.color);
  box.append(show.node, el('b', 'sm-tier', tier.label), el('h3', '', border.name), el('p', '', border.blurb));
  grid.append(box);

  // Its picture on the reel: one moment of it, shrunk.
  const still = stage(W, H, CARD);
  border.create(CARD).draw(still.under.clear(), still.over.clear(), 1300, 16);
  const picture = el('canvas');
  picture.width = 232;
  picture.height = 280;
  const p = picture.getContext('2d')!;
  for (const layer of [still.under, still.card, still.over]) p.drawImage(layer.node, layer.node.width * 0.08, layer.node.height * 0.06, layer.node.width * 0.84, layer.node.height * 0.89, 0, 0, 232, 280);
  prizes.push({ name: border.name, tier: border.rarity, label: tier.label, color: tier.color, weight: tier.weight, picture });
}

// The entrance.
const entrance = stage(520, 440, { x: 200, y: 200, width: 120, height: 168 });
let running = LEBRON.create({ x: 200, y: 200, width: 120, height: 168 });
let since = 0;
let playing = true;
const replay = el('button', 'st-btn primary', 'Play it again');
replay.addEventListener('click', () => {
  running = LEBRON.create({ x: 200, y: 200, width: 120, height: 168 });
  since = 0;
  playing = true;
});
frames.push((_now, dt) => {
  if (!playing) return;
  since += dt;
  playing = running.draw(entrance.under.clear(), entrance.over.clear(), since, dt);
  if (!playing) {
    entrance.under.clear();
    entrance.over.clear();
  }
});

// The crate.
const reel = el('div', 'cr-reel');
const result = el('p', 'cr-result', 'Basketball crate');
const open = el('button', 'st-btn primary cr-open', 'Open the crate');
open.addEventListener('click', () => {
  open.disabled = true;
  result.textContent = 'Rolling…';
  result.style.color = '';
  void spin(reel, prizes).then((won) => {
    open.disabled = false;
    open.textContent = 'Open another';
    result.textContent = `${won.label}: ${won.name}`;
    result.style.color = won.color;
  });
});

const page = el('main', 'sm-page');
page.append(el('h1', '', 'Basketball sample'), el('p', 'sm-note', 'One border at each rarity, the crate, and a bonus entrance. Nothing here touches your collection.'), el('h2', '', 'Crate'), reel, result, open, el('h2', '', 'Borders, worst to best'), grid, el('h2', '', 'Bonus entrance: Chalk Toss'), entrance.node, replay);
document.getElementById('app')!.append(page);

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(50, now - last);
  last = now;
  for (const frame of frames) frame(now, dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
