// Shared setup for the game tests: a seeded RNG, decks, and short ways to seat, start and read a game.
import { expect } from 'vitest';
import type { CardRef, CardView, ClientMsg, GameSettings, PlayerView, ServerMsg } from '@proxytable/shared';
import { Game } from '../game.js';

/** Small deterministic PRNG (mulberry32) so every test is reproducible. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function keys(): () => string {
  let n = 0;
  return () => `key-${++n}`;
}

export const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });

/** 60 uniquely named cards; seat 0's deck also lists its commander among the cards. */
export function deckFor(seat: number): Extract<ClientMsg, { t: 'deck' }> {
  const cards = Array.from({ length: 60 }, (_, i) => ref(`P${seat}-Card-${i}`));
  const commander = ref(`P${seat}-Commander`);
  if (seat === 0) cards[59] = commander;
  return { t: 'deck', cards, commanders: [commander] };
}

export function newGame(seed = 1, settings: Partial<GameSettings> = {}): Game {
  return new Game({ rng: seeded(seed), settings, newSeatKey: keys() });
}

export function joined(game: Game, name: string): { seat: number; seatKey: string } {
  const r = game.join(name);
  if ('error' in r) throw new Error(r.error);
  return r;
}

/** Two seated players with decks, game started. */
export function started(seed = 1, settings: Partial<GameSettings> = {}) {
  const game = newGame(seed, settings);
  const a = joined(game, 'Ann');
  const b = joined(game, 'Bob');
  game.applyMessage(0, deckFor(0));
  game.applyMessage(1, deckFor(1));
  game.applyMessage(0, { t: 'start' });
  drain(game, 0);
  drain(game, 1);
  return { game, a, b };
}

export function drain(game: Game, seat: number): ServerMsg[] {
  return game.takeMessages(seat);
}

export function errors(game: Game, seat: number): string[] {
  return drain(game, seat).flatMap((m) => (m.t === 'error' ? [m.text] : []));
}

export function me(view: PlayerView, seat = view.seat) {
  const p = view.players.find((x) => x.seat === seat);
  if (!p) throw new Error(`no seat ${seat}`);
  return p;
}

export function handCard(game: Game, seat: number, i = 0): CardView {
  const c = game.viewFor(seat).hand[i];
  if (!c) throw new Error('empty hand');
  return c;
}

/** Find a seat-owned card by name anywhere in its owner's own view. */
export function findByName(game: Game, seat: number, name: string): CardView | undefined {
  const v = game.viewFor(seat);
  const p = me(v);
  const all = [...v.hand, ...p.zones.battlefield, ...p.zones.graveyard, ...p.zones.exile, ...p.zones.command];
  return all.find((c) => c.ref?.name === name);
}

/** Sends each message from `seat`: each one is refused with an error, none throws, and no seat's view changes. */
export function expectRefused(game: Game, seat: number, msgs: unknown[]): void {
  const views = () => game.seatStatus().map((_, s) => JSON.stringify(game.viewFor(s)));
  const before = views();
  drain(game, seat);
  for (const msg of msgs) expect(() => game.applyMessage(seat, msg as ClientMsg)).not.toThrow();
  expect(errors(game, seat)).toHaveLength(msgs.length);
  expect(views()).toEqual(before);
}
