// The full-screen loot moment: the chest flies in, charges, bursts, and the pull rises out of it.
// All timing runs off the dt given to frame(), so closing or skipping leaves nothing behind.
import { TIERS, tierOf } from '../../cosmetics/rarity.js';
import { playSound, take } from '../audio.js';
import { EMOTES } from '../content/emotes.js';
import { preview, type Preview } from '../preview.js';
import type { Category, StoreItem } from '../types.js';
import { isEquipped, onWallet, toggle } from '../wallet.js';
import { drawChest } from './art.js';
import { act } from '../../progress/profile.js';
import { itemById } from '../catalog.js';
import { CHEST_TIERS, type Box, type Chest, type Pull } from './types.js';

export interface Opening {
  frame(now: number, dt: number): void;
  close(): void;
}

const CATEGORY: Record<Category, string> = { border: 'Border', aura: 'Aura', play: 'Entrance', attack: 'Attack', emote: 'Emoji', theme: 'UI theme', back: 'Card back', sound: 'Sound' };
const PRISM = ['#4dfff0', '#6fa8ff', '#c07bff', '#ff4fc3', '#ffd23f', '#7dff8a'];

const FLY = 620;
/** By chest tier: how long it charges, and how hard. */
const CHARGE = [1400, 1750, 2150, 2600, 3100, 3700];
/** The held breath just before the lid goes. */
const INHALE = 220;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const outCubic = (t: number): number => 1 - (1 - t) ** 3;
const inOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const outBack = (t: number, s = 1.7): number => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
const rand = (a: number, b: number): number => a + Math.random() * (b - a);

const sprites = new Map<string, HTMLCanvasElement>();
/** A soft dot of one colour with a white heart, drawn once and stamped many times. */
function glow(color: string): HTMLCanvasElement {
  let c = sprites.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, '#ffffffff');
  fill.addColorStop(0.18, color);
  fill.addColorStop(0.45, `${color}55`);
  fill.addColorStop(1, `${color}00`);
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, c);
  return c;
}

interface Particle {
  kind: 'in' | 'spark' | 'mote' | 'confetti';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  spin: number;
}
interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  color: string;
  width: number;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.className = className;
  if (text) el.textContent = text;
  return el;
};

const soundOf = (item: StoreItem): string | null => (item.category === 'sound' ? item.id : item.category === 'emote' ? (EMOTES.find((e) => e.id === item.id)?.sound ?? null) : null);

/** Opens a chest the player holds: it is taken from their profile, which says what was in it. */
async function held(chest: Chest): Promise<Pull | null> {
  const { pull } = await act({ k: 'openChest', chest: chest.id });
  return pull ? { item: itemById(pull.item)!, duplicate: pull.duplicate } : null;
}

/** Opens `chest` over the whole window. `from` is where it sat on the table. */
export function openOverlay(chest: Chest, from: Box, onClosed: () => void, { once = false, draw = held }: { once?: boolean; draw?: (chest: Chest) => Promise<Pull | null> } = {}): Opening {
  const rank = Math.max(0, CHEST_TIERS.findIndex((t) => t.id === chest.tier));
  const chestColor = TIERS[tierOf(chest.tier)]!.color;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const before = document.activeElement as HTMLElement | null;

  const root = make('div', 'chv-ov');
  root.tabIndex = -1;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', chest.name);
  const dim = make('div', 'chv-dim');
  const backCanvas = make('canvas', 'chv-fx');
  const panel = make('div', 'chv-reveal');
  const frontCanvas = make('canvas', 'chv-fx chv-front');
  const title = make('div', 'chv-title', chest.name);
  title.style.setProperty('--tier', chestColor);
  const hint = make('div', 'chv-hint', 'Click or press Space to skip');
  root.append(dim, backCanvas, panel, frontCanvas, title, hint);
  document.body.append(root);
  root.focus();

  const back = backCanvas.getContext('2d')!;
  const front = frontCanvas.getContext('2d')!;
  let width = 0;
  let height = 0;
  let ratio = 1;
  function resize(): void {
    const w = root.clientWidth;
    const h = root.clientHeight;
    const r = Math.min(2, window.devicePixelRatio || 1);
    if (w === width && h === height && r === ratio) return;
    width = w;
    height = h;
    ratio = r;
    for (const c of [backCanvas, frontCanvas]) {
      c.width = Math.round(w * r);
      c.height = Math.round(h * r);
    }
    fit();
  }

  // One opening. Everything here is reset by begin().
  let pull: Pull;
  /** False until the pull is known; nothing moves before. */
  let ready = false;
  let color = chestColor;
  let pulled = 0;
  /** Milliseconds into this opening. */
  let t = 0;
  let clock = 0;
  let burstAt = 0;
  let revealAt = 0;
  let burst = false;
  let shown = false;
  let skipped = false;
  let view: Preview | null = null;
  let equip: HTMLButtonElement | null = null;
  let particles: Particle[] = [];
  let rings: Ring[] = [];
  let shake = 0;
  let spawn = 0;
  let beat = 0;
  let thump = 0;
  let nextVolley = 0;
  let fit: () => void = () => {};
  /** Sounds still to play, at times on the t line. */
  let cues: { at: number; id: string }[] = [];
  let closed = false;

  function begin(start: number): void {
    ready = false;
    void draw(chest).then((next) => {
      if (closed) return;
      if (!next) return close();
      pull = next;
      reset(start);
      ready = true;
    });
  }

  function reset(start: number): void {
    pulled = tierOf(pull.item.rarity);
    color = TIERS[pulled]!.color;
    t = start;
    burstAt = FLY + CHARGE[rank]!;
    revealAt = burstAt + (pulled >= 7 ? 1150 : 800);
    burst = shown = skipped = false;
    view = null;
    equip = null;
    particles = [];
    rings = [];
    shake = beat = thump = spawn = 0;
    panel.replaceChildren();
    panel.classList.remove('on', 'ready');
    panel.style.opacity = '0';
    root.classList.remove('revealed');
    hint.hidden = false;
    fit = () => {};

    const hit = pulled >= 6 ? 'sound-explosion' : 'sound-land-drop';
    const sting = pulled >= 6 ? 'sound-victory' : pulled >= 4 ? 'sound-level-up' : 'sound-coin';
    cues = [{ at: burstAt - 1340, id: 'sound-drumroll' }, { at: burstAt, id: hit }, { at: burstAt + 420, id: sting }];
    if (rank >= 3) cues.push({ at: FLY, id: 'sound-heartbeat' });
    if (pulled >= 7) cues.push({ at: revealAt + 500, id: 'sound-cheer' });
    cues.sort((a, b) => a.at - b.at);
    // Computed now so that nothing stalls mid-animation.
    for (const c of cues) take(c.id);
  }

  function skip(): void {
    if (shown || !ready) return;
    skipped = true;
    // What has not sounded yet is dropped; the sting plays at once.
    cues = [];
    playSound(pulled >= 6 ? 'sound-victory' : pulled >= 4 ? 'sound-level-up' : 'sound-coin');
    t = revealAt;
    if (!burst) doBurst(true);
    shake = 0;
  }

  // ---- the geometry ------------------------------------------------------------------------
  const chestSize = (): number => Math.min(460, width * 0.8, height * 0.62);
  const home = (): Box => {
    const s = chestSize();
    return { x: (width - s) / 2, y: height * 0.54 - s / 2, width: s, height: s };
  };
  /** Where the light comes from: the chest's mouth. */
  const mouth = (): { x: number; y: number } => ({ x: width / 2, y: height * 0.54 - chestSize() * 0.02 });

  // ---- spawning ----------------------------------------------------------------------------
  const pick = (): string => (pulled === 8 ? PRISM[Math.floor(Math.random() * PRISM.length)]! : color);

  function explode(x: number, y: number, count: number, speed: number, one?: string): void {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(0.15, 1) * speed;
      particles.push({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.22, age: 0, life: rand(500, 1500), size: rand(2, 6), color: one ?? (Math.random() < 0.2 ? '#ffffff' : pick()), spin: 0 });
    }
  }
  function confetti(count: number): void {
    for (let i = 0; i < count; i++) {
      const tint = pulled === 8 ? PRISM[i % PRISM.length]! : ['#ffd76a', '#fff2c4', color][i % 3]!;
      particles.push({ kind: 'confetti', x: rand(0, width), y: rand(-height * 0.9, -10), vx: rand(-0.04, 0.04), vy: rand(0.09, 0.22), age: 0, life: 9000, size: rand(6, 12), color: tint, spin: rand(0, 7) });
    }
  }
  function ring(x: number, y: number, radius: number, life: number, tint: string, thick: number): void {
    rings.push({ x, y, age: 0, life, radius, color: tint, width: thick });
  }

  function doBurst(quiet = false): void {
    burst = true;
    const m = mouth();
    const s = chestSize();
    particles = particles.filter((p) => p.kind !== 'in');
    const amount = 70 + pulled * 28;
    explode(m.x, m.y, quiet ? amount / 2 : amount, 0.55 + pulled * 0.06);
    ring(m.x, m.y, Math.max(width, height) * 0.7, 750, color, 26);
    ring(m.x, m.y, s * 1.1, 520, '#ffffff', 10);
    if (pulled >= 6) ring(m.x, m.y, Math.max(width, height) * 0.55, 1150, pick(), 12);
    if (pulled >= 7) confetti(pulled === 8 ? 220 : 130);
    nextVolley = burstAt + 450;
    if (!calm && !quiet) shake = 12 + pulled * 3.5;
  }

  // ---- the reveal --------------------------------------------------------------------------
  function showReveal(): void {
    shown = true;
    const item = pull.item;
    const tier = TIERS[pulled]!;
    root.classList.add('revealed');
    hint.hidden = true;
    panel.className = `chv-reveal on ${item.rarity}`;
    panel.style.setProperty('--tier', tier.color);

    view = preview(item, 300, 340);
    const frame = make('div', 'chv-item');
    frame.append(view.element);
    const meta = make('div', 'chv-meta');
    meta.append(make('b', 'chv-rarity', tier.label), make('span', '', CATEGORY[item.category]), make('em', pull.duplicate ? 'chv-badge dup' : 'chv-badge new', pull.duplicate ? 'Already owned' : 'New'));
    const name = make('h2', '', item.name);
    name.setAttribute('aria-live', 'polite');

    const actions = make('div', 'chv-actions');
    const button = (className: string, text: string, onClick: () => void): HTMLButtonElement => {
      const b = make('button', className, text);
      b.type = 'button';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        onClick();
      });
      actions.append(b);
      return b;
    };
    // An earned chest opens once; the sandbox ones go on for ever.
    if (!once)
      button('st-btn primary', 'Open another', () => {
        begin(FLY);
        root.focus();
      });
    equip = button('st-btn', isEquipped(item.id) ? 'Take off' : 'Equip', () => toggle(item.id));
    const sound = soundOf(item);
    if (sound) {
      button('st-btn', '▶ Hear it', () => playSound(sound));
      cues.push({ at: revealAt + (pulled >= 6 ? 2600 : 900), id: sound });
    }
    if (view.replay) button('st-btn', '▶ Replay', view.replay);
    button('st-btn', 'Close', close);

    panel.replaceChildren();
    if (pulled >= 7) panel.append(make('div', 'chv-banner', `${tier.label}!`));
    panel.append(frame, name, meta, actions);
    fit = () => {
      const s = Math.min(1, (height - 24) / panel.offsetHeight, (width - 24) / panel.offsetWidth);
      panel.style.setProperty('--fit', String(Math.max(0.3, s)));
    };
    fit();
  }

  // ---- drawing -----------------------------------------------------------------------------
  function light(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, tint: string, alpha: number): void {
    if (alpha <= 0 || radius <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(glow(tint), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = 1;
  }

  function rays(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, length: number, spread: number, turn: number, alpha: number, offset: number): void {
    // The first frame of the burst can ask for a hair under nothing.
    if (alpha <= 0.01 || length < 1) return;
    const paints = new Map<string, CanvasGradient>();
    for (let i = 0; i < count; i++) {
      const tint = pulled === 8 ? PRISM[(i + offset) % PRISM.length]! : color;
      let paint = paints.get(tint);
      if (!paint) {
        paint = ctx.createRadialGradient(x, y, 0, x, y, length);
        paint.addColorStop(0, '#ffffffcc');
        paint.addColorStop(0.12, `${tint}bb`);
        paint.addColorStop(1, `${tint}00`);
        paints.set(tint, paint);
      }
      const a = turn + (i / count) * Math.PI * 2;
      const half = spread * (0.55 + 0.45 * Math.sin(i * 7.3 + offset));
      ctx.globalAlpha = alpha * (0.65 + 0.35 * Math.sin(clock / 260 + i * 2.1));
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, length * (0.75 + 0.25 * Math.sin(i * 3.7 + offset)), a - half, a + half);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function bolt(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, tint: string): void {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let i = 1; i < 9; i++) {
      const k = i / 9;
      ctx.lineTo(lerp(x0, x1, k) + rand(-26, 26), lerp(y0, y1, k) + rand(-26, 26));
    }
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = `${tint}66`;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  function moveParticles(dt: number): void {
    const m = mouth();
    for (const p of particles) {
      p.age += dt;
      if (p.kind === 'in') {
        // Spiralling in, faster the closer it gets.
        const dx = m.x - p.x;
        const dy = m.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        const pull = (0.0016 + 0.0000025 * p.age) * dt;
        p.vx = p.vx * 0.985 + (dx / d) * pull - (dy / d) * pull * 0.35;
        p.vy = p.vy * 0.985 + (dy / d) * pull + (dx / d) * pull * 0.35;
        if (d < 40) p.age = p.life;
      } else if (p.kind === 'spark') {
        const drag = Math.pow(0.996, dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 0.00062 * dt;
      } else if (p.kind === 'confetti') {
        p.spin += dt * 0.006;
        p.vx = Math.sin(p.spin) * 0.06;
        if (p.y > height + 20) p.age = p.life;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particles = particles.filter((p) => p.age < p.life);
    for (const r of rings) r.age += dt;
    rings = rings.filter((r) => r.age < r.life);
  }

  function drawParticles(ctx: CanvasRenderingContext2D, kinds: readonly Particle['kind'][]): void {
    for (const p of particles) {
      if (!kinds.includes(p.kind)) continue;
      const fade = Math.min(1, p.age / 90, (p.life - p.age) / (p.life * 0.4));
      if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin * 0.7);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, (-p.size / 4) * Math.cos(p.spin * 2), p.size, (p.size / 2) * Math.cos(p.spin * 2));
        ctx.restore();
        continue;
      }
      if (p.kind !== 'mote') {
        // A streak along the way it is going.
        ctx.globalAlpha = Math.max(0, fade) * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.55;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 55, p.y - p.vy * 55);
        ctx.stroke();
      }
      light(ctx, p.x, p.y, p.size * 3, p.color, fade);
    }
    ctx.globalAlpha = 1;
  }

  function drawRings(ctx: CanvasRenderingContext2D): void {
    for (const r of rings) {
      const k = r.age / r.life;
      ctx.globalAlpha = (1 - k) ** 1.5;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius * outCubic(k), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now: number, dt: number): void {
    if (closed || !ready) return;
    resize();
    if (!width) return;
    t += dt;
    clock += dt;
    while (cues.length && t >= cues[0]!.at) playSound(cues.shift()!.id);
    if (!burst && t >= burstAt) doBurst();
    if (!shown && t >= revealAt) showReveal();

    const fly = clamp(t / FLY);
    const charge = clamp((t - FLY) / (burstAt - FLY - INHALE));
    const inhale = burst ? 0 : clamp((t - (burstAt - INHALE)) / INHALE);
    const since = burst ? t - burstAt : 0;
    const reveal = shown ? t - revealAt : 0;
    const m = mouth();
    const s = chestSize();

    dim.style.opacity = String(outCubic(fly));

    // Heartbeats that come quicker and hit harder; each throws a ring on the higher chests.
    if (!burst && charge > 0 && !inhale) {
      beat += (dt / 1000) * lerp(1.6, 6 + rank, charge * charge);
      if (beat >= 1) {
        beat %= 1;
        thump = 1;
        if (rank >= 2) ring(m.x, m.y + s * 0.3, s * (0.45 + charge * 0.4), 480, chestColor, 3 + rank);
      }
      spawn += (dt / 1000) * (12 + charge * charge * (50 + rank * 40));
      for (; spawn >= 1; spawn--) {
        const a = rand(0, Math.PI * 2);
        const d = rand(s * 0.6, s * 1.05);
        particles.push({ kind: 'in', x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d * 0.85, vx: 0, vy: 0, age: 0, life: 1400, size: rand(1.5, 3.5 + rank * 0.4), color: Math.random() < 0.25 ? '#ffffff' : chestColor, spin: 0 });
      }
    }
    if (burst && t - burstAt < 14000 && Math.random() < dt * (0.012 + pulled * 0.004)) {
      particles.push({ kind: 'mote', x: m.x + rand(-s * 0.6, s * 0.6), y: m.y + rand(-s * 0.1, s * 0.5), vx: rand(-0.02, 0.02), vy: rand(-0.14, -0.04), age: 0, life: rand(1400, 3000), size: rand(1.5, 4), color: pick(), spin: 0 });
    }
    // Fireworks for the two top tiers.
    if (burst && pulled >= 7 && t >= nextVolley && t - burstAt < (pulled === 8 ? 6000 : 3500)) {
      nextVolley = t + rand(280, 520);
      const x = rand(width * 0.08, width * 0.92);
      const y = rand(height * 0.08, height * 0.5);
      const tint = pick();
      explode(x, y, 46, 0.34, tint);
      ring(x, y, 90, 420, tint, 6);
    }

    thump *= Math.pow(0.99, dt);
    shake *= Math.pow(0.994, dt);
    moveParticles(dt);

    const jx = shake > 0.3 ? rand(-shake, shake) : 0;
    const jy = shake > 0.3 ? rand(-shake, shake) : 0;
    for (const ctx of [back, front]) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, backCanvas.width, backCanvas.height);
      ctx.setTransform(ratio, 0, 0, ratio, jx * ratio, jy * ratio);
    }

    // ---- behind the item -------------------------------------------------------------------
    back.globalCompositeOperation = 'lighter';
    const rise = outCubic(clamp(reveal / 700));
    const centre = { x: m.x, y: lerp(m.y, height * 0.43, rise) };
    if (!burst) {
      light(back, m.x, m.y, s * (0.5 + charge * 0.55 + thump * 0.08), chestColor, outCubic(fly) * (0.2 + charge * 0.55) * (1 - inhale * 0.85));
      if (charge > 0.35) rays(back, m.x, m.y, 6 + rank * 2, s * (0.45 + charge * 0.5), 0.05, clock / (calm ? 6000 : 900), (charge - 0.35) * 0.55 * (1 - inhale), 0);
    } else {
      const grow = outBack(clamp(since / 450), 1.2);
      const settle = shown ? lerp(1, 0.6, clamp(reveal / 1500)) : 1;
      const length = Math.hypot(width, height) * 0.62 * grow;
      const turn = clock / (calm ? 12000 : 3200);
      rays(back, centre.x, centre.y, 12 + pulled, length, 0.09, turn, 0.6 * settle, 0);
      rays(back, centre.x, centre.y, 9 + pulled, length * 0.72, 0.05, -turn * 1.6, 0.55 * settle, 3);
      if (pulled >= 6) rays(back, centre.x, centre.y, 28, length, 0.012, turn * 2.4, 0.7 * settle, 1);
      light(back, centre.x, centre.y, s * (0.9 + 0.05 * Math.sin(clock / 300)) * grow, pick(), 0.55 * settle);
      // The pillar out of the open lid.
      const pillar = clamp(since / 160) * (1 - clamp(reveal / 900));
      if (pillar > 0) {
        const w = s * (0.3 + 0.05 * Math.sin(clock / 70));
        const paint = back.createLinearGradient(m.x - w, 0, m.x + w, 0);
        paint.addColorStop(0, `${color}00`);
        paint.addColorStop(0.5, '#ffffff');
        paint.addColorStop(1, `${color}00`);
        back.globalAlpha = pillar * 0.75;
        back.fillStyle = paint;
        back.fillRect(m.x - w, -20, w * 2, m.y + 20);
        back.globalAlpha = 1;
      }
    }
    drawRings(back);
    drawParticles(back, ['in', 'mote']);

    // ---- the chest -------------------------------------------------------------------------
    back.globalCompositeOperation = 'source-over';
    const gone = shown ? inOut(clamp(reveal / 650)) : 0;
    if (gone < 1) {
      const to = home();
      const k = inOut(fly);
      const box: Box = {
        x: lerp(from.x, to.x, k),
        y: lerp(from.y, to.y, k) - Math.sin(k * Math.PI) * 90,
        width: lerp(from.width, to.width, k),
        height: lerp(from.height, to.height, k),
      };
      const cx = box.x + box.width / 2;
      const base = box.y + box.height * 0.84;
      back.save();
      back.globalAlpha = 1 - gone;
      back.translate(cx, base + gone * s * 0.6);
      const landing = burst ? 0 : Math.sin(clamp((t - FLY) / 260) * Math.PI) * 0.09;
      let sx = 1 + landing;
      let sy = 1 - landing;
      if (!burst && charge > 0) {
        if (!calm) {
          const force = charge ** 2 * (1 - inhale);
          back.translate(Math.sin(clock * 0.085) * force * (5 + rank * 2.4), -thump * charge * (8 + rank * 4) * (1 - inhale));
          back.rotate(Math.sin(clock * 0.047) * force * (0.035 + rank * 0.012));
          sx += thump * 0.05 * charge + inhale * 0.14;
          sy += -thump * 0.04 * charge - inhale * 0.16;
        }
        sx += charge * 0.06;
        sy += charge * 0.06;
      }
      if (burst) {
        const kick = calm ? 0 : Math.sin(clamp(since / 420) * Math.PI) * 0.14;
        sx += 0.06 - kick * 0.4;
        sy += 0.06 + kick;
      }
      back.scale(sx, sy);
      back.translate(-cx, -base);
      drawChest(back, chest, box, { t: clock, charge: burst ? 1 : charge, open: burst ? (skipped ? 1 : outCubic(clamp(since / 300))) : 0 });
      back.restore();
    }

    // ---- in front --------------------------------------------------------------------------
    front.globalCompositeOperation = 'lighter';
    if (!burst && rank >= 4 && charge > 0.45 && !inhale && Math.random() < charge * (rank === 5 ? 0.3 : 0.18)) {
      const a = rand(0, Math.PI * 2);
      bolt(front, m.x + Math.cos(a) * s * 0.85, m.y + Math.sin(a) * s * 0.7, m.x + Math.cos(a) * s * 0.22, m.y + Math.sin(a) * s * 0.16, chestColor);
    }
    if (burst && !shown) light(front, m.x, m.y, s * 0.55 * (1 - clamp(since / 900) * 0.6), color, 0.85);
    drawParticles(front, ['spark']);
    front.globalCompositeOperation = 'source-over';
    drawParticles(front, ['confetti']);
    // One flash, fading: never a strobe.
    if (burst && !skipped && since < 600) {
      front.setTransform(ratio, 0, 0, ratio, 0, 0);
      const k = 1 - since / 600;
      front.globalAlpha = k ** 2.4 * (calm ? 0.35 : 0.95);
      front.fillStyle = since < 90 ? '#ffffff' : color;
      front.fillRect(0, 0, width, height);
      front.globalAlpha = 1;
    }

    // ---- the item coming up out of the chest ----------------------------------------------
    if (shown) {
      const up = clamp(reveal / 750);
      panel.style.opacity = String(clamp(reveal / 220));
      panel.style.setProperty('--dy', `${calm ? 0 : (1 - outBack(up, 1.3)) * height * 0.16}px`);
      panel.style.setProperty('--grow', String(calm ? 1 : lerp(0.25, 1, outBack(up, 1.5))));
      // Buttons wait a moment so a skipping click cannot land on one.
      if (reveal > 380) panel.classList.add('ready');
      view?.frame?.(now, dt);
    }
  }

  const born = performance.now();
  root.addEventListener('click', () => {
    // The second half of a double click on the tile is not a skip.
    if (performance.now() - born > 250) skip();
  });
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === ' ' && (!shown || !(e.target instanceof HTMLButtonElement))) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) skip();
    }
  }
  window.addEventListener('keydown', onKey, true);
  const unwatch = onWallet(() => {
    if (equip) equip.textContent = isEquipped(pull.item.id) ? 'Take off' : 'Equip';
  });

  function close(): void {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey, true);
    unwatch();
    root.remove();
    onClosed();
    before?.focus({ preventScroll: true });
  }

  begin(0);
  return { frame, close };
}
