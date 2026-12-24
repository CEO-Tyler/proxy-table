// Reach: an anti-air battery. A targeting sight sweeps above the card and a grappling hook waits
// at its side; a blocked flyer is locked, hooked and yanked out of the sky.
import * as k from '../kit.js';

/** Dark outline first, then the colored stroke on the same path. */
const stroked = (d: string, cls: string): string => `<path class="rim" d="${d}"/><path class="${cls}" d="${d}"/>`;

const RING = 'M0-30A30 30 0 1 1 0 30A30 30 0 1 1 0-30Z';
const TICKS = 'M0-42V-17M0 17V42M-42 0H-17M17 0H42';
const BRACKETS = 'M-44-26V-44H-26M26-44H44V-26M44 26V44H26M-26 44H-44V26';

const SIGHT =
  '<svg viewBox="-50 -50 100 100">' +
  '<circle class="glass" r="30"/>' +
  `<g class="dial">${stroked(RING, 'line')}</g>` +
  `${stroked(TICKS, 'line')}<circle class="pip" r="5"/>` +
  `<g class="jaws">${stroked(BRACKETS, 'line')}</g>` +
  '</svg>';

// Points up: a shank with barbed claws raking back toward the cable.
const CLAWS = 'M20 7C8 2-1 13 3 31C7 20 11 16 20 17ZM20 7C32 2 41 13 37 31C33 20 29 16 20 17Z';
const FRONT = 'M16 8C15 18 17 24 25 29C23 22 23 15 24 8C22 4 18 4 16 8Z';
const HOOK_HEAD = `${stroked('M20 31V12', 'steel')}<path class="claw" d="${CLAWS}"/><path class="claw" d="${FRONT}"/><circle class="eye" cx="20" cy="35" r="5"/>`;

const ROPE = 'M20 40C20 52 4 52 5 66M5 66a15 7 0 1 0 30 0a15 7 0 1 0-30 0M5 73a15 7 0 0 0 30 0M5 80a15 7 0 0 0 30 0';

/** Markup inside the card's `.fx-reach` layer. */
export const markup =
  `<span class="reach-hook"><svg viewBox="0 0 40 90" preserveAspectRatio="xMidYMax meet">${stroked(ROPE, 'rope')}<g class="head">${HOOK_HEAD}</g></svg></span>` +
  `<span class="reach-sight">${SIGHT}</span>`;
/** True: the layer sits behind the card face. */
export const behind = false;

function piece(name: string, at: k.Point, w: number, h: number, html: string): HTMLElement {
  const el = k.bit(name, at, w, h);
  el.innerHTML = html;
  return el;
}

export async function reach(reacher: HTMLElement, flyer: HTMLElement): Promise<void> {
  const a = k.centre(reacher);
  const b = k.centre(flyer);
  // The hook leaves from the edge of the reacher that faces the flyer.
  const from = { x: a.x, y: a.y + (b.y < a.y ? -a.h / 2 : a.h / 2) };
  const dx = b.x - from.x;
  const dy = b.y - from.y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const size = Math.max(44, b.w * 1.15);

  // 1. The sight swings from the reacher onto the flyer and locks.
  const sight = piece('reach-lock', b, size, size, SIGHT);
  await k.run(sight, [
    { translate: k.px({ x: a.x - b.x, y: a.y - a.h / 2 - b.y }), scale: 0.6, rotate: '-90deg', opacity: 0 },
    { opacity: 1, offset: 0.2 },
    { translate: '0 0', scale: 1.7, rotate: '0deg', opacity: 1, offset: 0.7 },
    { translate: '0 0', scale: 1, rotate: '0deg', opacity: 1 },
  ], { duration: 380, easing: 'ease-out', fill: 'forwards' });
  sight.classList.add('locked');
  k.sound('ping');
  await k.wait(160);

  // 2. The hook fires, paying out its cable.
  const cable = k.bit('reach-cable', { x: from.x + length / 2, y: from.y }, length, 5);
  cable.style.transformOrigin = '0 50%';
  // `rotate`, not `transform`, so that `scale` below shortens the cable along its own length.
  cable.style.rotate = `${angle}rad`;
  const hookSize = Math.max(26, b.w * 0.55);
  const hook = piece('reach-grapple', b, hookSize, hookSize, `<svg viewBox="0 0 40 41">${HOOK_HEAD}</svg>`);
  hook.style.rotate = `${angle + Math.PI / 2}rad`;
  k.sound('snap');
  await Promise.all([
    k.run(cable, [{ scale: '0 1' }, { scale: '1 1' }], { duration: 170, fill: 'forwards' }),
    k.run(hook, [{ translate: k.px({ x: -dx, y: -dy }) }, { translate: '0 0' }], { duration: 170, fill: 'forwards' }),
  ]);

  // 3. It clamps, the cable goes taut, and the flyer is hauled down.
  k.sound('clank');
  void k.ring(b, '#ffffff', b.w * 0.8, 300);
  const share = 0.6;
  const down = { x: -dx * share, y: -dy * share };
  const offsets = [0, 0.16, 0.4, 0.72, 1];
  /** How far along the haul at each offset; below zero is the flyer straining away. */
  const haul = [0, -0.08, 1, 1, 0];
  const easing = ['ease-out', 'cubic-bezier(.7,0,1,.6)', 'linear', 'ease-in-out', 'linear'];
  const frames = (of: (f: number, i: number) => Keyframe): Keyframe[] => haul.map((f, i) => ({ offset: offsets[i]!, easing: easing[i]!, ...of(f, i) }));
  const moved = (f: number): string => k.px({ x: down.x * f, y: down.y * f });
  const ms = 900;
  const held = (i: number): number => (i < 4 ? 1 : 0);
  const impact = async (): Promise<void> => {
    await k.wait(ms * offsets[2]!);
    const at = { x: b.x + down.x, y: b.y + down.y };
    k.sound('anvil');
    void k.fly(k.bit('reach-impact', at, b.w * 2.1), [{ scale: 0.4, opacity: 1 }, { scale: 1, opacity: 1, offset: 0.4 }, { scale: 1.25, opacity: 0 }], { duration: 380, easing: 'ease-out' });
    void k.ring(at, '#ffc233', b.w, 420);
    void k.run(flyer, [{ scale: 1 }, { scale: '1.18 0.8' }, { scale: 1 }], { duration: 240 });
  };
  await Promise.all([
    k.run(flyer, frames((f) => ({ translate: moved(f) })), { duration: ms }),
    k.run(cable, frames((f, i) => ({ scale: `${1 - share * f} 1`, opacity: held(i) })), { duration: ms, fill: 'forwards' }),
    k.run(hook, frames((f, i) => ({ translate: moved(f), opacity: held(i) })), { duration: ms, fill: 'forwards' }),
    k.run(sight, frames((f, i) => ({ translate: moved(f), opacity: held(i) })), { duration: ms, fill: 'forwards' }),
    impact(),
  ]);
  for (const el of [sight, cable, hook]) el.remove();
}
