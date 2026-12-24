// Placeholder moved from actions.ts; redesigned here.
import * as k from '../kit.js';

/** Markup inside the card's `.fx-menace` layer. */
export const markup = '';
/** True: the layer sits behind the card face. */
export const behind = false;

export async function menace(source: HTMLElement, blockers: HTMLElement[] = []): Promise<void> {
  const c = k.centre(source);
  // The slots sit toward the middle of the table, where the blockers come from.
  const dir = c.y > window.innerHeight / 2 ? -1 : 1;
  const slots = [-0.6, 0.6].map((dx) => k.bit('slot', { x: c.x + dx * c.w, y: c.y + dir * c.h * 1.05 }, c.w * 0.9, c.h * 0.9));
  for (const slot of slots) void k.run(slot, [{ opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }], { duration: 220, fill: 'forwards' });
  await k.wait(450);
  if (blockers.length === 1) {
    const one = blockers[0]!;
    const b = k.centre(one);
    void k.ring(b, '#ff2e4d', b.w * 1.5, 450);
    k.flashOn(one, '#ff2e4d', 450);
    await k.shake(one, 9, 500);
    await k.ring(b, '#ff2e4d', b.w * 1.5, 450);
  }
  await k.wait(250);
  await Promise.all(slots.map((s) => k.fly(s, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 })));
}

