// Pieces shared by the screens before the table: the app's mark and name, and section headings.
// Everything here is styled by lobby.css under the `ptl` class, so none of it reaches the table.
import './lobby.css';
import { h } from './dom.js';

/** The app's mark (two fanned cards drawn in CSS) and its name. */
export function brand(size: 'big' | 'small' = 'small'): HTMLElement {
  return h(
    `div.ptl-brand.${size}`,
    null,
    h('span.ptl-mark', { 'aria-hidden': 'true' }, h('span.ptl-mark-a'), h('span.ptl-mark-b')),
    size === 'big' ? h('h1.ptl-brand-name', null, 'Proxy Table') : h('span.ptl-brand-name', null, 'Proxy Table'),
  );
}

/** A section heading with an optional note at its right (a count, "optional"). */
export function heading(text: string, note?: HTMLElement | string | null, level: 'h2' | 'h3' = 'h2'): HTMLElement {
  return h('div.ptl-head', null, h(level, null, text), note === undefined || note === null ? null : typeof note === 'string' ? h('span.ptl-head-note', null, note) : note);
}
