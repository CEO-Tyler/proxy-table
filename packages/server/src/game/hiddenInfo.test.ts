// Property: over many seeded random games, no seat ever sees the name of a card hidden from it
// (another player's hand or library, a face-down card it does not own, its own unlooked library),
// unless that seat was legitimately shown the card at some earlier point. The oracle reads the
// game's own internal state (a test-only cast), never the view code it checks.
import { describe, expect, it } from 'vitest';
import type { CardRef, ClientMsg, Phase, PlayerView, Zone } from '@proxytable/shared';
import { PHASES, PUBLIC_ZONES, ZONES } from '@proxytable/shared';
import { Game } from '../game.js';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The parts of the game's private state the oracle reads. */
interface InternalCard {
  iid: string;
  ref: CardRef;
  front?: CardRef;
  owner: number;
  faceDown: boolean;
}
interface InternalPlayer {
  zones: Record<Zone, InternalCard[]>;
  looking: string[];
  revealed: string[];
  deck: { commanders: CardRef[] } | null;
}
interface Internals {
  table: { players: InternalPlayer[] };
  seats: { name: string; seatKey: string; connected: boolean }[];
}

/** Test-only reading of the game's private state. */
function internals(game: Game): Internals {
  return (game as unknown as { g: Internals }).g;
}

const SEATS = 3;
const UNSEATED = 99;
const VIEWERS = [0, 1, 2, UNSEATED];
const SEQUENCES = 250;
const STEPS = 60;
/** Every card name the game can hold matches this, and no name is a prefix of another. */
const NAME = /S\d[NKF]\d\d\d/g;

const ref = (name: string): CardRef => ({ name, set: 'PRP', num: '1' });
const pad = (n: number): string => String(n).padStart(3, '0');

function deck(seat: number): ClientMsg {
  return {
    t: 'deck',
    cards: Array.from({ length: 30 }, (_, i) => ref('S' + seat + 'N' + pad(i))),
    commanders: [ref('S' + seat + 'K000')],
  };
}

/** Whether a seat may see this card where it now is (the rules the oracle holds the view to). */
function visibleTo(viewer: number, p: InternalPlayer, card: InternalCard, zone: Zone): boolean {
  if ((PUBLIC_ZONES as readonly Zone[]).includes(zone)) return !card.faceDown || card.owner === viewer;
  if (p.revealed.includes(card.iid)) return true;
  if (zone === 'hand') return card.owner === viewer;
  return card.owner === viewer && p.looking.includes(card.iid);
}

function namesOf(card: InternalCard): string[] {
  return card.front ? [card.ref.name, card.front.name] : [card.ref.name];
}

interface Failure {
  seed: number;
  step: number;
  viewer: number;
  name: string;
  actions: string[];
}

function runSequence(seed: number): Failure | null {
  const pick = seeded(seed * 7919 + 13);
  const int = (n: number): number => Math.floor(pick() * n);
  const one = <T,>(xs: readonly T[]): T | undefined => xs[int(xs.length)];
  const game = new Game({ rng: seeded(seed), settings: { autoUntap: pick() < 0.7, autoDraw: pick() < 0.7 } });
  const actions: string[] = [];
  const seen = new Map<number, Set<string>>(VIEWERS.map((v) => [v, new Set<string>()]));
  /** Every iid any view has shown, to try stale and foreign ids. */
  const pool = new Set<string>();
  let poolList: string[] = [];
  let views = new Map<number, PlayerView>();
  let faces = 0;

  const send = (seat: number, m: unknown): void => {
    actions.push(seat + ' ' + ((m as { t: string }).t === 'deck' ? 'deck' : JSON.stringify(m)));
    game.applyMessage(seat, m as ClientMsg);
  };

  for (let s = 0; s < SEATS; s++) {
    const r = game.join('P' + s);
    if ('error' in r) throw new Error(r.error);
  }
  for (let s = 0; s < SEATS; s++) send(s, deck(s));
  send(0, { t: 'start' });

  const ownCards = (seat: number): string[] => {
    const v = views.get(seat)!;
    const me = v.players[seat]!;
    return [...v.hand, ...v.looking, ...ZONES.flatMap((z) => (z === 'library' || z === 'hand' ? [] : me.zones[z]))].map((c) => c.iid);
  };
  const anyCard = (seat: number): string => (pick() < 0.85 ? one(ownCards(seat)) : one(poolList.length === pool.size ? poolList : (poolList = [...pool]))) ?? 'none';

  const check = (step: number): Failure | null => {
    const { table } = internals(game);
    // What each viewer may now see joins what it has been shown before.
    table.players.forEach((p) => {
      for (const c of p.deck?.commanders ?? []) for (const v of VIEWERS) seen.get(v)!.add(c.name);
      for (const zone of ZONES) {
        for (const card of p.zones[zone]) {
          for (const v of VIEWERS) if (visibleTo(v, p, card, zone)) for (const n of namesOf(card)) seen.get(v)!.add(n);
        }
      }
    });
    views = new Map(VIEWERS.map((v) => [v, game.viewFor(v)]));
    for (const v of VIEWERS) {
      const view = views.get(v)!;
      for (const c of [...view.hand, ...view.looking, ...view.players.flatMap((p) => PUBLIC_ZONES.flatMap((z) => p.zones[z]))]) pool.add(c.iid);
      // The log is the same for every viewer and public, so it is held to what the unseated viewer
      // has been shown (a subset of what any seat has): checked once, below.
      const text = JSON.stringify({ ...view, log: v === UNSEATED ? view.log : [] }) + (v === UNSEATED ? '' : JSON.stringify(game.takeMessages(v)));
      for (const name of text.match(NAME) ?? []) {
        if (!seen.get(v)!.has(name)) return { seed, step, viewer: v, name, actions: actions.slice(-12) };
      }
    }
    return null;
  };

  let failure = check(0);
  for (let step = 1; step <= STEPS && !failure; step++) {
    const seat = int(SEATS);
    const active = views.get(0)!.turn?.activeSeat ?? 0;
    const roll = int(30);
    if (roll === 0) {
      actions.push('disconnect ' + seat);
      game.disconnect(seat);
    } else if (roll === 1) {
      const info = internals(game).seats[seat]!;
      const byName = pick() < 0.5;
      actions.push('join ' + (byName ? info.name : 'key of ' + seat));
      game.join(info.name, byName ? undefined : info.seatKey);
    } else {
      const kinds = [
        () => ({ t: 'draw', n: 1 + int(3) }),
        () => ({ t: 'mulligan' }),
        () => ({ t: 'shuffle' }),
        () => ({ t: 'look', n: pick() < 0.2 ? 'all' : 1 + int(5) }),
        () => ({ t: 'closeLook' }),
        () => ({ t: 'mill', n: 1 + int(3), to: pick() < 0.5 ? 'graveyard' : 'exile' }),
        () => ({ t: 'reveal', iids: Array.from({ length: 1 + int(3) }, () => anyCard(seat)) }),
        () => ({ t: 'hideRevealed' }),
        () => ({ t: 'tap', iid: anyCard(seat), tapped: pick() < 0.5 }),
        () => ({ t: 'faceDown', iid: anyCard(seat), down: pick() < 0.6 }),
        () => ({ t: 'transform', iid: anyCard(seat), ref: pick() < 0.3 ? null : ref('S' + seat + 'F' + pad(faces++)) }),
        () => ({ t: 'counter', iid: pick() < 0.3 ? null : anyCard(seat), kind: one(['tax', '+1/+1', 'charge']), delta: one([1, -1, 2]) }),
        () => ({ t: 'token', ref: ref('Token ' + int(5)) }),
        () => ({ t: 'life', delta: one([1, -1, -5]) }),
        () => ({ t: 'phase', phase: one(PHASES) as Phase }),
        () => ({ t: 'attack', seat: int(SEATS) }),
        () => ({ t: 'chat', text: 'hi' }),
        () => ({ t: 'die', sides: 6 }),
      ];
      const moves = () => {
        const index = one([undefined, 0, -1, 1]);
        const faceDown = one([undefined, true, false]);
        return { t: 'move', iid: anyCard(seat), to: one(ZONES), ...(index === undefined ? {} : { index }), ...(faceDown === undefined ? {} : { faceDown }) };
      };
      if (roll < 10) send(seat, moves());
      else if (roll < 13) send(seat, { t: 'undo' });
      else if (roll < 15) send(pick() < 0.8 ? active : seat, { t: 'passTurn' });
      else send(seat, one(kinds)!());
    }
    failure = check(step);
  }
  return failure;
}

describe('no seat sees a hidden card', () => {
  it('holds over ' + SEQUENCES + ' random games of ' + STEPS + ' actions', () => {
    const failures: Failure[] = [];
    for (let seed = 1; seed <= SEQUENCES; seed++) {
      const f = runSequence(seed);
      if (f) failures.push(f);
    }
    expect(failures.slice(0, 3)).toEqual([]);
  }, 60_000);
});
