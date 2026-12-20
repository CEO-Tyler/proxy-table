// Pop-up menus (right-click on cards, the library pile, counters). One menu at a time; it lives
// outside the table DOM, so a re-render never closes it.
import { h, setText } from './dom.js';

export type MenuEntry =
  | { label: string; action: () => void; disabled?: boolean; hint?: string; keepOpen?: boolean }
  | { header: string }
  | { separator: true }
  | { element: HTMLElement };

let current: HTMLElement | null = null;
let cleanup: (() => void) | null = null;

export function closeMenu(): void {
  cleanup?.();
  cleanup = null;
  current?.remove();
  current = null;
}

export function isMenuOpen(): boolean {
  return current !== null;
}

/** Opens a menu at a viewport point, kept inside the window. */
export function openMenu(x: number, y: number, entries: MenuEntry[]): void {
  closeMenu();
  const menu = h('div.menu', { role: 'menu' });
  for (const entry of entries) {
    if ('header' in entry) menu.append(h('div.menu-header', null, entry.header));
    else if ('separator' in entry) menu.append(h('div.menu-sep'));
    else if ('element' in entry) menu.append(h('div.menu-row', null, entry.element));
    else {
      const item = h(
        'button.menu-item',
        {
          type: 'button',
          disabled: entry.disabled ?? false,
          title: entry.hint ?? '',
          onclick: () => {
            if (!entry.keepOpen) closeMenu();
            entry.action();
          },
        },
        entry.label,
      );
      menu.append(item);
    }
  }
  document.body.append(menu);
  const rect = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - rect.width - 4))}px`;
  menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - rect.height - 4))}px`;
  current = menu;

  const onDown = (e: Event): void => {
    if (!menu.contains(e.target as Node)) closeMenu();
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') closeMenu();
  };
  // Defer so the click that opened the menu does not close it.
  const timer = setTimeout(() => {
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('contextmenu', onDown, true);
  }, 0);
  document.addEventListener('keydown', onKey);
  cleanup = () => {
    clearTimeout(timer);
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('contextmenu', onDown, true);
    document.removeEventListener('keydown', onKey);
  };
}

/** A number field for menus: "N [3]". Returns the element and a getter. */
export function numberField(label: string, initial: number, min: number, max: number): { element: HTMLElement; value: () => number } {
  const input = h('input.menu-number', { type: 'number', min: String(min), max: String(max), value: String(initial) });
  const element = h('label.menu-field', null, label, input);
  return {
    element,
    value: () => {
      const n = Math.floor(Number(input.value));
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : initial;
    },
  };
}

/** A counter row, "kind  [−] n [+]", whose number is set from outside. */
export function counterControl(kind: string, change: (delta: number) => void, by = 1): { element: HTMLElement; set(value: number): void } {
  const val = h('span.counter-val');
  const element = h(
    'div.counter-row',
    null,
    h('span.counter-kind', null, kind),
    h('button.mini', { type: 'button', title: `Remove a ${kind} counter`, onclick: () => change(-by) }, '−'),
    val,
    h('button.mini', { type: 'button', title: `Add a ${kind} counter`, onclick: () => change(by) }, '+'),
  );
  return { element, set: (value) => setText(val, String(value)) };
}

/** A counter row for menus. */
export function counterRow(kind: string, value: number, change: (delta: number) => void, by = 1): HTMLElement {
  // The menu is not re-rendered by state updates, so it shows the expected value itself.
  let shown = value;
  const row = counterControl(
    kind,
    (delta) => {
      change(delta);
      shown += delta;
      row.set(shown);
    },
    by,
  );
  row.set(value);
  return row.element;
}
