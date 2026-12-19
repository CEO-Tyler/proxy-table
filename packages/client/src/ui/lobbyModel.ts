// The lobby's logic, without any DOM: what a deck file turns into, who can be its commander, room
// codes, and the lines the waiting room and the connection banner show.
import { LIMITS, type CardRef, type DeckList, type PlayerView } from '@proxytable/shared';
import { cardRefForEntry, DeckLoadError, type CardIndex } from '../data/cardIndex.js';
import type { ConnectionStatus } from '../net/connection.js';
import type { DeckChoice } from '../net/roomClient.js';
import { refKey } from './viewModel.js';

export interface DeckSummary {
  file: string;
  name: string;
  /** Every card of the main and commander zones, one entry per copy. */
  cards: CardRef[];
  /** What the deck's Commander zone holds: the commanders to start with. */
  commanderZone: CardRef[];
  /** One entry per card name; `likely` marks the banner card and cards that can lead a deck. */
  distinct: { ref: CardRef; likely: boolean; banner: boolean }[];
  /** Names this player's card database does not have; they are still sent. */
  missing: string[];
}

/** Reads a parsed deck into what the lobby needs. Throws `DeckLoadError` when it cannot be played. */
export function summarizeDeck(file: string, deck: DeckList, index: Pick<CardIndex, 'findCard'>): DeckSummary {
  const playing = deck.entries.filter((e) => e.zone === 'main' || e.zone === 'commander');
  const total = playing.reduce((sum, e) => sum + e.count, 0);
  const name = deck.name || file.replace(/\.cod$/i, '');
  if (total === 0) throw new DeckLoadError(`The deck "${name}" has no cards to play (side and token lists do not count).`);
  if (total > LIMITS.maxDeckSize) {
    throw new DeckLoadError(`The deck "${name}" has ${total.toLocaleString('en-US')} cards; a deck holds at most ${LIMITS.maxDeckSize}.`);
  }

  const cards: CardRef[] = [];
  const commanderZone: CardRef[] = [];
  const distinct = new Map<string, DeckSummary['distinct'][number]>();
  const missing = new Set<string>();
  for (const entry of playing) {
    const ref = cardRefForEntry(entry);
    for (let copy = 0; copy < entry.count; copy++) cards.push(ref);
    if (entry.zone === 'commander' && commanderZone.length < LIMITS.maxCommanders) commanderZone.push(ref);
    const data = index.findCard(ref);
    if (!data) missing.add(ref.name);
    if (distinct.has(ref.name)) continue;
    const banner = ref.name === deck.bannerCard;
    const legend = data !== undefined && /\blegendary\b.*\b(creature|planeswalker)\b/i.test(data.typeLine);
    const says = data !== undefined && /can be your commander/i.test(data.text ?? '');
    distinct.set(ref.name, { ref, banner, likely: banner || legend || says });
  }
  return { file, name, cards, commanderZone, distinct: [...distinct.values()], missing: [...missing] };
}

/** The cards still on offer as a commander: likely ones (banner first) and everything else, A to Z. */
export function commanderChoices(summary: DeckSummary, chosen: readonly CardRef[]): { likely: CardRef[]; rest: CardRef[] } {
  const taken = new Set(chosen.map((c) => c.name));
  const open = summary.distinct
    .filter((c) => !taken.has(c.ref.name))
    .sort((a, b) => Number(b.banner) - Number(a.banner) || a.ref.name.localeCompare(b.ref.name, 'en'));
  return { likely: open.filter((c) => c.likely).map((c) => c.ref), rest: open.filter((c) => !c.likely).map((c) => c.ref) };
}

/** What to send: the whole deck, and the chosen commanders (the server takes them out of the library). */
export function deckChoice(summary: DeckSummary, commanders: readonly CardRef[]): DeckChoice {
  const byKey = new Map(summary.cards.map((c) => [refKey(c), c]));
  const byName = new Map(summary.distinct.map((c) => [c.ref.name, c.ref]));
  const chosen = commanders.map((c) => byKey.get(refKey(c)) ?? byName.get(c.name)).filter((c): c is CardRef => c !== undefined);
  return { cards: summary.cards, commanders: chosen.slice(0, LIMITS.maxCommanders) };
}

/** A deck file picked in the lobby, with the commanders chosen for it. */
export interface DeckSelection {
  file: string;
  summary: DeckSummary;
  commanders: CardRef[];
}

/**
 * Reads a deck file into a selection. Without `commanders` it starts with the deck's Commander zone;
 * a given list (even an empty one) is kept, less anything the deck no longer has. Rejects with
 * `DeckLoadError` for a deck that cannot be played.
 */
export async function selectDeck(
  index: Pick<CardIndex, 'findCard' | 'loadDeck'>,
  file: string,
  commanders?: readonly CardRef[],
): Promise<DeckSelection> {
  const summary = summarizeDeck(file, await index.loadDeck(file), index);
  return { file, summary, commanders: deckChoice(summary, commanders ?? summary.commanderZone).commanders };
}

// ---- room codes ------------------------------------------------------------------------------

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** What the room code box keeps of what was typed or pasted. */
export function roomCodeInput(raw: string): string {
  return raw
    .replace(/[^a-z]/gi, '')
    .toUpperCase()
    .slice(0, 4);
}

export function isRoomCode(code: string): boolean {
  return /^[A-Za-z]{4}$/.test(code);
}

/** A whole number below `max`. `getRandomValues` works over plain http (unlike `randomUUID`). */
function randomBelow(max: number): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! % max;
  }
  return Math.floor(Math.random() * max);
}

export function randomRoomCode(pick: (max: number) => number = randomBelow): string {
  return Array.from({ length: 4 }, () => LETTERS[pick(LETTERS.length)]).join('');
}

// ---- the waiting room --------------------------------------------------------------------------

export interface SeatRow {
  seat: number;
  name: string;
  you: boolean;
  note: string;
  ready: boolean;
  offline: boolean;
}

export function seatRows(view: PlayerView): SeatRow[] {
  return view.players.map((p) => ({
    seat: p.seat,
    name: p.name,
    you: p.seat === view.seat,
    note: `${p.hasDeck ? 'Deck ready' : 'Choosing a deck'}${p.connected ? '' : ' · disconnected'}`,
    ready: p.hasDeck,
    offline: !p.connected,
  }));
}

export function startState(view: PlayerView): { canStart: boolean; text: string } {
  const waiting = view.players.filter((p) => !p.hasDeck).map((p) => p.name);
  if (waiting.length > 0) return { canStart: false, text: `Waiting for a deck from ${waiting.join(', ')}.` };
  if (view.players.length === 1) return { canStart: true, text: 'You are the only one here. Nobody can join once the game starts.' };
  return { canStart: true, text: 'Everyone is ready.' };
}

export function shareHint(page: { origin: string; hostname: string }, room: string): string {
  if (/^(.*\.)?localhost$|^127\.|^\[::1\]$/.test(page.hostname)) {
    return `You opened the game as localhost, which only works on this computer. Friends need the "On your network" address from the server window, then join room ${room}.`;
  }
  return `Friends open ${page.origin} and join room ${room}.`;
}

/** The banner line for a connection that is not simply working; null when there is nothing to say. */
export function statusMessage(status: ConnectionStatus): string | null {
  switch (status.state) {
    case 'joined':
    case 'closed':
      return null;
    case 'connecting':
      return 'Connecting to the server…';
    case 'waiting': {
      const why =
        status.code === 1008
          ? 'The server closed the connection (too much traffic).'
          : status.code === 1001
            ? 'The server is shutting down.'
            : 'No connection to the server.';
      return `${why} Trying again in ${Math.max(1, Math.round(status.delayMs / 1000))} s.`;
    }
    case 'taken-over':
      return 'This seat was opened in another tab or window, so this one has stopped. Nothing is lost.';
    case 'refused':
      return status.text;
  }
}
