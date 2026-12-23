// The showcase page (cosmetics.html): every cosmetic playing on a little table of its own.
import './gallery.css';
import { AIM } from './aim/index.js';
import { FRAMES } from './frames/index.js';
import { GROUND } from './ground/index.js';
import type { AimCosmetic, AimEffect, Cosmetic, FrameCosmetic, GroundCosmetic, Point, Rect } from './types.js';

interface Scene {
  frame(now: number, dt: number): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
};

function cardFace(stage: HTMLElement, rect: Rect, name: string, extra = ''): HTMLElement {
  const card = el('div', `card ${extra}`);
  card.append(el('span', '', name), el('i'), el('small'));
  Object.assign(card.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.width}px`, height: `${rect.height}px` });
  stage.append(card);
  return card;
}

/** A canvas filling the stage, scaled for the screen and cleared on each call. */
function layer(stage: HTMLElement): () => CanvasRenderingContext2D {
  const canvas = el('canvas');
  stage.append(canvas);
  const ctx = canvas.getContext('2d')!;
  return () => {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(stage.clientWidth * scale);
    const h = Math.round(stage.clientHeight * scale);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return ctx;
  };
}

const centred = (stage: HTMLElement, width: number, cy = 0.5): Rect => ({
  x: (stage.clientWidth - width) / 2,
  y: stage.clientHeight * cy - width * 0.7,
  width,
  height: width * 1.4,
});

function groundScene(stage: HTMLElement, item: GroundCosmetic): Scene {
  const under = layer(stage);
  const rect = centred(stage, 92, 0.55);
  const card = cardFace(stage, rect, 'Test Golem');
  const over = layer(stage);
  let start = -1;
  let waitUntil = 0;
  let effect = item.create(rect);
  stage.addEventListener('click', () => {
    start = -1;
    waitUntil = 0;
  });
  return {
    frame(now, dt) {
      if (now < waitUntil) return;
      if (start < 0) {
        start = now;
        effect = item.create(rect);
        card.animate([{ transform: 'translateY(-40px) scale(1.25)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-in' });
      }
      if (!effect.draw(under(), over(), now - start, dt)) {
        start = -1;
        waitUntil = now + 900;
      }
    },
  };
}

function aimScene(stage: HTMLElement, item: AimCosmetic): Scene {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const a: Rect = { x: 16, y: h - 118, width: 70, height: 98 };
  const b: Rect = { x: w - 86, y: 20, width: 70, height: 98 };
  cardFace(stage, a, 'Attacker');
  cardFace(stage, b, 'Target', 'target');
  const over = layer(stage);
  let pointer: Point | null = null;
  let effect: AimEffect | null = null;
  let start = 0;
  let released = false;
  let clicked = false;
  let waitUntil = 0;
  let t = 0;
  const from = (): Point => ({ x: a.x + a.width / 2, y: a.y + a.height / 2 });
  // Left alone, the end wanders from the middle of the table onto the target card.
  const to = (): Point => {
    if (pointer) return pointer;
    const k = Math.min(1, t / 1100);
    const ease = 1 - (1 - k) ** 3;
    return { x: w * 0.45 + (b.x + 35 - w * 0.45) * ease, y: h * 0.6 + (b.y + 49 - h * 0.6) * ease };
  };
  const at = (e: PointerEvent): Point => {
    const box = stage.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  stage.addEventListener('pointermove', (e) => (pointer = at(e)));
  stage.addEventListener('pointerleave', () => (pointer = null));
  stage.addEventListener('pointerdown', (e) => {
    pointer = at(e);
    clicked = true;
  });
  return {
    frame(now, dt) {
      if (now < waitUntil) return;
      if (!effect) {
        effect = item.create(from, to);
        start = now;
        released = false;
        clicked = false;
      }
      t = now - start;
      if (!released && (clicked || (!pointer && t > 2000))) {
        released = true;
        effect.release();
      }
      if (!effect.draw(over(), t, dt)) {
        effect = null;
        waitUntil = now + 500;
      }
    },
  };
}

function frameScene(stage: HTMLElement, item: FrameCosmetic): Scene {
  const under = layer(stage);
  const rect = centred(stage, 140);
  cardFace(stage, rect, 'Test Golem');
  const over = layer(stage);
  const effect = item.create(rect);
  let t = 0;
  return {
    frame(_now, dt) {
      t += dt;
      effect.draw(under(), over(), t, dt);
    },
  };
}

const scenes = new Map<Element, Scene>();
const visible = new Set<Element>();
const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target);
});

function section<C extends Cosmetic>(app: HTMLElement, title: string, hint: string, items: readonly C[], build: (stage: HTMLElement, item: C) => Scene): void {
  app.append(el('h2', '', title), el('p', '', hint));
  const grid = el('div', 'grid');
  app.append(grid);
  for (const item of items) {
    const figure = el('figure', 'tile');
    const stage = el('div', 'stage');
    const caption = el('figcaption', item.rarity);
    const heading = el('b', '', item.name);
    heading.append(el('em', '', item.rarity));
    caption.append(heading, el('p', '', item.blurb));
    figure.append(stage, caption);
    grid.append(figure);
    scenes.set(stage, build(stage, item));
    watcher.observe(stage);
  }
}

const app = document.getElementById('app')!;
app.append(el('h1', '', 'Card animations'), el('p', '', 'A first set of 15, to pick from. Nothing here is in the game yet.'));
section(app, 'Playing a card', 'What the table does when the card lands. Click to replay.', GROUND, groundScene);
section(app, 'Attacking and targeting', 'Move your mouse over a tile to aim, click to strike.', AIM, aimScene);
section(app, 'Borders and auras', 'Worn by a card for as long as it is on the table.', FRAMES, frameScene);

let last = performance.now();
function tick(now: number): void {
  const dt = Math.min(50, now - last);
  last = now;
  for (const stage of visible) scenes.get(stage)?.frame(now, dt);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
