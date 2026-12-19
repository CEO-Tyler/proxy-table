// Small pure helpers that shape a PlayerView for display.
import { PHASES, type Card, type CardRef, type CardView, type Phase, type PlayerSummary, type PlayerView, type Zone } from '@proxytable/shared';
import type { CardIndex, IndexCard } from '../data/cardIndex.js';
import { normalizeCollectorNumber } from '../data/collectorNumber.js';
import type { Slot } from './uiTypes.js';

export type CardLookup = Pick<CardIndex, 'findCard'>;

/** Cards whose main type is Land. Lands are played, never cast, and sit in their own battlefield row. */
export function isLandCard(card: Pick<Card, 'mainType' | 'typeLine'>): boolean {
  if (card.mainType.trim() !== '') return card.mainType.trim().toLowerCase() === 'land';
  return /\bland\b/i.test(card.typeLine) && !/\b(creature|artifact|enchantment|planeswalker)\b/i.test(card.typeLine);
}

/** A card's index entry, or undefined when hidden (face-down for the viewer) or missing from this index. */
export function lookup(index: CardLookup, card: CardView): IndexCard | undefined {
  return card.ref === null ? undefined : index.findCard(card.ref);
}

/** Splits a battlefield into the lands row and the row for everything else, keeping order. */
export function groupBattlefield(cards: readonly CardView[], index: CardLookup): { lands: CardView[]; others: CardView[] } {
  const lands: CardView[] = [];
  const others: CardView[] = [];
  for (const card of cards) {
    const data = card.faceDown ? undefined : lookup(index, card);
    (data !== undefined && isLandCard(data) ? lands : others).push(card);
  }
  return { lands, others };
}

/** The phase after this one in the same turn; null after End (pass the turn instead). */
export function nextPhase(phase: Phase): Phase | null {
  const i = PHASES.indexOf(phase);
  return i >= 0 && i < PHASES.length - 1 ? (PHASES[i + 1] ?? null) : null;
}

/** Phase names as shown on the turn bar. */
export const PHASE_LABEL: Readonly<Record<Phase, string>> = {
  Untap: 'Untap',
  Upkeep: 'Upkeep',
  Draw: 'Draw',
  Main1: 'Main 1',
  Combat: 'Combat',
  Main2: 'Main 2',
  End: 'End',
};

export function viewerOf(view: PlayerView): PlayerSummary | undefined {
  return view.players.find((p) => p.seat === view.seat);
}

/** Every other player, in seat order starting after the viewer (turn order around the table). */
export function opponentsOf(view: PlayerView): PlayerSummary[] {
  const others = view.players.filter((p) => p.seat !== view.seat).sort((a, b) => a.seat - b.seat);
  const after = others.filter((p) => p.seat > view.seat);
  const before = others.filter((p) => p.seat < view.seat);
  return [...after, ...before];
}

export function playerName(view: PlayerView, seat: number): string {
  return view.players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`;
}

/** For each card name, the one card whose transform link points to it; null when several do. */
const pointersByIndex = new WeakMap<ReadonlyMap<string, Card>, Map<string, string | null>>();

function pointedFrom(name: string, byName: ReadonlyMap<string, Card>): string | null {
  let pointers = pointersByIndex.get(byName);
  if (!pointers) {
    pointers = new Map();
    for (const card of byName.values()) {
      for (const link of card.related) {
        if (link.attach === 'transform') pointers.set(link.name, pointers.has(link.name) && pointers.get(link.name) !== card.name ? null : card.name);
      }
    }
    pointersByIndex.set(byName, pointers);
  }
  return pointers.get(name) ?? null;
}

/**
 * The name of the other face of a transform or meld card: from its own `related` transform link,
 * or, where the data only links one way, from the card that points to it.
 */
export function flipTarget(card: Card, byName?: ReadonlyMap<string, Card>): string | null {
  const link = card.related.find((r) => r.attach === 'transform');
  if (link) return link.name;
  return byName ? pointedFrom(card.name, byName) : null;
}

/**
 * The ref used to show a card's other face. It keeps the front's printing when the other face has
 * it, so real transform cards get the back of the same printing; otherwise the name alone.
 */
export function flipRef(front: CardRef, other: Card | undefined, name: string): CardRef {
  const wanted = `${front.set.toLowerCase()}|${normalizeCollectorNumber(front.num)}`;
  const same = other?.printings.some((p) => `${p.set.toLowerCase()}|${normalizeCollectorNumber(p.num)}` === wanted);
  return same ? { name, set: front.set, num: front.num } : { name, set: '', num: '' };
}

/**
 * What `transform` should carry for one of the viewer's battlefield cards: the other face, or
 * null to go back. Undefined when the card has no other face.
 */
export function transformChoice(card: CardView, index: Pick<CardIndex, 'findCard' | 'byName'>): { ref: CardRef | null } | undefined {
  if (card.ref === null) return undefined;
  if (card.transformed) return { ref: null };
  const data = lookup(index, card);
  const other = data ? flipTarget(data, index.byName) : null;
  if (other === null) return undefined;
  const face = index.findCard({ name: other, set: card.ref.set, num: card.ref.num });
  return { ref: flipRef(card.ref, face, face?.name ?? other) };
}

/** Where double-clicking a card sends it, or null. A pile's top card only opens the pile. */
export function doubleClickTarget(slot: Slot, zone: Zone, mine: boolean): Zone | null {
  if (!mine || slot === 'pile' || zone === 'battlefield') return null;
  return zone === 'library' ? 'hand' : 'battlefield';
}

/** Whether the cards looked at are a new look (one was not there before), not the last one shrinking. */
export function isNewLook(before: readonly string[], now: readonly string[]): boolean {
  const seen = new Set(before);
  return now.some((iid) => !seen.has(iid));
}

/** The filter text to apply to the look panel. Only a search shows the box, so only a search filters. */
export function lookQuery(searching: boolean, typed: string): string {
  return searching ? typed.trim().toLowerCase() : '';
}

/**
 * Whether a log line is something a player typed. The server writes chat as "Name: text" and uses
 * the same shape for life ("Name: life 40 -> 39") and counter ("Name: poison +1") notes.
 */
export function isChatLine(line: string, names: readonly string[]): boolean {
  const name = names.find((n) => line.startsWith(`${n}: `));
  if (name === undefined) return false;
  const rest = line.slice(name.length + 2);
  return !/^life -?\d+ -> -?\d+$/.test(rest) && !/^[A-Za-z0-9+-][A-Za-z0-9:+/_ .-]{0,31} [+-]\d+( on .+)?$/.test(rest);
}

/** Related cards worth offering as tokens: every `related` link that is not a transform face. */
export function relatedTokenNames(card: Card): string[] {
  return card.related.filter((r) => r.attach !== 'transform').map((r) => r.name);
}

/** The CardRef sent to create a token: its first printing, or the bare name. */
export function tokenRefFor(card: Card): CardRef {
  const printing = card.printings[0];
  return { name: card.name, set: printing?.set ?? '', num: printing?.num ?? '' };
}

/** Player counters other than commander damage, as [kind, value] with nonzero values. */
export function playerCounters(p: PlayerSummary): [string, number][] {
  return Object.entries(p.counters).filter(([k, n]) => !k.startsWith('cmdr:') && n !== 0);
}

/** Commander damage this player took, as [fromSeat, amount]. */
export function commanderDamage(p: PlayerSummary): [number, number][] {
  const out: [number, number][] = [];
  for (const [k, n] of Object.entries(p.counters)) {
    const m = /^cmdr:(\d+)$/.exec(k);
    if (m && n !== 0) out.push([Number(m[1]), n]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** A stable cache key for a CardRef. */
export function refKey(ref: CardRef): string {
  return `${ref.name}\u0001${ref.set}\u0001${ref.num}`;
}
