// Menace: a fanged maw that chomps, claw marks, and a roar that asks for two blockers.
import * as k from '../kit.js';

/** Rows of fangs, drawn hanging downward. The lower row keeps its canines inward, clear of power and toughness. */
const TEETH = 'M1 5L8 16L12 6L18 25L25 6L31 12L37 5L43 11L50 5L57 11L63 5L69 12L75 6L82 25L88 6L92 16L99 5Z';
const LOWER = 'M1 5L6 11L12 6L20 14L26 6L32 25L39 6L44 11L50 5L56 11L61 6L68 25L75 6L80 11L86 6L92 10L99 5Z';
const GUM = 'M0 0H100V9Q92 3 82 6Q66 8 50 5Q34 8 18 6Q8 3 0 9Z';

const jaw = (side: 'top' | 'bottom'): string =>
  `<svg class="mn-jaw mn-${side}" viewBox="0 0 100 26" preserveAspectRatio="none"><g${side === 'bottom' ? ' transform="matrix(1 0 0 -1 0 26)"' : ''}>` +
  `<path class="mn-tooth" d="${side === 'top' ? TEETH : LOWER}"/><path class="mn-gum" d="${GUM}"/></g></svg>`;

/** Three tapered gashes. */
const CLAWS =
  '<svg viewBox="0 0 40 50" preserveAspectRatio="none"><path d="M2 8Q20 20 24 48Q12 26 2 8Z"/><path d="M11 3Q31 17 33 47Q21 22 11 3Z"/><path d="M22 2Q39 14 39 39Q31 18 22 2Z"/></svg>';

/** Markup inside the card's `.fx-menace` layer. */
export const markup = `${jaw('top')}${jaw('bottom')}<span class="mn-claws">${CLAWS}</span>`;
/** True: the layer sits behind the card face. */
export const behind = false;

const RED = '#ff1f3d';
const NEEDS = 'needs 2 blockers';

/** A jagged star for the roar. */
const SPIKES =
  '<svg viewBox="-50 -50 100 100"><polygon points="' +
  Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2;
    const far = i % 2 ? 31 : i % 4 ? 41 : 49;
    return `${(Math.cos(angle) * far).toFixed(1)},${(Math.sin(angle) * far).toFixed(1)}`;
  }).join(' ') +
  '"/></svg>';

function roar(at: k.Point, size: number, delay: number): void {
  const el = k.bit('menace-roar', at, size);
  el.innerHTML = SPIKES;
  void k.fly(el, [
    { opacity: 0, scale: 0.4 },
    { opacity: 1, scale: 1, offset: 0.25 },
    { opacity: 0, scale: 1.55, rotate: '9deg' },
  ], { duration: 520, delay, easing: 'ease-out' });
}

/** An empty place for a blocker, carrying its number. */
function slot(label: string, at: k.Point, w: number, h: number): HTMLElement {
  const el = k.bit('menace-slot', at, w, h);
  el.textContent = label;
  el.style.fontSize = `${Math.max(16, w * 0.42)}px`;
  void k.run(el, [{ opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1 }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
  return el;
}

/** The words, kept inside the window. */
function banner(at: k.Point, cardWidth: number): HTMLElement {
  const size = Math.min(17, Math.max(11, cardWidth * 0.13));
  const width = size * 11.5;
  const x = Math.min(window.innerWidth - width / 2 - 4, Math.max(width / 2 + 4, at.x));
  const el = k.bit('menace-banner', { x, y: at.y }, width, size * 1.8);
  el.textContent = NEEDS;
  el.style.fontSize = `${size}px`;
  void k.run(el, [{ opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1 }], { duration: 200, delay: 120, fill: 'both' });
  return el;
}

/** The attacker swells over the table; `scale` returns by itself. */
async function loom(card: HTMLElement): Promise<void> {
  const lifted = !card.classList.contains('fx-moving');
  if (lifted) card.classList.add('fx-moving');
  await k.run(card, [
    { scale: 1 },
    { scale: 0.92, offset: 0.12 },
    { scale: 1.3, offset: 0.3 },
    { scale: 1.26, offset: 0.75 },
    { scale: 1 },
  ], { duration: 900, easing: 'ease-out' });
  if (lifted) card.classList.remove('fx-moving');
}

export async function menace(source: HTMLElement, blockers: HTMLElement[] = []): Promise<void> {
  const c = k.centre(source);
  // The slots sit toward the middle of the table, where the blockers come from.
  const dir = c.y > window.innerHeight / 2 ? -1 : 1;
  const looming = loom(source);
  const size = Math.max(c.w, c.h);
  roar(c, size * 1.5, 180);
  roar(c, size * 1.9, 330);
  k.sound('clank');

  const one = blockers.length === 1 ? blockers[0]! : null;
  const pieces: HTMLElement[] = [];
  if (one) {
    const b = k.centre(one);
    // The lone blocker is taken; the place beside it is still empty.
    const side = b.x + b.w * 1.6 > window.innerWidth ? -1 : 1;
    pieces.push(slot('+1', { x: b.x + side * b.w * 1.08, y: b.y }, b.w * 0.9, b.h * 0.9));
    pieces.push(banner({ x: b.x + side * b.w * 0.54, y: b.y - dir * b.h * 0.68 }, b.w));
    await k.wait(300);
    const claws = k.bit('menace-claw', b, b.w * 1.15, b.h * 1.05);
    claws.innerHTML = CLAWS;
    void k.fly(claws, [
      { clipPath: 'inset(0 0 100% 0)', opacity: 1 },
      { clipPath: 'inset(0 0 0% 0)', opacity: 1, offset: 0.18 },
      { clipPath: 'inset(0 0 0% 0)', opacity: 1, offset: 0.75 },
      { clipPath: 'inset(0 0 0% 0)', opacity: 0 },
    ], { duration: 1100 });
    k.sound('snap');
    k.flashOn(one, RED, 450);
    await k.shake(one, 10, 500);
    await k.wait(600);
  } else {
    pieces.push(slot('1', { x: c.x - c.w * 0.6, y: c.y + dir * c.h * 1.22 }, c.w * 0.9, c.h * 0.9));
    pieces.push(slot('2', { x: c.x + c.w * 0.6, y: c.y + dir * c.h * 1.22 }, c.w * 0.9, c.h * 0.9));
    pieces.push(banner({ x: c.x, y: c.y + dir * c.h * 1.88 }, c.w));
    await k.wait(950);
  }
  await Promise.all([looming, ...pieces.map((p) => k.fly(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 }))]);
}
