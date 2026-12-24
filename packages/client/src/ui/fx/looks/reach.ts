// Placeholder moved from actions.ts; redesigned here.
import * as k from '../kit.js';

/** Markup inside the card's `.fx-reach` layer. */
export const markup = '';
/** True: the layer sits behind the card face. */
export const behind = false;

export async function reach(reacher: HTMLElement, flyer: HTMLElement): Promise<void> {
  const a = k.centre(reacher);
  const tethers = [-0.3, 0, 0.3].map((dx) => {
    const b = k.centre(flyer);
    const from = { x: a.x + dx * a.w, y: a.y - a.h / 2 };
    const length = Math.hypot(b.x - from.x, b.y - from.y);
    const line = k.bit('tether', { x: from.x + length / 2, y: from.y }, length, 4);
    line.style.transformOrigin = '0 50%';
    line.style.transform = `rotate(${Math.atan2(b.y - from.y, b.x - from.x)}rad)`;
    return line;
  });
  await Promise.all(tethers.map((t) => k.run(t, [{ clipPath: 'inset(-8px 100% -8px 0)' }, { clipPath: 'inset(-8px 0 -8px 0)' }], { duration: 220, fill: 'forwards' })));
  k.sound('snap');
  for (const t of tethers) void k.fly(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 150 });
  const down = k.delta(flyer, reacher, 0.55);
  await k.run(flyer, [{ translate: '0 0' }, { translate: k.px(down), offset: 0.45 }, { translate: k.px(down), offset: 0.7 }, { translate: '0 0' }], { duration: 800, easing: 'ease-in-out' });
}

