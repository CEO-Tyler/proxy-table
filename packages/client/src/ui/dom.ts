// A tiny element helper: h('div.card.tapped', { title: 'x', onclick }, child, 'text').

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { dataset?: Record<string, string>; style?: Partial<CSSStyleDeclaration> };

/**
 * Whether `target[key] = value` works. False for read-only DOM properties (an input's `list` or
 * `form`), which must be set as attributes instead: assigning to them throws.
 */
export function isAssignable(target: object, key: string): boolean {
  for (let o: object | null = target; o !== null; o = Object.getPrototypeOf(o) as object | null) {
    const d = Object.getOwnPropertyDescriptor(o, key);
    if (d) return d.set !== undefined || d.writable === true;
  }
  return false;
}

export function h<K extends keyof HTMLElementTagNameMap>(tagAndClasses: K | `${K}.${string}`, props?: Props | null, ...children: Child[]): HTMLElementTagNameMap[K];
export function h(tagAndClasses: string, props?: Props | null, ...children: Child[]): HTMLElement {
  const [tag = 'div', ...classes] = tagAndClasses.split('.');
  const el = document.createElement(tag);
  if (classes.length > 0) el.className = classes.join(' ');
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key === 'dataset') Object.assign(el.dataset, value);
      else if (key === 'style') Object.assign(el.style, value);
      else if (key === 'class') el.className = `${el.className} ${String(value)}`.trim();
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value as EventListener);
      else if (isAssignable(el, key)) (el as unknown as Record<string, unknown>)[key] = value;
      else el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
}

/**
 * Makes `children` the element's children, moving only what has to move (keeps nodes, focus and
 * scroll). A node that stays is never taken out: that would lose a click already started on it.
 */
export function setChildren(el: Element, children: readonly Node[]): void {
  const wanted = new Set<Node>(children);
  for (const node of Array.from(el.childNodes)) if (!wanted.has(node)) node.remove();
  children.forEach((child, i) => {
    const there = el.childNodes[i] ?? null;
    if (there !== child) el.insertBefore(child, there);
  });
}

/** Sets text only when it changed. */
export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/** Renders a mana cost string as compact symbols: "{1}{W}" -> pills. Unknown text is kept as is. */
export function manaCostEl(raw: string): HTMLElement {
  const wrap = h('span.mana-cost');
  for (const half of raw.split(' // ')) {
    if (wrap.childNodes.length > 0) wrap.append(h('span.mana-sep', null, '//'));
    const tokens = half.match(/\{[^}]*\}|\d+|[A-Za-z]/g) ?? [];
    for (const token of tokens) {
      const sym = token.replace(/[{}]/g, '').toUpperCase();
      const color = /^[WUBRGC]$/.test(sym) ? sym : sym.includes('/') ? 'H' : /^\d+$|^X$/.test(sym) ? 'N' : 'O';
      wrap.append(h('span.pip', { dataset: { c: color } }, sym));
    }
  }
  return wrap;
}
