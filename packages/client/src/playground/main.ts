// The demo playground (playground.html): any card can wear any keywords, border, table effect and
// attack line, and fight another. Combat goes through the same planner as a rules game.
import '../ui/fx/fx.css';
import '../ui/fx/looks/all.css';
import './playground.css';
import { AIM } from '../cosmetics/aim/index.js';
import { AURAS } from '../cosmetics/auras/index.js';
import { FRAMES } from '../cosmetics/frames/index.js';
import { GROUND } from '../cosmetics/ground/index.js';
import { FRAME_BLEED, type AimEffect, type FrameEffect, type GroundEffect, type Point } from '../cosmetics/types.js';
import * as act from '../ui/fx/actions.js';
import { newMemory, perform, plan, type Board, type Known } from '../ui/fx/director.js';
import { decorate, limits } from '../ui/fx/idle.js';
import { FX, FX_IDS, type FxCard, type FxId } from '../ui/fx/spec.js';
import { setMotionLevel } from '../ui/motion.js';

// A demo must move, whatever the computer's motion setting says.
setMotionLevel('full');
document.body.classList.remove('pt-motion-off', 'pt-motion-minimal');

interface Card {
  id: string;
  name: string;
  seat: 0 | 1;
  hue: number;
  keywords: Set<FxId>;
  frame: string;
  aura: string;
  ground: string;
  aim: string;
  art: string | null;
  /** The picture is the whole printed card, so nothing is drawn over it. */
  full: boolean;
  /** Power and toughness; null for a card that cannot fight. */
  pt: [number, number] | null;
  noBlock: boolean;
}

// Pictures from playground-art/ (not committed). Without them the cards are drawn with plain faces.
const ART = import.meta.glob('../../playground-art/*', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>;
const artOf = (slug: string): string | null => Object.entries(ART).find(([file]) => file.includes(`/${slug}.`))?.[1] ?? null;

function make(slug: string, name: string, seat: 0 | 1, hue: number, pt: [number, number] | null, keywords: FxId[], frame: number, ground: number, aim: number): Card {
  const art = artOf(slug);
  return { id: slug, name, seat, hue, pt, keywords: new Set(keywords), frame: FRAMES[frame]?.id ?? '', aura: '', ground: GROUND[ground]?.id ?? '', aim: AIM[aim]?.id ?? '', art, full: !!art, noBlock: slug === 'troll' };
}

// Keywords and power/toughness as printed. -1 means no cosmetic of that sort.
const START = (): Card[] => [
  make('andrew-glass', 'Andrew Glass, All for Show', 0, 8, [3, 2], ['haste'], 3, 2, 2),
  make('chet-holmgren', 'Chet Holmgren', 0, 205, [3, 1], ['reach'], 1, 1, 1),
  make('joe-biden', 'Joe Biden, Scranton Fast-Break', 0, 25, [2, 4], ['haste', 'vigilance'], 0, 3, 0),
  make('alex-jones', 'Alex Jones, InfoWars Paint Enforcer', 0, 110, [4, 4], ['trample', 'haste'], 4, 4, 4),
  make('chicago', 'Chicago', 0, 30, null, [], 2, 0, -1),
  make('clutch-performance', 'Clutch Performance', 0, 215, null, [], 0, 3, 3),
  make('isaiah-hartenstein', 'Isaiah Hartenstein', 1, 140, [3, 5], [], 2, 0, 1),
  make('alfonzo-mckinnie', 'Alfonzo McKinnie', 1, 45, [2, 1], [], 1, 2, 0),
  make('troll', 'Troll', 1, 210, [1, 1], [], -1, 4, -1),
  make('emphatic-rejection', 'Emphatic Rejection', 1, 100, null, [], 3, 1, 4),
];

let cards = START();
let selected = 'andrew-glass';
/** What the next click on the table picks a target for. */
let aiming: 'attack' | 'spell' | null = null;
let busy = false;
const life: [number, number] = [40, 40];
const pointer: Point = { x: 0, y: 0 };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
};

// ---- the page ---------------------------------------------------------------------------------

const app = document.getElementById('app')!;
const table = el('main', 'board');
const panel = el('aside', 'loadout');
const under = el('canvas', 'stagecanvas under');
const over = el('canvas', 'stagecanvas over');
const hint = el('div', 'hint');
const lifeEls: HTMLElement[] = [0, 1].map((seat) => {
  const node = el('button', 'life', '40');
  node.dataset.lifeSeat = String(seat);
  return node;
});
const rows: HTMLElement[] = [el('div', 'row mine'), el('div', 'row theirs')];
const side = (label: string, seat: 0 | 1): HTMLElement => {
  const box = el('section', 'side');
  const head = el('div', 'head');
  head.append(el('b', '', label), lifeEls[seat]!);
  box.append(...(seat === 1 ? [head, rows[1]!] : [rows[0]!, head]));
  return box;
};
table.append(side('Opponent', 1), hint, side('You', 0));
const peek = el('img', 'peek');
peek.alt = '';
app.append(under, table, over, panel, peek);
let peeking = 0;
function hidePeek(): void {
  clearTimeout(peeking);
  peek.classList.remove('on');
}

// ---- the cards --------------------------------------------------------------------------------

interface Shown {
  el: HTMLElement;
  face: HTMLElement;
  /** The aura and border being worn, in the order they are drawn. */
  worn: { effect: FrameEffect; under: CanvasRenderingContext2D; over: CanvasRenderingContext2D; t: number }[];
  /** Which aura and border `worn` was built from. */
  wearing: string;
}

const shown = new Map<string, Shown>();
const card = (id: string): Card => cards.find((c) => c.id === id)!;
const cardEl = (id: string): HTMLElement => shown.get(id)!.el;
const fxOf = (c: Card): FxCard => ({ ids: FX_IDS.filter((id) => c.keywords.has(id)), protection: c.keywords.has('protection') ? ['red'] : [], land: c.keywords.has('landwalk') ? 'island' : null });

function frameCanvas(host: HTMLElement, className: string): CanvasRenderingContext2D {
  const canvas = el('canvas', 'framecanvas ' + className);
  const w = host.clientWidth;
  const bleed = w * FRAME_BLEED;
  const scale = Math.min(2, devicePixelRatio || 1);
  canvas.width = (w + bleed * 2) * scale;
  canvas.height = (host.clientHeight + bleed * 2) * scale;
  Object.assign(canvas.style, { left: `${-bleed}px`, top: `${-bleed}px`, width: `${w + bleed * 2}px`, height: `${host.clientHeight + bleed * 2}px` });
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

function draw(c: Card): void {
  let s = shown.get(c.id);
  if (!s) {
    const node = el('div', 'card');
    node.dataset.iid = c.id;
    const face = el('div', 'face');
    node.append(face);
    node.addEventListener('click', () => {
      hidePeek();
      void clicked(c.id);
    });
    node.addEventListener('mouseenter', () => {
      peeking = window.setTimeout(() => {
        const art = card(c.id).art;
        if (!art || busy || aiming) return;
        peek.src = art;
        const r = node.getBoundingClientRect();
        peek.classList.toggle('right', r.x < table.clientWidth / 2);
        peek.classList.add('on');
      }, 450);
    });
    node.addEventListener('mouseleave', hidePeek);
    rows[c.seat]!.append(node);
    s = { el: node, face, worn: [], wearing: '|' };
    shown.set(c.id, s);
  }
  s.face.style.setProperty('--hue', String(c.hue));
  if (c.full && c.art) {
    const whole = el('div', 'whole');
    whole.style.backgroundImage = `url("${c.art}")`;
    s.face.replaceChildren(whole);
  } else {
    const art = el('div', 'art');
    if (c.art) art.style.backgroundImage = `url("${c.art}")`;
    s.face.replaceChildren(el('b', 'title', c.name), art, el('div', 'line', fxOf(c).ids.map((id) => FX[id].name).join(', ')), el('b', 'pt', c.pt?.join('/') ?? ''));
  }
  s.el.classList.toggle('selected', c.id === selected);
  decorate(s.el, fxOf(c), ['R']);
  const wearing = c.aura + '|' + c.frame;
  if (s.wearing !== wearing) {
    s.el.querySelectorAll(':scope > .framecanvas').forEach((n) => n.remove());
    s.worn = [];
    s.wearing = wearing;
    for (const item of [AURAS.find((a) => a.id === c.aura), FRAMES.find((f) => f.id === c.frame)]) {
      if (!item) continue;
      const w = s.el.clientWidth;
      const effect = item.create({ x: w * FRAME_BLEED, y: w * FRAME_BLEED, width: w, height: s.el.clientHeight });
      s.worn.push({ effect, under: frameCanvas(s.el, 'below'), over: frameCanvas(s.el, 'above'), t: 0 });
    }
  }
}

// ---- the table effects ------------------------------------------------------------------------

const grounds: { effect: GroundEffect; start: number }[] = [];
let aim: { effect: AimEffect; start: number } | null = null;

function play(id: string): void {
  const c = card(id);
  const node = cardEl(id);
  node.animate([{ translate: '0 -60px', scale: 1.35, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1 }], { duration: 260, easing: 'ease-in' });
  setTimeout(() => {
    const item = GROUND.find((g) => g.id === c.ground);
    const r = node.getBoundingClientRect();
    if (item) grounds.push({ effect: item.create({ x: r.x, y: r.y, width: r.width, height: r.height }), start: performance.now() });
    if (c.keywords.has('flash')) void act.flash(node);
    else if (c.keywords.has('haste')) void act.hasteEnter(node);
  }, 240);
}

const centre = (node: Element): Point => {
  const r = node.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};

/** The equipped attack line, aimed for a moment and then loosed. */
async function loose(attacker: Card, target: Element): Promise<void> {
  const item = AIM.find((a) => a.id === attacker.aim);
  if (!item) return;
  const from = cardEl(attacker.id);
  aim = { effect: item.create(() => centre(from), () => centre(target)), start: performance.now() };
  await act.wait(650);
  aim.effect.release();
  await act.wait(750);
}

// ---- combat -----------------------------------------------------------------------------------

const board: Board = {
  get(id): Known | undefined {
    const c = cards.find((x) => x.id === id);
    return c && { fx: fxOf(c), colors: ['R'], controller: c.seat, toughness: c.pt?.[1] ?? 0, damage: 0 };
  },
  creatures: (seat) => cards.filter((c) => c.seat === seat && c.pt).map((c) => c.id),
  attackers: () => cards.filter((c) => c.seat === 0 && c.keywords.has('banding')).map((c) => c.id),
};

async function fight(attacker: Card, blocker: Card | null): Promise<void> {
  if (!attacker.pt) return;
  const a = cardEl(attacker.id);
  const power = attacker.pt[0];
  const defender = (1 - attacker.seat) as 0 | 1;
  const face = lifeEls[defender]!;
  if (attacker.keywords.has('defender')) return act.defenderClank(a);
  await loose(attacker, blocker ? cardEl(blocker.id) : face);
  const memory = newMemory();
  const run = (events: { k: string; [key: string]: unknown }[]) => perform(plan(events, board, memory), board);
  await run([{ k: 'attack', obj: attacker.id, target: { player: defender } }]);
  const moves = (['flying', 'vigilance', 'haste', 'landwalk', 'banding'] as const).some((k) => attacker.keywords.has(k));
  if (moves) await act.wait(900);
  let block = blocker;
  if (block && attacker.keywords.has('flying') && !block.keywords.has('flying') && !block.keywords.has('reach')) {
    await act.bounce(cardEl(block.id), a);
    block = null;
  }
  if (block && attacker.keywords.has('menace')) await act.menace(a, [cardEl(block.id)]);
  const hit = (src: string, to: object, n = power) => ({ k: 'damage', src, to, n, combat: true, commander: null });
  const excess = Math.max(0, power - (block?.pt?.[1] ?? 0));
  const events: { k: string; [key: string]: unknown }[] = [];
  if (block) {
    events.push({ k: 'block', obj: block.id, attacker: attacker.id }, hit(attacker.id, { obj: block.id }));
    if (attacker.keywords.has('doubleStrike')) events.push(hit(attacker.id, { obj: block.id }));
    if (attacker.keywords.has('trample') && excess) events.push(hit(attacker.id, { player: defender }, excess));
    events.push(hit(block.id, { obj: attacker.id }, block.pt![0]));
  } else {
    events.push(hit(attacker.id, { player: defender }));
    if (attacker.keywords.has('doubleStrike')) events.push(hit(attacker.id, { player: defender }));
  }
  // A plain creature has no effect of its own to move it: give it an ordinary lunge.
  const struck = plan(events, board, newMemory()).some((s) => (s.fx === 'strike' && s.src === attacker.id) || s.fx === 'trample');
  if (!struck && !moves) await act.lunge(a, block ? cardEl(block.id) : face);
  await run(events);
  const through = !block ? power * (attacker.keywords.has('doubleStrike') ? 2 : 1) : attacker.keywords.has('trample') ? excess : 0;
  if (through) setLife(defender, life[defender] - through);
  if (attacker.keywords.has('lifelink')) setLife(attacker.seat, life[attacker.seat] + power);
}

async function spell(caster: Card, target: Card): Promise<void> {
  const from = cardEl(caster.id);
  const to = cardEl(target.id);
  await loose(caster, to);
  if (target.keywords.has('shroud')) return act.shroud(to, from);
  if (target.keywords.has('hexproof') && caster.seat !== target.seat) return act.hexproof(to, from);
  if (target.keywords.has('protection')) return act.protection(to, from, 'red');
  await act.shake(to, 10);
}

function setLife(seat: 0 | 1, to: number): void {
  life[seat] = to;
  lifeEls[seat]!.textContent = String(to);
}

async function during(work: () => Promise<void>): Promise<void> {
  if (busy) return;
  busy = true;
  panel.classList.add('busy');
  try {
    await work();
  } finally {
    busy = false;
    panel.classList.remove('busy');
  }
}

async function clicked(id: string): Promise<void> {
  if (busy) return;
  const me = card(selected);
  const target = card(id);
  if (aiming && id !== selected) {
    const kind = aiming;
    stopAiming();
    if (kind === 'spell') return during(() => spell(me, target));
    if (target.seat !== me.seat) {
      if (target.pt && !target.noBlock) return during(() => fight(me, target));
      stopAiming();
      hint.textContent = `${target.name} can't block. Press Attack again and pick another.`;
      return;
    }
  }
  stopAiming();
  selected = id;
  render();
}

function startAiming(kind: 'attack' | 'spell'): void {
  aiming = kind;
  document.body.classList.add('aiming');
  hint.textContent = kind === 'attack' ? 'Click an enemy card to be blocked by it, or the enemy life total to hit them. Esc cancels.' : 'Click any other card to target it. Esc cancels.';
}

function stopAiming(): void {
  aiming = null;
  document.body.classList.remove('aiming');
  hint.textContent = 'Click a card to equip it.';
}

lifeEls.forEach((node, seat) => node.addEventListener('click', () => {
  const me = card(selected);
  if (aiming !== 'attack' || seat === me.seat) return;
  stopAiming();
  void during(() => fight(me, null));
}));
addEventListener('resize', () => {
  for (const s of shown.values()) {
    s.wearing = '';
  }
  for (const c of cards) draw(c);
});
addEventListener('keydown', (e) => e.key === 'Escape' && stopAiming());
addEventListener('pointermove', (e) => Object.assign(pointer, { x: e.clientX, y: e.clientY }));

// ---- the loadout panel ------------------------------------------------------------------------

function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const node = el('button', className, label);
  node.addEventListener('click', onClick);
  return node;
}

function picker(label: string, value: string, items: readonly { id: string; name: string; rarity: string }[], set: (id: string) => void): HTMLElement {
  const box = el('label', 'pick');
  const select = el('select');
  select.append(new Option('None', ''), ...items.map((i) => new Option(`${i.name} · ${i.rarity}`, i.id)));
  select.value = value;
  select.className = items.find((i) => i.id === value)?.rarity ?? '';
  select.addEventListener('change', () => {
    set(select.value);
    render();
  });
  box.append(el('span', '', label), select);
  return box;
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

function surprise(c: Card): void {
  const first = pick(FX_IDS);
  c.keywords = new Set([first, pick(FX_IDS)]);
  c.frame = pick(FRAMES).id;
  c.aura = pick(AURAS).id;
  c.ground = pick(GROUND).id;
  c.aim = pick(AIM).id;
}

function renderPanel(): void {
  const c = card(selected);
  const name = el('input', 'name');
  name.value = c.name;
  name.addEventListener('change', () => {
    c.name = name.value;
    draw(c);
  });
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    const url = URL.createObjectURL(chosen);
    const probe = new Image();
    probe.onload = () => {
      // A picture shaped like a card is taken to be the whole card.
      const shape = probe.height / probe.width;
      c.art = url;
      c.full = shape > 1.3 && shape < 1.45;
      draw(c);
    };
    probe.src = url;
  });
  const art = el('label', 'pick');
  art.append(el('span', '', 'Card art (stays on this computer)'), file);

  const attack = button('⚔ Attack', () => startAiming('attack'), 'go');
  attack.disabled = !c.pt;
  const actions = el('div', 'actions');
  actions.append(
    button('▶ Play card', () => play(c.id), 'go'),
    attack,
    button('✦ Cast at', () => startAiming('spell')),
    button('🎲 Surprise me', () => {
      surprise(c);
      render();
      play(c.id);
    }),
  );

  const words = el('div', 'keywords');
  for (const id of FX_IDS) {
    const chip = button(`${FX[id].icon} ${FX[id].name}`, () => {
      if (!c.keywords.delete(id)) c.keywords.add(id);
      render();
    }, c.keywords.has(id) ? 'chip on' : 'chip');
    chip.title = `${FX[id].idle}\n${FX[id].action}`;
    words.append(chip);
  }

  const all = el('label', 'toggle');
  const box = el('input');
  box.type = 'checkbox';
  box.checked = limits.looks > 2;
  box.addEventListener('change', () => {
    limits.looks = box.checked ? 99 : 2;
    for (const s of shown.values()) delete s.el.dataset.fx, s.el.querySelectorAll(':scope > .kwfx, :scope > .kwicons').forEach((n) => n.remove());
    render();
  });
  all.append(box, ' Stack every keyword look (the game shows two)');

  panel.replaceChildren(
    el('h1', '', 'Card playground'),
    name,
    actions,
    el('h2', '', 'Cosmetics'),
    picker('Border', c.frame, FRAMES, (id) => (c.frame = id)),
    picker('Aura', c.aura, AURAS, (id) => (c.aura = id)),
    picker('When played', c.ground, GROUND, (id) => (c.ground = id)),
    picker('Attack line', c.aim, AIM, (id) => (c.aim = id)),
    art,
    el('h2', '', 'Keywords'),
    words,
    all,
    button('Reset the table', reset, 'reset'),
  );
}

function render(): void {
  for (const c of cards) draw(c);
  renderPanel();
}

function reset(): void {
  cards = START();
  selected = 'andrew-glass';
  for (const s of shown.values()) s.el.remove();
  shown.clear();
  setLife(0, 40);
  setLife(1, 40);
  stopAiming();
  render();
}

// ---- the frame loop ---------------------------------------------------------------------------

function screen(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const scale = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(innerWidth * scale);
  const h = Math.round(innerHeight * scale);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

let last = performance.now();
function tick(now: number): void {
  const dt = Math.min(50, now - last);
  last = now;
  const below = screen(under);
  const above = screen(over);
  for (let i = grounds.length - 1; i >= 0; i--) {
    if (!grounds[i]!.effect.draw(below, above, now - grounds[i]!.start, dt)) grounds.splice(i, 1);
  }
  if (aim && !aim.effect.draw(above, now - aim.start, dt)) aim = null;
  for (const s of shown.values()) {
    for (const f of s.worn) {
      f.t += dt;
      for (const ctx of [f.under, f.over]) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      f.effect.draw(f.under, f.over, f.t, dt);
    }
  }
  requestAnimationFrame(tick);
}

render();
stopAiming();
requestAnimationFrame(tick);
