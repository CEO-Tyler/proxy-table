// Placeholder moved from actions.ts; redesigned here.
import * as k from '../kit.js';

/** Markup inside the card's `.fx-haste` layer. */
export const markup = '';
/** True: the layer sits behind the card face. */
export const behind = false;

export async function hasteEnter(card: HTMLElement): Promise<void> {
  const c = k.centre(card);
  const sick = k.bit('sickness', c, c.w, c.h);
  for (let i = 0; i < 7; i++) {
    void k.fly(k.bit('speed', { x: c.x - c.w, y: c.y - c.h / 2 + (i * c.h) / 6 }, c.w * 0.9, 4, '#ff8a2a'), [{ translate: '0 0', opacity: 0 }, { opacity: 1, offset: 0.3 }, { translate: `${c.w * 1.2}px 0`, opacity: 0 }], { duration: 360, delay: i * 30 });
  }
  void k.run(card, [{ translate: `${-c.w * 0.8}px 0`, opacity: 0.2 }, { translate: '0 0', opacity: 1 }], { duration: 300, easing: 'ease-out' });
  await k.wait(280);
  k.burst(c, '#ff6a1f', 18, 75, 8);
  await k.fly(sick, [{ clipPath: 'inset(0 0 0 0)', filter: 'none' }, { clipPath: 'inset(0 0 100% 0)', filter: 'sepia(1) saturate(6) hue-rotate(-30deg)' }], { duration: 420 });
}

export function hasteAttack(card: HTMLElement, target: Element): Promise<void> {
  return k.lunge(card, target, { ms: 520, trail: '#ff7a1f' });
}

