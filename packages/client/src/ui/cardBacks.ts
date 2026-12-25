// Each player's card back on their side of the table (library, hand, face-down cards), and the
// shuffle animation that shows it off. The server only passes the item's id on; the picture is drawn here.
import { LIMITS, type ClientMsg, type ServerMsg } from '@proxytable/shared';
import { effectsOn } from '../cosmetics/worn.js';
import { onServerMessage } from '../net/serverBus.js';
import type { RulesIn } from '../net/rulesTypes.js';
import { onProfile, profile } from '../progress/profile.js';
import { backUrl } from '../store/apply.js';
import { BACKS } from '../store/content/backs.js';
import { h } from './dom.js';
import './cardBacks.css';

const art = new Map(BACKS.map((b) => [b.id, b]));
const seats = new Map<number, string>();
let send: ((m: ClientMsg) => boolean) | null = null;
/** What the server was last told on this connection: undefined, nothing yet. */
let sent: string | null | undefined;
let style: HTMLStyleElement | undefined;

const mine = (): string | null => profile().equipped.back?.[0] ?? null;

/** The back the player in this seat has on, if any. */
export const backOf = (seat: number): (typeof BACKS)[number] | undefined => art.get(seats.get(seat) ?? '');

/** One rule per seat that has a back; the others keep the stock one. */
export function backCss(bySeat: ReadonlyMap<number, string>): string {
  return [...bySeat]
    .flatMap(([seat, id]) => {
      const back = art.get(id);
      if (!back) return [];
      const at = `.seat-area[data-seat="${seat}"] .card-back`;
      return [`${at}{background:${backUrl(back.svg)} center/100% 100%;border-color:${back.edge};}${at}>span{display:none;}`];
    })
    .join('');
}

function paint(): void {
  if (!style) {
    style = document.createElement('style');
    style.id = 'pt-backs';
    document.body.append(style);
  }
  style.textContent = backCss(seats);
}

function tell(): void {
  const id = mine();
  if (send && id !== sent && send({ t: 'back', id })) sent = id;
}

/** Seats after a freed one move down, as they do on the server. */
function removeSeat(seat: number): void {
  for (let s = seat; s < LIMITS.maxPlayers; s += 1) {
    const next = seats.get(s + 1);
    if (next) seats.set(s, next);
    else seats.delete(s);
  }
}

// --- the shuffle ------------------------------------------------------------------------------

const CARDS = 16;
const DURATION = 1900;
const running = new Map<number, HTMLElement>();

/** The deck lifts off the pile, splits, riffles together, squares up and drops back. */
export function playShuffle(seat: number): void {
  const area = document.querySelector<HTMLElement>(`.seat-area[data-seat="${seat}"]`);
  if (!area || !effectsOn() || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const own = area.classList.contains('me');
  const from = (area.querySelector<HTMLElement>('.pile.library .card-back') ?? area).getBoundingClientRect();
  const home = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
  // Your own takes the middle of the screen; an opponent's stays over their side.
  const stage = own ? { x: window.innerWidth / 2, y: window.innerHeight / 2 } : home;
  const width = own ? Math.min(150, window.innerWidth / 6) : 66;

  running.get(seat)?.remove();
  const fx = h('div.shuffle-fx', { ariaHidden: 'true' });
  fx.style.left = `${stage.x}px`;
  fx.style.top = `${stage.y}px`;
  fx.style.setProperty('--w', `${width}px`);
  const back = art.get(seats.get(seat) ?? '');
  const glow = h('div.shuffle-glow');
  glow.style.setProperty('--edge', back?.edge ?? '#a493ff');
  fx.append(glow);
  const start = `translate(${home.x - stage.x}px, ${home.y - stage.y}px) scale(${Math.max(0.3, (own ? from.width : width * 0.6) / width)})`;

  for (let i = 0; i < CARDS; i++) {
    const card = h('div.shuffle-card', null, h('div.card-back', null, h('span', null, 'PT')));
    if (back) {
      const face = card.firstElementChild as HTMLElement;
      face.style.background = `${backUrl(back.svg)} center/100% 100%`;
      face.style.borderColor = back.edge;
      face.firstElementChild?.remove();
    }
    fx.append(card);
    const side = i % 2 ? 1 : -1;
    const half = Math.floor(i / 2);
    const lift = (i - CARDS / 2) * -1.4;
    const at = (x: number, y: number, turn: number, scale = 1): string => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`;
    const split = at(side * width * 0.85, lift * 2 + half * 1.5, side * (9 + half * 0.8));
    // Each card leaves its half in turn, bottom first, so the two halves interleave.
    const goes = 0.36 + (i / CARDS) * 0.26;
    card.animate?.(
      [
        { transform: start, offset: 0 },
        { transform: at(0, lift, 0), offset: 0.16, easing: 'ease-in-out' },
        { transform: split, offset: 0.3 },
        { transform: split, offset: goes },
        { transform: at(side * width * 0.3, lift - width * 0.22, side * 16), offset: goes + 0.05 },
        { transform: at(0, lift, 0), offset: goes + 0.11 },
        { transform: at(0, lift, 0), offset: 0.76 },
        { transform: at(0, lift, 0, 1.18), offset: 0.83, easing: 'ease-in' },
        { transform: start, offset: 1 },
      ],
      { duration: DURATION, fill: 'both', easing: 'ease-out' },
    );
  }

  document.body.append(fx);
  running.set(seat, fx);
  setTimeout(() => {
    fx.remove();
    if (running.get(seat) === fx) running.delete(seat);
  }, DURATION + 60);
}

onServerMessage((message: ServerMsg, sender) => {
  if (message.t === 'seat' || (message as { t: string }).t === 'spectator') {
    // A new connection (perhaps to a restarted server): start over.
    send = sender;
    sent = undefined;
    seats.clear();
    paint();
    tell();
    return;
  }
  if (message.t === 'seatBack') {
    if (message.removed) removeSeat(message.seat);
    else if (message.id) seats.set(message.seat, message.id);
    else seats.delete(message.seat);
    paint();
    return;
  }
  // A moment later, so the table the shuffle belongs to is on screen.
  const later = (seat: number): void => void setTimeout(() => playShuffle(seat), 90);
  if (message.t === 'cue' && message.cue === 'shuffle') later(message.seat);
  const rules = message as unknown as RulesIn;
  if (rules.t === 'rulesEvents') {
    const shuffled = new Set(rules.events.flatMap((x) => {
      const e = ((x as { e?: unknown }).e ?? x) as { k?: string; seat?: number };
      return e.k === 'shuffle' && typeof e.seat === 'number' ? [e.seat] : [];
    }));
    shuffled.forEach(later);
  }
});

onProfile(tell);
