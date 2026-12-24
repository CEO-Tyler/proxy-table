// The action and impact effects. Each takes elements on screen; nothing here knows the game rules.
// Cards move with `translate` and `scale`, which leave a tapped card's rotation alone.
import { fxSound, type FxSound } from './sfx.js';
import { terrainOf, tintOf } from './idle.js';

export interface Stage {
  /** 0 to 1; 0 is silent. */
  volume: number;
}

export const stage: Stage = { volume: 0.7 };
const sound = (s: FxSound): void => fxSound(s, stage.volume);

interface Point {
  x: number;
  y: number;
}

const centre = (el: Element): Point & { w: number; h: number } => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};
const delta = (from: Element, to: Element, share: number): Point => {
  const a = centre(from);
  const b = centre(to);
  return { x: (b.x - a.x) * share, y: (b.y - a.y) * share };
};
const px = (p: Point): string => `${p.x}px ${p.y}px`;

export const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

function run(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  const animation = el.animate(frames, options);
  // A page in the background never finishes an animation: do not wait on it for ever.
  const length = Number(options.duration ?? 0) + Number(options.delay ?? 0);
  return Promise.race([animation.finished.then(() => undefined, () => undefined), wait(length + 120)]);
}

function layer(): HTMLElement {
  let el = document.querySelector<HTMLElement>('body > .fxlayer');
  if (!el) {
    el = document.createElement('div');
    el.className = 'fxlayer';
    document.body.append(el);
  }
  return el;
}

/** One throwaway piece in the overlay, centred on a point. */
function bit(className: string, at: Point, w: number, h = w, color?: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'fxbit ' + className;
  Object.assign(el.style, { left: `${at.x - w / 2}px`, top: `${at.y - h / 2}px`, width: `${w}px`, height: `${h}px` });
  if (color) el.style.setProperty('--tint', color);
  layer().append(el);
  return el;
}

async function fly(el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): Promise<void> {
  await run(el, frames, { fill: 'both', ...options });
  el.remove();
}

/** A burst of particles thrown out from a point. */
export function burst(at: Point, color: string, count = 14, reach = 70, size = 9): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
    const far = reach * (0.55 + ((i * 7) % 10) / 20);
    void fly(bit('dot', at, size, size, color), [
      { translate: '0 0', opacity: 1, scale: 1 },
      { translate: `${Math.cos(angle) * far}px ${Math.sin(angle) * far}px`, opacity: 0, scale: 0.2 },
    ], { duration: 520, easing: 'cubic-bezier(.2,.7,.4,1)' });
  }
}

export function ring(at: Point, color: string, size: number, ms = 520): Promise<void> {
  return fly(bit('ring', at, size, size, color), [{ scale: 0.2, opacity: 1 }, { scale: 1.6, opacity: 0 }], { duration: ms, easing: 'ease-out' });
}

export function shake(el: Element, strength = 8, ms = 360): Promise<void> {
  return run(el, [0, -1, 1, -0.7, 0.7, -0.3, 0].map((f) => ({ translate: `${f * strength}px 0` })), { duration: ms });
}

export function screenShake(): void {
  void shake(document.querySelector('main') ?? document.body, 14, 450);
}

function flashOn(el: Element, color: string, ms = 500): void {
  const c = centre(el);
  void fly(bit('wash', c, c.w, c.h, color), [{ opacity: 0.85 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
}

interface LungeOptions {
  ms?: number;
  share?: number;
  /** Lift above the straight line, in pixels. */
  arc?: number;
  /** Left behind along the way: an afterimage of this color. */
  trail?: string;
  /** Stay upright instead of leaning into the attack. */
  upright?: boolean;
  onHit?: () => void;
}

/** A card darts at a target and returns. */
export async function lunge(card: HTMLElement, target: Element, o: LungeOptions = {}): Promise<void> {
  const ms = o.ms ?? 460;
  const hit = delta(card, target, o.share ?? 0.7);
  const mid = { x: hit.x * 0.5, y: hit.y * 0.5 - (o.arc ?? 0) };
  // A tapped card is already turned by the table's own style; this only adds a lean.
  const lean = o.upright ? '0deg' : '6deg';
  if (o.trail) {
    const from = centre(card);
    for (let i = 1; i <= 5; i++) {
      const at = { x: from.x + (hit.x * i) / 6, y: from.y + (hit.y * i) / 6 - (o.arc ?? 0) * Math.sin((i / 6) * Math.PI) };
      void fly(bit('ghost', at, from.w * 0.9, from.h * 0.9, o.trail), [{ opacity: 0 }, { opacity: 0.55, offset: 0.2 }, { opacity: 0 }], { duration: 380, delay: (ms * 0.45 * i) / 6 });
    }
  }
  card.classList.add('fx-moving');
  setTimeout(() => o.onHit?.(), ms * 0.55);
  await run(card, [
    { translate: '0 0', rotate: '0deg', scale: 1 },
    { translate: px(mid), scale: 1.12, offset: 0.3 },
    { translate: px(hit), rotate: lean, scale: 1.08, offset: 0.55 },
    { translate: '0 0', rotate: '0deg', scale: 1 },
  ], { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)' });
  card.classList.remove('fx-moving');
}

/** A slash mark across a target. */
function slash(target: Element, color: string, weight: number): void {
  const c = centre(target);
  const el = bit('slash', c, c.w * 1.3, weight, color);
  void fly(el, [{ scale: '0 1', opacity: 1, rotate: '-35deg' }, { scale: '1 1', opacity: 1, rotate: '-35deg', offset: 0.4 }, { scale: '1.15 0.3', opacity: 0, rotate: '-35deg' }], { duration: 420, easing: 'ease-out' });
}

// ---- impacts --------------------------------------------------------------------------------

export async function deathtouch(source: HTMLElement, target: HTMLElement): Promise<void> {
  await lunge(source, target);
  const c = centre(target);
  burst(c, '#58e04a', 16, 80, 12);
  burst(c, '#0e2410', 10, 55, 16);
  void fly(bit('skull', c, c.w, c.w), [{ scale: 0.4, opacity: 0 }, { scale: 1.1, opacity: 1, offset: 0.3 }, { scale: 1.3, opacity: 0, translate: '0 -18px' }], { duration: 850 });
  await run(target, [
    { filter: 'none', opacity: 1 },
    { filter: 'hue-rotate(60deg) saturate(2) brightness(.8)', opacity: 1, offset: 0.25 },
    { filter: 'grayscale(1) brightness(.35) blur(3px)', opacity: 0.1, scale: 0.85, translate: '0 16px' },
  ], { duration: 900, easing: 'ease-in' });
}

export async function defenderClank(card: HTMLElement): Promise<void> {
  const c = centre(card);
  await run(card, [{ translate: '0 0' }, { translate: '0 -26px' }], { duration: 120, easing: 'ease-in' });
  sound('clank');
  void fly(bit('barrier', { x: c.x, y: c.y - c.h / 2 - 20 }, c.w * 1.5, 8), [{ opacity: 1 }, { opacity: 0 }], { duration: 600 });
  burst({ x: c.x, y: c.y - c.h / 2 - 20 }, '#cfd6e4', 9, 40, 6);
  await shake(card, 7);
}

export async function doubleStrike(source: HTMLElement, target: HTMLElement, which: 'both' | 'first' | 'second' = 'both'): Promise<void> {
  if (which !== 'second') {
    await lunge(source, target, { ms: 340, trail: '#ff4a5e', onHit: () => slash(target, '#ff6274', 6) });
  }
  if (which === 'both') await wait(90);
  if (which !== 'first') {
    await lunge(source, target, { ms: 420, trail: '#ffc53d', onHit: () => { slash(target, '#ffd257', 13); void shake(target, 9); } });
  }
}

export async function firstStrike(source: HTMLElement, target: HTMLElement, answer = true): Promise<void> {
  await lunge(source, target, { ms: 230, trail: '#ffffff', onHit: () => { slash(target, '#ffffff', 5); void shake(target, 6, 200); } });
  // The other card only now begins to swing back.
  if (answer) await lunge(target, source, { ms: 520, share: 0.6 });
}

export async function flash(card: HTMLElement): Promise<void> {
  const c = centre(card);
  sound('zap');
  for (const dx of [-0.35, 0.1, 0.4]) {
    void fly(bit('bolt', { x: c.x + dx * c.w, y: c.y - c.h * 0.6 }, c.w * 0.3, c.h * 1.2), [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0.2, offset: 0.35 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], { duration: 380 });
  }
  void ring({ x: c.x, y: c.y + c.h * 0.4 }, '#8fd8ff', c.w * 1.8, 650);
  await run(card, [{ scale: '0.1 1.6', filter: 'brightness(4)', opacity: 0 }, { scale: '1.15 0.95', filter: 'brightness(2)', opacity: 1, offset: 0.55 }, { scale: 1, filter: 'none' }], { duration: 420, easing: 'ease-out' });
}

export async function flying(source: HTMLElement, target: Element, groundBlocker?: HTMLElement): Promise<void> {
  if (groundBlocker) {
    // The flyer passes overhead while the blocker leaps, meets the air and falls back.
    void wait(200).then(() => bounce(groundBlocker, source));
  }
  await lunge(source, target, { ms: 850, arc: 150, share: 0.85 });
}

export async function bounce(blocker: HTMLElement, flyer: Element): Promise<void> {
  const up = delta(blocker, flyer, 0.35);
  const c = centre(blocker);
  await run(blocker, [{ translate: '0 0' }, { translate: px(up) }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
  sound('clank');
  void ring({ x: c.x + up.x, y: c.y + up.y - c.h / 2 }, '#bfe6ff', c.w * 1.3, 400);
  await run(blocker, [{ translate: px(up) }, { translate: '0 0', offset: 0.6 }, { translate: '0 -10px', offset: 0.8 }, { translate: '0 0' }], { duration: 420, easing: 'ease-in' });
  for (const a of blocker.getAnimations()) if (a.effect?.getTiming().fill === 'forwards') a.cancel();
}

export async function hasteEnter(card: HTMLElement): Promise<void> {
  const c = centre(card);
  const sick = bit('sickness', c, c.w, c.h);
  for (let i = 0; i < 7; i++) {
    void fly(bit('speed', { x: c.x - c.w, y: c.y - c.h / 2 + (i * c.h) / 6 }, c.w * 0.9, 4, '#ff8a2a'), [{ translate: '0 0', opacity: 0 }, { opacity: 1, offset: 0.3 }, { translate: `${c.w * 1.2}px 0`, opacity: 0 }], { duration: 360, delay: i * 30 });
  }
  void run(card, [{ translate: `${-c.w * 0.8}px 0`, opacity: 0.2 }, { translate: '0 0', opacity: 1 }], { duration: 300, easing: 'ease-out' });
  await wait(280);
  burst(c, '#ff6a1f', 18, 75, 8);
  await fly(sick, [{ clipPath: 'inset(0 0 0 0)', filter: 'none' }, { clipPath: 'inset(0 0 100% 0)', filter: 'sepia(1) saturate(6) hue-rotate(-30deg)' }], { duration: 420 });
}

export function hasteAttack(card: HTMLElement, target: Element): Promise<void> {
  return lunge(card, target, { ms: 520, trail: '#ff7a1f' });
}

export async function hexproof(card: HTMLElement, from: Element): Promise<void> {
  const c = centre(card);
  await arrow(from, card);
  sound('ping');
  flashOn(card, '#3dffd8', 550);
  void ring(c, '#3dffd8', c.w * 1.6);
  // Deflected away at an angle.
  const a = centre(from);
  const off = bit('spark', c, 46, 6, '#aefff0');
  await fly(off, [{ translate: '0 0', opacity: 1, rotate: '-40deg' }, { translate: `${(c.x - a.x) * 0.2 + 160}px -130px`, opacity: 0, rotate: '-40deg' }], { duration: 420, easing: 'ease-out' });
}

/** A targeting line from one element to another, stopping at its edge. */
export async function arrow(from: Element, to: Element, color = '#ff5d5d'): Promise<void> {
  const a = centre(from);
  const b = centre(to);
  const length = Math.max(0, Math.hypot(b.x - a.x, b.y - a.y) - b.w * 0.45);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const line = bit('arrow', { x: a.x + length / 2, y: a.y }, length, 6, color);
  line.style.transformOrigin = '0 50%';
  line.style.transform = `rotate(${angle}rad)`;
  await run(line, [{ clipPath: 'inset(-12px 100% -12px 0)' }, { clipPath: 'inset(-12px 0 -12px 0)' }], { duration: 300, fill: 'forwards' });
  void fly(line, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 });
}

export async function indestructible(card: HTMLElement): Promise<void> {
  const c = centre(card);
  flashOn(card, '#ffb02e', 900);
  const cracks = bit('cracks', c, c.w, c.h);
  void shake(card, 5, 250);
  await run(cracks, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { duration: 220, fill: 'forwards' });
  await wait(280);
  sound('anvil');
  burst(c, '#ffd36b', 16, 70, 7);
  await fly(cracks, [{ opacity: 1, scale: 1, filter: 'brightness(1)' }, { opacity: 0, scale: 0.9, filter: 'brightness(4)' }], { duration: 300 });
}

export async function lifelink(damaged: Element, life: HTMLElement): Promise<void> {
  const from = centre(damaged);
  const to = centre(life);
  const flights: Promise<void>[] = [];
  for (let i = 0; i < 7; i++) {
    const side = (i % 2 ? 1 : -1) * (30 + i * 9);
    flights.push(fly(bit('orb', from, 16, 16, '#ffe9a0'), [
      { translate: '0 0', scale: 0.4, opacity: 0 },
      { translate: `${(to.x - from.x) / 2 + side}px ${(to.y - from.y) / 2 - 70}px`, scale: 1.2, opacity: 1, offset: 0.5 },
      { translate: `${to.x - from.x}px ${to.y - from.y}px`, scale: 0.6, opacity: 0.9 },
    ], { duration: 620, delay: i * 55, easing: 'ease-in-out' }));
  }
  await Promise.all(flights);
  void ring(to, '#8dff9a', to.h * 2);
  await run(life, [{ scale: 1, color: 'inherit' }, { scale: 1.6, color: '#8dff9a', textShadow: '0 0 14px #ffd86b', offset: 0.35 }, { scale: 1 }], { duration: 520 });
}

export async function menace(source: HTMLElement, blockers: HTMLElement[] = []): Promise<void> {
  const c = centre(source);
  // The slots sit toward the middle of the table, where the blockers come from.
  const dir = c.y > window.innerHeight / 2 ? -1 : 1;
  const slots = [-0.6, 0.6].map((dx) => bit('slot', { x: c.x + dx * c.w, y: c.y + dir * c.h * 1.05 }, c.w * 0.9, c.h * 0.9));
  for (const slot of slots) void run(slot, [{ opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1 }], { duration: 220, fill: 'forwards' });
  await wait(450);
  if (blockers.length === 1) {
    const one = blockers[0]!;
    const b = centre(one);
    void ring(b, '#ff2e4d', b.w * 1.5, 450);
    flashOn(one, '#ff2e4d', 450);
    await shake(one, 9, 500);
    await ring(b, '#ff2e4d', b.w * 1.5, 450);
  }
  await wait(250);
  await Promise.all(slots.map((s) => fly(s, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 })));
}

export async function reach(reacher: HTMLElement, flyer: HTMLElement): Promise<void> {
  const a = centre(reacher);
  const tethers = [-0.3, 0, 0.3].map((dx) => {
    const b = centre(flyer);
    const from = { x: a.x + dx * a.w, y: a.y - a.h / 2 };
    const length = Math.hypot(b.x - from.x, b.y - from.y);
    const line = bit('tether', { x: from.x + length / 2, y: from.y }, length, 4);
    line.style.transformOrigin = '0 50%';
    line.style.transform = `rotate(${Math.atan2(b.y - from.y, b.x - from.x)}rad)`;
    return line;
  });
  await Promise.all(tethers.map((t) => run(t, [{ clipPath: 'inset(-8px 100% -8px 0)' }, { clipPath: 'inset(-8px 0 -8px 0)' }], { duration: 220, fill: 'forwards' })));
  sound('snap');
  for (const t of tethers) void fly(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 150 });
  const down = delta(flyer, reacher, 0.55);
  await run(flyer, [{ translate: '0 0' }, { translate: px(down), offset: 0.45 }, { translate: px(down), offset: 0.7 }, { translate: '0 0' }], { duration: 800, easing: 'ease-in-out' });
}

export async function trample(source: HTMLElement, blocker: HTMLElement | null, player: HTMLElement): Promise<void> {
  if (blocker) {
    void wait(190).then(() => {
      burst(centre(blocker), '#c9a878', 14, 75, 10);
      void run(blocker, [{ translate: '0 0', rotate: '0deg' }, { translate: '46px 14px', rotate: '28deg', offset: 0.35 }, { translate: '0 0', rotate: '0deg' }], { duration: 750, easing: 'ease-out' });
    });
  }
  await lunge(source, player, {
    ms: 600,
    share: 0.92,
    trail: '#b98c5a',
    onHit: () => {
      screenShake();
      void ring(centre(player), '#ffb36b', 130);
      burst(centre(player), '#c9a878', 16, 90, 10);
    },
  });
}

export async function vigilance(source: HTMLElement, target: Element): Promise<void> {
  await lunge(source, target, { ms: 380, upright: true });
  const c = centre(source);
  await ring(c, '#ffe9a8', c.w * 1.6, 420);
}

export async function protection(card: HTMLElement, from: Element, color: string | undefined): Promise<void> {
  const tint = tintOf(color);
  const c = centre(card);
  await arrow(from, card, tint);
  const a = centre(from);
  const edge = { x: c.x + Math.sign(a.x - c.x) * c.w * 0.55, y: c.y };
  void ring(c, tint, c.w * 1.5);
  burst(edge, tint, 14, 55, 9);
  await run(card, [{ filter: `drop-shadow(0 0 16px ${tint})` }, { filter: 'none' }], { duration: 550 });
}

export async function banding(band: HTMLElement[], target: Element): Promise<void> {
  const links = band.slice(1).map((el, i) => {
    const a = centre(band[i]!);
    const b = centre(el);
    return bit('link', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, Math.abs(b.x - a.x), 12);
  });
  for (const link of links) void run(link, [{ scale: '0 1' }, { scale: '1 1' }], { duration: 220, fill: 'forwards' });
  await wait(320);
  // One formation: every member moves by the same amount.
  const lead = band[Math.floor(band.length / 2)]!;
  const step = delta(lead, target, 0.6);
  const frames = [{ translate: '0 0' }, { translate: px(step), offset: 0.5 }, { translate: '0 0' }];
  await Promise.all([...band, ...links].map((el) => run(el, frames, { duration: 620, easing: 'ease-in-out' })));
  for (const link of links) link.remove();
}

/** Blockers that may not block: they flinch and gray out for a moment. */
async function lockOut(blockers: HTMLElement[]): Promise<void> {
  await Promise.all(blockers.map((el) => run(el, [
    { translate: '0 0', filter: 'none' },
    { translate: '0 -9px', filter: 'grayscale(1) brightness(.5)', offset: 0.2 },
    { translate: '0 0', filter: 'grayscale(1) brightness(.5)', offset: 0.85 },
    { filter: 'none' },
  ], { duration: 1300 })));
}

export async function fear(source: HTMLElement, ineligible: HTMLElement[]): Promise<void> {
  const c = centre(source);
  for (let i = 0; i < 3; i++) void wait(i * 170).then(() => ring(c, '#05030a', c.w * 3, 700));
  await wait(250);
  await lockOut(ineligible);
}

export async function intimidate(source: HTMLElement, ineligible: HTMLElement[], color: string | undefined): Promise<void> {
  const c = centre(source);
  const tint = tintOf(color);
  void ring(c, tint, c.w * 3.4, 750);
  burst(c, tint, 14, 90, 9);
  await wait(250);
  await lockOut(ineligible);
}

export async function landwalk(source: HTMLElement, target: Element, land: string | null): Promise<void> {
  const tint = terrainOf(land);
  const a = centre(source);
  const b = centre(target);
  const portal = (at: Point): Promise<void> => fly(bit('portal', at, a.w * 1.3, a.w * 0.6, tint), [{ scale: 0, opacity: 0 }, { scale: 1, opacity: 1, offset: 0.25 }, { scale: 1, opacity: 1, offset: 0.75 }, { scale: 0, opacity: 0 }], { duration: 750 });
  void portal({ x: a.x, y: a.y + a.h * 0.4 });
  await run(source, [{ clipPath: 'inset(0 0 0 0)', translate: '0 0' }, { clipPath: 'inset(0 0 100% 0)', translate: `0 ${a.h}px` }], { duration: 380, fill: 'forwards' });
  const near = { x: a.x + (b.x - a.x) * 0.8, y: a.y + (b.y - a.y) * 0.8 };
  void portal({ x: near.x, y: near.y + a.h * 0.4 });
  const move = `${near.x - a.x}px ${near.y - a.y}px`;
  await run(source, [{ clipPath: 'inset(0 0 100% 0)', translate: `${near.x - a.x}px ${near.y - a.y + a.h}px` }, { clipPath: 'inset(0 0 0 0)', translate: move }], { duration: 380, fill: 'forwards' });
  burst(near, tint, 12, 60, 9);
  await wait(300);
  await run(source, [{ translate: move }, { translate: '0 0' }], { duration: 320, fill: 'forwards' });
  for (const animation of source.getAnimations()) if (animation.effect?.getTiming().fill === 'forwards') animation.cancel();
}

export async function shroud(card: HTMLElement, from: Element): Promise<void> {
  await arrow(from, card, '#d8cff0');
  const c = centre(card);
  const a = centre(from);
  const edge = { x: c.x + Math.sign(a.x - c.x) * c.w * 0.55, y: c.y };
  // No bounce: the arrow's tip simply turns to mist.
  for (let i = 0; i < 9; i++) {
    void fly(bit('mist', edge, 34, 34), [{ translate: '0 0', opacity: 0.9, scale: 0.4 }, { translate: `${((i % 3) - 1) * 40}px ${-20 - i * 6}px`, opacity: 0, scale: 1.8 }], { duration: 800, delay: i * 40, easing: 'ease-out' });
  }
  await wait(900);
}

/** An aura arrives: chains shoot out from it and wrap the card it enchants. */
export async function enchantAttach(aura: Element, host: HTMLElement): Promise<void> {
  const a = centre(aura);
  const b = centre(host);
  const chains = [-0.35, 0.35].map((dy) => {
    const to = { x: b.x, y: b.y + dy * b.h };
    const length = Math.hypot(to.x - a.x, to.y - a.y);
    const line = bit('chain', { x: a.x + length / 2, y: a.y }, length, 9);
    line.style.transformOrigin = '0 50%';
    line.style.transform = `rotate(${Math.atan2(to.y - a.y, to.x - a.x)}rad)`;
    return line;
  });
  await Promise.all(chains.map((t) => run(t, [{ clipPath: 'inset(-8px 100% -8px 0)' }, { clipPath: 'inset(-8px 0 -8px 0)' }], { duration: 320, fill: 'forwards' })));
  void ring(b, '#c79bff', b.w * 1.5);
  await Promise.all(chains.map((t) => fly(t, [{ opacity: 1 }, { opacity: 0 }], { duration: 450, delay: 200 })));
}

/** The enchanted card left: the tether snaps and the aura slides away. */
export async function enchantSnap(host: Element, aura?: HTMLElement, graveyard?: Element): Promise<void> {
  const c = centre(host);
  sound('snap');
  burst(c, '#e2c4ff', 18, 85, 7);
  if (aura && graveyard) {
    const d = delta(aura, graveyard, 1);
    await run(aura, [{ translate: '0 0', opacity: 1 }, { translate: px(d), opacity: 0.2, scale: 0.6 }], { duration: 650, easing: 'ease-in' });
  }
}
