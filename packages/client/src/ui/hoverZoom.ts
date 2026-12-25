// The enlarged view of the card under the pointer: a large copy beside the card, never off the
// screen, with the picture or, when there is none, the card written out (name, cost, type, text,
// power and toughness). It is drawn on top of the page and takes no pointer events, so clicks, menus
// and drop targets work as if it were not there. It shows only what the table already shows the
// viewer: another player's hidden card is never enlarged.
import './hoverZoom.css';
import type { CardView } from '@proxytable/shared';
import { cardArt, cardBack } from './cardFace.js';
import { cardInfo } from './cards.js';
import { cardSize, CARD_SIZE_PREF } from './cardSize.js';
import { h } from './dom.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { registerSettingsSection } from './settingsDialog.js';
import { registerTableFeature } from './tableFeatures.js';
import type { Ui } from './uiTypes.js';
import { lookup } from './viewModel.js';

const PREF = 'hoverZoom';
const DELAY_MS = 140;
const EDGE = 8;
const GAP = 12;
/** The enlarged card is this many battlefield cards wide. */
export const ZOOM_FACTOR = 3.2;
const CARD_RATIO = 1.4;

export interface HoverZoomPref {
  on: boolean;
}

export function hoverZoomPref(): HoverZoomPref {
  const stored = getPref<Partial<HoverZoomPref>>(PREF, {});
  return { on: stored.on !== false };
}

/** Face-up cards, and face-down ones of the viewer's own. Never another player's hidden card. */
export function canMagnify(card: Element): boolean {
  if (card.classList.contains('mine')) return true;
  const art = card.childNodes[0] as Element | undefined;
  return !card.classList.contains('facedown') && !art?.classList.contains('card-back');
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The size of the enlarged card for this card size, kept small enough for the window. */
export function previewSize(cardWidth: number, viewport: { width: number; height: number }): { width: number; height: number } {
  const wanted = Math.min(440, Math.max(220, cardWidth * ZOOM_FACTOR));
  const width = Math.max(120, Math.round(Math.min(wanted, (viewport.height - EDGE * 2) / CARD_RATIO, viewport.width * 0.45)));
  return { width, height: Math.round(width * CARD_RATIO) };
}

/**
 * Where the enlarged card goes: beside the card it enlarges (to the right, or to the left when
 * there is no room), or above it for a card in the hand, and always wholly inside the window.
 */
export function placePreview(
  anchor: Box,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  prefer: 'side' | 'above' = 'side',
): { left: number; top: number } {
  const clamp = (at: number, extent: number, limit: number): number => Math.max(EDGE, Math.min(at, limit - extent - EDGE));
  const centreX = anchor.left + anchor.width / 2;
  const centreY = anchor.top + anchor.height / 2;
  if (prefer === 'above' && anchor.top - GAP - size.height >= EDGE) {
    return { left: clamp(centreX - size.width / 2, size.width, viewport.width), top: anchor.top - GAP - size.height };
  }
  const right = anchor.left + anchor.width + GAP;
  const left = anchor.left - GAP - size.width;
  const top = clamp(centreY - size.height / 2, size.height, viewport.height);
  if (right + size.width <= viewport.width - EDGE) return { left: right, top };
  if (left >= EDGE) return { left, top };
  // No room on either side: the side with more of it, over the card's edge if it must.
  const roomRight = viewport.width - (anchor.left + anchor.width);
  return { left: clamp(roomRight >= anchor.left ? right : left, size.width, viewport.width), top };
}

/** What the table says about the card beyond its face: counters, tapped, face-down. */
export function previewNotes(card: CardView): string[] {
  const notes: string[] = [];
  for (const [kind, n] of Object.entries(card.counters)) if (n !== 0) notes.push(kind === 'tax' ? `commander tax ${n}` : `${kind} ×${n}`);
  if (card.token) notes.push('token');
  if (card.tapped) notes.push('tapped');
  if (card.faceDown) notes.push('face-down');
  return notes;
}

/**
 * The card's tooltips, and its badges', moved off the page while it is enlarged: the browser would
 * pop them up over the large copy. Returns their words for the copy to write under itself, and a
 * way to put them back. An empty title on the card also silences the tooltip of whatever holds it
 * (a pile's "click to look through it").
 */
export function takeTooltips(card: HTMLElement, name: string): { lines: string[]; restore: () => void } {
  const found: { el: HTMLElement; text: string }[] = [];
  const walk = (el: HTMLElement): void => {
    if (el.title) found.push({ el, text: el.title });
    for (const child of Array.from(el.childNodes) as HTMLElement[]) if (child.childNodes) walk(child);
  };
  walk(card);
  // Elements only: the document at the top has a "title" too, the page's name.
  let around = card.parentNode as HTMLElement | null;
  while (around && !(around.tagName && around.title)) around = around.parentNode as HTMLElement | null;

  const lines = new Set<string>();
  // Counters and tax are already noted under the copy.
  const said = found.filter(({ el }) => !el.classList.contains('counter') && !el.classList.contains('tax'));
  for (const text of [...said.map((s) => s.text), ...(around ? [around.title] : [])]) {
    for (const line of text.split('\n')) {
      // The name is on the card already.
      if (line === name || line === `${name} (face-down)`) continue;
      // "Name: why it cannot be cast" is the why, begun as a sentence.
      if (!line.startsWith(name + ': ')) lines.add(line);
      else {
        const why = line.slice(name.length + 2);
        lines.add(why.charAt(0).toUpperCase() + why.slice(1));
      }
    }
  }

  for (const { el } of found) el.title = '';
  card.title = '';
  return {
    lines: [...lines],
    restore: () => {
      // The table may have written a newer one since.
      for (const { el, text } of found) if (el.title === '') el.title = text;
    },
  };
}

/**
 * The enlarged card: its picture when the table has one, else the card written out from the card
 * database. A card the viewer may not see is drawn as a back.
 */
export function buildPreview(ui: Pick<Ui, 'index' | 'images'>, card: CardView, size: { width: number; height: number }, tips: readonly string[] = []): HTMLElement {
  const face = card.ref === null ? cardBack() : cardArt(card.ref, lookup(ui.index, card), ui.images);
  const notes = previewNotes(card);
  const el = h(
    'div.hover-preview',
    { style: { width: `${size.width}px` } },
    h('div.card.hover-card', { style: { width: `${size.width}px`, height: `${size.height}px` } }, face),
    notes.length > 0 ? h('div.hover-notes', null, ...notes.map((n) => h('span.hover-note', null, n))) : null,
    tips.length > 0 ? h('div.hover-tips', { style: { width: `${size.width}px` } }, ...tips.map((t) => h('div.hover-tip', null, t))) : null,
  );
  el.setAttribute('aria-hidden', 'true');
  return el;
}

registerTableFeature(({ root }, ui) => {
  /** The card under the pointer, whether or not its enlarged copy is showing. */
  let current: HTMLElement | null = null;
  let shown: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dragging = false;
  let giveBack: (() => void) | null = null;

  const hide = (): void => {
    clearTimeout(timer);
    giveBack?.();
    giveBack = null;
    shown?.remove();
    shown = null;
  };
  const show = (animate: boolean): void => {
    hide();
    if (!hoverZoomPref().on || dragging || !current || !root.contains(current) || !canMagnify(current)) return;
    const info = cardInfo(current);
    if (!info) return;
    const viewport = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
    let size = previewSize(cardSize(viewport.height), viewport);
    const rect = current.getBoundingClientRect();
    const taken = takeTooltips(current, info.card.ref?.name ?? 'Face-down card');
    giveBack = taken.restore;
    shown = buildPreview(ui, info.card, size, taken.lines);
    // What is written under the card needs room too: measure it, and shrink the card if need be.
    document.body.append(shown);
    let under = Math.max(0, shown.offsetHeight - size.height);
    if (size.height + under > viewport.height - EDGE * 2) {
      size = previewSize(cardSize(viewport.height), { width: viewport.width, height: viewport.height - under });
      shown.remove();
      shown = buildPreview(ui, info.card, size, taken.lines);
      document.body.append(shown);
      under = Math.max(0, shown.offsetHeight - size.height);
    }
    const whole = { width: size.width, height: size.height + under };
    const at = placePreview({ left: rect.left, top: rect.top, width: rect.width, height: rect.height }, whole, viewport, info.zone === 'hand' ? 'above' : 'side');
    Object.assign(shown.style, { left: `${at.left}px`, top: `${at.top}px` });
    if (!animate) shown.classList.add('still');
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
  // Scrolling moves the card out from beside its copy. (The log scrolling by itself does not.)
  root.addEventListener(
    'scroll',
    (e: Event) => {
      if (current && (e.target as Node).contains(current)) hide();
    },
    true,
  );
  window.addEventListener?.('blur', hide);
  window.addEventListener?.('resize', hide);
  const unsubscribe = [onPref(PREF, hide), onPref(CARD_SIZE_PREF, hide)];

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
      for (const stop of unsubscribe) stop();
      window.removeEventListener?.('blur', hide);
      window.removeEventListener?.('resize', hide);
    },
  };
});

registerSettingsSection({
  id: 'hover-zoom',
  title: 'Enlarged card',
  group: 'board',
  order: 20,
  render(body) {
    const pref = hoverZoomPref();
    const on = h('input', { type: 'checkbox', checked: pref.on });
    on.addEventListener('change', () => setPref(PREF, { on: on.checked }));
    body.append(
      h('label.hover-zoom-row', null, on, 'Show a large copy of the card under the pointer'),
      h('p.muted', null, 'Its size follows the card size above. With this off, the Card tab on the right still shows the card you point at.'),
    );
  },
});
