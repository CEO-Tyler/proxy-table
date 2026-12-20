// Magnifies the card under the pointer. The card itself is left alone: a copy is drawn on top of
// the page at the same spot, so scrolling containers and the window edge cannot cut it off, and it
// takes no pointer events, so clicks, menus and drop targets work as if it were not there. The copy
// is of what is already on screen, so it can show nothing the viewer does not see.
import './hoverZoom.css';
import { h } from './dom.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { registerSettingsSection } from './settingsDialog.js';
import { registerTableFeature } from './tableFeatures.js';

const PREF = 'hoverZoom';
const DELAY_MS = 100;
const EDGE = 4;
export const MIN_SCALE = 1.1;
export const MAX_SCALE = 1.35;

export interface HoverZoomPref {
  on: boolean;
  scale: number;
}

export function hoverZoomPref(): HoverZoomPref {
  const stored = getPref<Partial<HoverZoomPref>>(PREF, {});
  const scale = typeof stored.scale === 'number' && Number.isFinite(stored.scale) ? stored.scale : 1.2;
  return { on: stored.on !== false, scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) };
}

/** Face-up cards, and face-down ones of the viewer's own. Never another player's hidden card. */
export function canMagnify(card: Element): boolean {
  if (card.classList.contains('mine')) return true;
  const art = card.childNodes[0] as Element | undefined;
  return !card.classList.contains('facedown') && !art?.classList.contains('card-back');
}

/**
 * Where to put the unrotated box (`width` x `height`) so that the card, scaled and turned if
 * tapped, stays centred on `center` but inside the window.
 */
export function placePreview(
  center: { x: number; y: number },
  size: { width: number; height: number; tapped: boolean },
  scale: number,
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const clamp = (at: number, extent: number, limit: number): number => {
    const half = (extent * scale) / 2 + EDGE;
    return half * 2 > limit ? limit / 2 : Math.min(limit - half, Math.max(half, at));
  };
  const x = clamp(center.x, size.tapped ? size.height : size.width, viewport.width);
  const y = clamp(center.y, size.tapped ? size.width : size.height, viewport.height);
  return { left: x - size.width / 2, top: y - size.height / 2 };
}

function preview(card: HTMLElement, scale: number): HTMLElement {
  const rect = card.getBoundingClientRect();
  // offsetWidth and offsetHeight ignore the tapped rotation.
  const size = { width: card.offsetWidth, height: card.offsetHeight, tapped: card.classList.contains('tapped') };
  const at = placePreview({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, size, scale, {
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  });
  const copy = card.cloneNode(true) as HTMLElement;
  for (const name of ['title', 'data-iid', 'draggable']) copy.removeAttribute(name);
  copy.classList.remove('dragging');
  copy.classList.add('hover-preview');
  copy.setAttribute('aria-hidden', 'true');
  // The card's size comes from the container it sits in, which the copy is not in.
  Object.assign(copy.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${size.width}px`, height: `${size.height}px` });
  return copy;
}

registerTableFeature(({ root }) => {
  /** The card under the pointer, whether or not its copy is showing. */
  let current: HTMLElement | null = null;
  let shown: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dragging = false;

  const hide = (): void => {
    clearTimeout(timer);
    shown?.remove();
    shown = null;
  };
  const show = (grow: boolean): void => {
    const { on, scale } = hoverZoomPref();
    hide();
    if (!on || dragging || !current || !root.contains(current) || !canMagnify(current)) return;
    shown = preview(current, scale);
    if (!grow) shown.style.transition = 'none';
    document.body.append(shown);
    if (grow) void shown.offsetWidth; // start the transition from the card's own size
    shown.style.scale = String(scale);
  };

  root.addEventListener('pointerover', (e: PointerEvent) => {
    if (e.pointerType === 'touch' || e.buttons !== 0) return;
    dragging = false; // a drag whose card was redrawn elsewhere never sends dragend
    const card = (e.target as Element).closest<HTMLElement>('.card');
    if (card === current) return;
    hide();
    current = card;
    if (card) timer = setTimeout(() => show(true), DELAY_MS);
  });
  root.addEventListener('pointerout', (e: PointerEvent) => {
    if (!current || current.contains(e.relatedTarget as Node | null)) return;
    current = null;
    hide();
  });
  for (const type of ['pointerdown', 'contextmenu']) root.addEventListener(type, hide, true);
  root.addEventListener(
    'dragstart',
    () => {
      dragging = true;
      hide();
    },
    true,
  );
  for (const type of ['dragend', 'drop']) root.addEventListener(type, () => (dragging = false), true);
  // Scrolling moves the card out from under its copy. (The log scrolling by itself does not.)
  root.addEventListener(
    'scroll',
    (e: Event) => {
      if (current && (e.target as Node).contains(current)) hide();
    },
    true,
  );
  window.addEventListener?.('blur', hide);
  window.addEventListener?.('resize', hide);
  const unsubscribe = onPref(PREF, hide);

  return {
    update() {
      if (current && !root.contains(current)) {
        current = null;
        hide();
      } else if (shown) show(false); // the card may have been tapped, flipped or moved
    },
    destroy() {
      current = null;
      hide();
      unsubscribe();
      window.removeEventListener?.('blur', hide);
      window.removeEventListener?.('resize', hide);
    },
  };
});

registerSettingsSection({
  id: 'hover-zoom',
  title: 'Card magnification',
  order: 20,
  render(body) {
    const pref = hoverZoomPref();
    const on = h('input', { type: 'checkbox', checked: pref.on });
    const range = h('input', { type: 'range', min: String(MIN_SCALE), max: String(MAX_SCALE), step: '0.05', value: String(pref.scale), disabled: !pref.on, ariaLabel: 'Magnification' });
    const label = h('span', null, `${pref.scale.toFixed(2)}×`);
    const save = (): void => {
      range.disabled = !on.checked;
      label.textContent = `${Number(range.value).toFixed(2)}×`;
      setPref(PREF, { on: on.checked, scale: Number(range.value) });
    };
    on.addEventListener('change', save);
    range.addEventListener('input', save);
    body.append(h('label.hover-zoom-row', null, on, 'Enlarge the card under the pointer'), h('div.hover-zoom-row', null, 'Size', range, label));
  },
});
