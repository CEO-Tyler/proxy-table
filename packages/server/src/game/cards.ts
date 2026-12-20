// Cards: fresh ids, what hiding a card wipes, face-down, how the log may name a card, and finding a
// seat's own card by id.
import type { CardRef, PublicZone, Zone } from '@proxytable/shared';
import { PUBLIC_ZONES, ZONES } from '@proxytable/shared';
import * as v from '../validate.js';
import { player, randomInt, Refused, type CardState, type GameState, type PlayerState } from './state.js';

/** Each half of a card id is one draw from this many values (5 base-36 digits). */
const IID_PART = 36 ** 5;

export function isPublic(zone: Zone): zone is PublicZone {
  return (PUBLIC_ZONES as readonly Zone[]).includes(zone);
}

export function newCard(g: GameState, ref: CardRef, owner: number, flags: { token?: boolean; commander?: boolean } = {}): CardState {
  return {
    iid: nextIid(g),
    ref,
    owner,
    tapped: false,
    faceDown: false,
    counters: {},
    token: flags.token ?? false,
    commander: flags.commander ?? false,
  };
}

/**
 * A random id from the game's RNG: one that counted up would tell opponents how long ago a card
 * was drawn. iids are never reused (the record is outside undo snapshots).
 */
function nextIid(g: GameState): string {
  const part = (): string => randomInt(g, IID_PART).toString(36).padStart(5, '0');
  let id = `c${part()}${part()}`;
  // Only a random source that repeats itself gets here.
  if (g.issued.has(id)) id = `${id}-${g.issued.size}`;
  g.issued.add(id);
  return id;
}

/**
 * A card entering a hidden zone gets a fresh iid and loses its table state, so nobody can link
 * it to what it was before (e.g. a bounced card later played face-down).
 */
export function enterHidden(g: GameState, card: CardState): void {
  card.iid = nextIid(g);
  card.tapped = false;
  card.faceDown = false;
  clearCounters(card);
  delete card.pos;
}

/**
 * A card moving between hand and library. One that is revealed stays revealed under the same
 * iid, so the revealed list does not show that it moved (which would give away a draw).
 */
export function hide(g: GameState, p: PlayerState, card: CardState): void {
  const iid = card.iid;
  p.looking = p.looking.filter((x) => x !== iid);
  enterHidden(g, card);
  if (p.revealed.includes(iid)) card.iid = iid;
}

/** A card leaving its place stops being looked at or revealed. */
export function forget(p: PlayerState, id: string): void {
  p.looking = p.looking.filter((x) => x !== id);
  p.revealed = p.revealed.filter((x) => x !== id);
}

/** Turning a card face-down gives it a fresh iid, so opponents cannot link it to its face. */
export function setFaceDown(g: GameState, card: CardState, down: boolean): void {
  if (down && !card.faceDown) card.iid = nextIid(g);
  card.faceDown = down;
}

/** Counters go away when a card changes zones; a commander keeps its tax. */
export function clearCounters(card: CardState): void {
  const tax = Object.hasOwn(card.counters, 'tax') ? card.counters.tax : undefined;
  card.counters = card.commander && tax !== undefined ? { tax } : {};
}

/**
 * The seat's own card by iid, outside the library. The same refusal covers unknown ids and other
 * players' cards, so probing ids learns nothing. Library cards are hidden from their owner too,
 * so they are reached through draw / mulligan / shuffle, never by id.
 */
export function ownCard(g: GameState, seat: number, rawIid: unknown): { card: CardState; zone: Zone } {
  const id = v.iid(rawIid);
  const p = player(g, seat);
  if (id !== null) {
    for (const zone of ZONES) {
      const card = p.zones[zone].find((c) => c.iid === id);
      if (!card) continue;
      if (zone === 'library' && !p.looking.includes(id)) {
        throw new Refused('Cards in a library cannot be picked by id; look at or draw them.');
      }
      return { card, zone };
    }
  }
  throw new Refused('You can only act on your own cards.');
}

/** How a card may be named in the public log. */
export function label(g: GameState, card: CardState, zone?: Zone): string {
  const where = zone ?? zoneOf(g, card);
  return where !== undefined && isPublic(where) && !card.faceDown ? card.ref.name : card.faceDown ? 'a face-down card' : 'a card';
}

function zoneOf(g: GameState, card: CardState): Zone | undefined {
  const p = g.table.players[card.owner];
  return p ? ZONES.find((z) => p.zones[z].includes(card)) : undefined;
}
