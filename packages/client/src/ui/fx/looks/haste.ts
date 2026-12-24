// Haste: revved up and ready to roll. At rest the card hops on its toes over a spin-dash wheel,
// with speed chevrons and afterimages trailing it. It dashes in, and zips when it attacks.
import * as k from '../kit.js';

/** Markup inside the card's `.fx-haste` layer. */
export const markup =
  '<span class="hs-ghost"></span><span class="hs-ghost hs-far"></span>' +
  '<span class="hs-wheel"><span class="hs-spin"></span></span>' +
  '<span class="hs-chevs"><span class="hs-chev"></span><span class="hs-chev"></span><span class="hs-chev"></span></span>';
/** True: the layer sits behind the card face. */
export const behind = false;

/** A spinning wheel laid over the card while it winds up. */
function spinBall(at: k.Point, size: number, ms: number): void {
  void k.fly(k.bit('hs-ball', at, size), [
    { rotate: '0deg', scale: 0.6, opacity: 0 },
    { opacity: 0.95, scale: 1, offset: 0.25 },
    { opacity: 0.95, scale: 1, offset: 0.8 },
    { rotate: '1440deg', scale: 1.15, opacity: 0 },
  ], { duration: ms, easing: 'ease-in' });
}

export async function hasteEnter(card: HTMLElement): Promise<void> {
  const c = k.centre(card);
  const from = -c.w * 1.8;
  // Dash in, spinning.
  const dash = k.run(card, [
    { translate: `${from}px 0`, rotate: '-1080deg', scale: 0.75, opacity: 0.4 },
    { translate: '0 0', rotate: '0deg', scale: 0.9, opacity: 1 },
  ], { duration: 480, easing: 'cubic-bezier(.3,.1,.5,1)' });
  for (let i = 1; i <= 5; i++) {
    const f = i / 6;
    void k.fly(k.bit('hs-after', { x: c.x + from * (1 - f), y: c.y }, c.w * 0.86, c.h * 0.86), [{ opacity: 0.9 }, { opacity: 0 }], { duration: 300, delay: 480 * f });
  }
  spinBall({ x: c.x, y: c.y }, c.w, 480);
  await dash;
  // Skid to a stop: overshoot, dig the heels in, settle.
  for (let i = 0; i < 3; i++) {
    void k.fly(k.bit('hs-skid', { x: c.x - c.w * 0.45, y: c.y + c.h * (0.38 + i * 0.07) }, c.w * (0.8 - i * 0.15), Math.max(2, c.w * 0.04)), [
      { scale: '0 1', opacity: 1, translate: '0 0' },
      { scale: '1 1', opacity: 1, offset: 0.4 },
      { scale: '1 1', opacity: 0, translate: `${c.w * 0.25}px 0` },
    ], { duration: 460, easing: 'ease-out' });
  }
  await k.run(card, [
    { translate: '0 0', rotate: '0deg', scale: '1 1' },
    { translate: `${c.w * 0.2}px 0`, rotate: '-14deg', scale: '1.1 0.9', offset: 0.35 },
    { translate: `${-c.w * 0.05}px 0`, rotate: '6deg', scale: '0.96 1.05', offset: 0.7 },
    { translate: '0 0', rotate: '0deg', scale: '1 1' },
  ], { duration: 360, easing: 'ease-out' });
  // Snap: READY.
  k.sound('snap');
  const tag = k.bit('hs-ready', c, c.w * 1.1, Math.max(14, c.w * 0.36));
  tag.style.fontSize = `${Math.max(10, c.w * 0.25)}px`;
  void k.ring(c, '#4aa8ff', c.w, 380);
  void k.run(card, [{ scale: 1 }, { scale: 1.1, offset: 0.3 }, { scale: 1 }], { duration: 240 });
  await k.fly(tag, [
    { scale: 2, opacity: 0, rotate: '-8deg' },
    { scale: 1, opacity: 1, rotate: '-8deg', offset: 0.18 },
    { scale: 1, opacity: 1, rotate: '-8deg', offset: 0.8 },
    { scale: 1.15, opacity: 0, rotate: '-8deg' },
  ], { duration: 620, easing: 'ease-out' });
}

export async function hasteAttack(card: HTMLElement, target: Element): Promise<void> {
  const c = k.centre(card);
  const hit = k.delta(card, target, 0.8);
  const rev = 420;
  const zip = 130;
  const moving = card.classList.contains('fx-moving');
  card.classList.add('fx-moving');
  // Pull back and spin up, then let go.
  const back = { x: -hit.x * 0.08, y: -hit.y * 0.08 };
  spinBall({ x: c.x + back.x, y: c.y + back.y }, c.w * 1.05, rev + 40);
  await k.run(card, [
    { translate: '0 0', rotate: '0deg', scale: 1 },
    { translate: k.px(back), rotate: '1080deg', scale: 0.82 },
  ], { duration: rev, easing: 'cubic-bezier(.6,0,.9,.6)', fill: 'forwards' });
  for (let i = 0; i < 6; i++) {
    const f = i / 7;
    void k.fly(k.bit('hs-after', { x: c.x + hit.x * f, y: c.y + hit.y * f }, c.w * 0.92, c.h * 0.92), [
      { opacity: 0.35 + f * 0.6 },
      { opacity: 0 },
    ], { duration: 300, delay: zip * f });
  }
  const strike = k.run(card, [
    { translate: k.px(back), rotate: '0deg', scale: 0.82 },
    { translate: k.px(hit), rotate: '0deg', scale: 1.14, offset: zip / 480 },
    { translate: k.px(hit), rotate: '0deg', scale: 1.02, offset: 0.45 },
    { translate: '0 0', rotate: '0deg', scale: 1 },
  ], { duration: 480, easing: 'ease-in-out' });
  // The wind-up's held last frame must not outlive the strike.
  for (const a of card.getAnimations()) if (a.effect?.getTiming().fill === 'forwards') a.cancel();
  await k.wait(zip);
  void k.ring({ x: c.x + hit.x, y: c.y + hit.y }, '#dff0ff', c.w, 320);
  await strike;
  if (!moving) card.classList.remove('fx-moving');
}
