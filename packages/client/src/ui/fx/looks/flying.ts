// Placeholder moved from actions.ts; redesigned here.
import * as k from '../kit.js';

/** Markup inside the card's `.fx-flying` layer. */
export const markup = '';
/** True: the layer sits behind the card face. */
export const behind = false;

export async function flying(source: HTMLElement, target: Element, groundBlocker?: HTMLElement): Promise<void> {
  if (groundBlocker) {
    // The flyer passes overhead while the blocker leaps, meets the air and falls back.
    void k.wait(200).then(() => bounce(groundBlocker, source));
  }
  await k.lunge(source, target, { ms: 850, arc: 150, share: 0.85 });
}

export async function bounce(blocker: HTMLElement, flyer: Element): Promise<void> {
  const up = k.delta(blocker, flyer, 0.35);
  const c = k.centre(blocker);
  await k.run(blocker, [{ translate: '0 0' }, { translate: k.px(up) }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
  k.sound('clank');
  void k.ring({ x: c.x + up.x, y: c.y + up.y - c.h / 2 }, '#bfe6ff', c.w * 1.3, 400);
  await k.run(blocker, [{ translate: k.px(up) }, { translate: '0 0', offset: 0.6 }, { translate: '0 -10px', offset: 0.8 }, { translate: '0 0' }], { duration: 420, easing: 'ease-in' });
  for (const a of blocker.getAnimations()) if (a.effect?.getTiming().fill === 'forwards') a.cancel();
}

