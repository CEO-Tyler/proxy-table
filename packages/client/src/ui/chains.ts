// The chain from an enchantment (or anything else put on a card) to what it is on, whoever's that is.
// cards.ts marks each card with what it is on (data-on, or data-on-seat for a player); this draws one
// chain for each over the table, on both kinds of table. It never takes a click.
import { registerTableFeature } from './tableFeatures.js';

export interface ChainPair {
  from: HTMLElement;
  to: HTMLElement;
}

const SVG = 'http://www.w3.org/2000/svg';
/** After the last change: by then a card has finished sliding or turning. */
const SETTLE_MS = 350;

/** Every chain the table below `root` calls for: both ends must be on screen. */
export function chainPairs(root: HTMLElement): ChainPair[] {
  const cards = new Map<string, HTMLElement>();
  const seats = new Map<string, HTMLElement>();
  const tied: HTMLElement[] = [];
  const walk = (el: HTMLElement): void => {
    const data = el.dataset;
    if (data?.iid) cards.set(data.iid, el);
    if (data?.lifeSeat !== undefined) seats.set(data.lifeSeat, el);
    if (data?.on || data?.onSeat) tied.push(el);
    for (const child of Array.from(el.childNodes)) if ((child as HTMLElement).dataset) walk(child as HTMLElement);
  };
  walk(root);
  return tied.flatMap((from) => {
    const to = from.dataset.on ? cards.get(from.dataset.on) : seats.get(from.dataset.onSeat!);
    return to && to !== from ? [{ from, to }] : [];
  });
}

type Point = { x: number; y: number };

/** A slightly slack chain between two points, as an SVG path. */
export function chainPath(a: Point, b: Point): string {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const sag = Math.min(40, length * 0.12);
  const r = (n: number): string => n.toFixed(1);
  return `M${r(a.x)} ${r(a.y)} Q${r((a.x + b.x) / 2)} ${r((a.y + b.y) / 2 + sag)} ${r(b.x)} ${r(b.y)}`;
}

registerTableFeature(({ root, main }) => {
  if (typeof document.createElementNS !== 'function') return {};
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'chains');
  svg.setAttribute('aria-hidden', 'true');
  root.append(svg);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chained: HTMLElement[] = [];

  const draw = (): void => {
    const pairs = chainPairs(root);
    for (const el of chained) el.classList.remove('chained');
    chained = pairs.map((p) => p.to);
    for (const el of chained) el.classList.add('chained');
    const origin = root.getBoundingClientRect();
    const paths: SVGElement[] = [];
    for (const { from, to } of pairs) {
      const f = from.getBoundingClientRect();
      const t = to.getBoundingClientRect();
      if (!(f.width > 0 && t.width > 0)) continue;
      // A card tucked under its host shows its left edge only: the chain starts there.
      const overlapping = f.left < t.right && t.left < f.right && f.top < t.bottom && t.top < f.bottom;
      const a = { x: f.left - origin.left + (overlapping ? 6 : f.width / 2), y: f.top - origin.top + f.height / 2 };
      const b = { x: t.left - origin.left + t.width / 2, y: t.top - origin.top + t.height / 2 };
      for (const cls of ['chain-metal', 'chain-hole']) {
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('class', cls);
        path.setAttribute('d', chainPath(a, b));
        paths.push(path);
      }
    }
    svg.replaceChildren(...paths);
  };
  const drawSoon = (): void => {
    draw();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(draw);
    clearTimeout(timer);
    timer = setTimeout(draw, SETTLE_MS);
  };
  window.addEventListener?.('resize', drawSoon);
  main.addEventListener('scroll', drawSoon, true);
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(drawSoon) : null;
  observer?.observe(main);
  return {
    update: drawSoon,
    destroy: () => {
      clearTimeout(timer);
      window.removeEventListener?.('resize', drawSoon);
      observer?.disconnect();
      svg.remove();
    },
  };
});
