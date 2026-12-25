// The bot test table: a free table with two computer players who draw, play, point, attack and pass
// for as long as somebody watches, and start over when a game has run its course. It exists so that
// watching can be tried without two people. The bots send the same messages a player does, so what
// a watcher sees goes the same way as from real players.
import { LIMITS, type Aim, type AimZone, type AnyClientMsg, type BotDeck, type CardRef, type CardView, type PlaymatPreset, type PublicZone } from '@proxytable/shared';
import type { Timers, TimerId } from './clock.js';
import { PlaymatSocket, type PlaymatPeer } from './playmats.js';
import type { Peer, Room, RoomRegistry } from './rooms.js';
import * as v from './validate.js';

export type { BotDeck };

/** How long the table stays with nobody watching. */
export const BOT_IDLE_MS = 2 * 60_000;
const TICK_MS = 100;
/** A game that reaches this turn starts over. */
const LAST_TURN = 14;
const BOTS: readonly { name: string; mat: PlaymatPreset }[] = [{ name: 'Bot Ada', mat: 'ember' }, { name: 'Bot Brio', mat: 'ocean' }];

export interface BotTableOptions {
  rng: () => number;
  timers: Timers;
  now: () => number;
}

export interface BotTable {
  readonly room: Room;
  /** What the game refused a bot: empty unless the bots have a bug. */
  readonly refused: string[];
}

/** A deck for a launcher with none: names no card database needs to know. */
function inventedDeck(): BotDeck {
  const ref = (name: string): CardRef => ({ name, set: 'BOT', num: '1' });
  const named = (word: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${word} ${i + 1}`);
  return { cards: [...named('Test Land', 16), ...named('Test Creature', 16), ...named('Test Spell', 8)].map(ref), commanders: [ref('Test Commander')], lands: named('Test Land', 16), spells: named('Test Spell', 8) };
}

export function parseBotDeck(value: unknown): BotDeck | null {
  if (typeof value !== 'object' || value === null) return null;
  const m = value as Record<string, unknown>;
  const cards = v.cardRefs(m.cards, LIMITS.maxDeckSize);
  const commanders = v.cardRefs(m.commanders, LIMITS.maxCommanders);
  const names = (list: unknown): string[] | null =>
    Array.isArray(list) && list.length <= LIMITS.maxDeckSize && list.every((n) => typeof n === 'string' && n.length <= 200) ? (list as string[]) : null;
  const lands = names(m.lands);
  const spells = names(m.spells);
  if (!cards || !commanders || !lands || !spells) return null;
  return cards.length === 0 ? inventedDeck() : { cards, commanders, lands, spells };
}

/** Something a bot does: where its mouse goes first, and what it does once it is there. */
interface Move {
  aim: Aim;
  act?: () => void;
}

const open = new WeakMap<RoomRegistry, BotTable>();

/** The registry's bot table, made now unless one is open. Null when the server has no room for it. */
export function openBotTable(registry: RoomRegistry, deck: BotDeck, options: BotTableOptions): BotTable | null {
  const existing = open.get(registry);
  if (existing && registry.get(existing.room.code) === existing.room) return existing;
  const room = registry.create(registry.newId(), 'manual', 'Bot test (computer players)');
  if (!room) return null;
  const table = runBots(registry, room, deck, options);
  open.set(registry, table);
  return table;
}

function runBots(registry: RoomRegistry, room: Room, deck: BotDeck, { rng, timers, now }: BotTableOptions): BotTable {
  const refused: string[] = [];
  const lands = new Set(deck.lands);
  const spells = new Set(deck.spells);
  const pick = <T>(list: readonly T[]): T | undefined => list[Math.floor(rng() * list.length)];
  const between = (low: number, high: number): number => Math.round((low + rng() * (high - low)) * 1000) / 1000;

  function act(seat: number, message: AnyClientMsg): void {
    room.game.applyMessage(seat, message);
    room.broadcast();
  }

  for (const bot of BOTS) {
    const joined = room.game.join(bot.name);
    if ('error' in joined) throw new Error(joined.error);
    const peer: Peer & PlaymatPeer = {
      send: (m) => void (m.t === 'error' && refused.push(m.text)),
      evict: () => {},
      playmat: new PlaymatSocket(now),
    };
    room.attach(joined.seat, peer);
    room.broadcast();
    act(joined.seat, { t: 'deck', cards: deck.cards, commanders: deck.commanders });
    room.pov.share(joined.seat, true);
    room.playmats.receive(joined.seat, peer, { hideOthers: true, mat: { kind: 'preset', id: bot.mat, fit: 'cover' } });
  }
  act(0, { t: 'start' });

  // ---- what there is to point at ---------------------------------------------------------------

  const view = (seat: number) => room.game.viewFor(seat);
  const zoneOf = (seat: number, zone: PublicZone): CardView[] => view(seat).players[seat]!.zones[zone];
  const nameOf = (card: CardView): string => card.ref?.name ?? '';
  const isLand = (card: CardView): boolean => lands.has(nameOf(card));
  const isSpell = (card: CardView): boolean => spells.has(nameOf(card));

  const point = (seat: number, zone: AimZone, more: Partial<Aim> = {}): Aim => ({ seat, zone, x: between(0.2, 0.8), y: between(0.2, 0.8), ...more });
  const onTable = (seat: number, card: CardView): Aim => point(seat, 'battlefield', { iid: card.iid });
  const inHand = (seat: number, card: CardView): Aim => point(seat, 'hand', { iid: card.iid, index: view(seat).hand.findIndex((c) => c.iid === card.iid) });

  /** Somewhere to look while nothing in particular is going on. */
  function wander(seat: number): Aim {
    const other = 1 - seat;
    const mine = view(seat).hand;
    const choices: Aim[] = [
      ...mine.map((c) => inHand(seat, c)),
      ...zoneOf(seat, 'battlefield').map((c) => onTable(seat, c)),
      ...zoneOf(other, 'battlefield').map((c) => onTable(other, c)),
      point(seat, 'battlefield'),
      point(other, 'battlefield'),
      point(other, 'hand', { index: Math.floor(rng() * Math.max(1, view(seat).players[other]!.handCount)) }),
      point(seat, pick(['library', 'graveyard', 'command'] as const)!),
    ];
    return pick(choices)!;
  }

  /** The active bot's turn, each step read from the table as it stands when the step comes. */
  function turnOf(seat: number): (() => Move | null)[] {
    const other = 1 - seat;
    const phase = (to: 'Upkeep' | 'Draw' | 'Main1' | 'Combat' | 'Main2' | 'End'): void => act(seat, { t: 'phase', phase: to });
    const hurt = (who: number, by: number): void => act(who, { t: 'life', delta: -by });
    const move = (card: CardView, to: 'battlefield' | 'graveyard'): void => act(seat, { t: 'move', iid: card.iid, to });
    /** Points at a hand card and then does something with it. */
    const fromHand = (wanted: (c: CardView) => boolean, then: (c: CardView) => void) => (): Move | null => {
      const card = view(seat).hand.find(wanted);
      return card ? { aim: inHand(seat, card), act: () => then(card) } : null;
    };
    const look = (): Move | null => {
      const card = pick(view(seat).hand);
      return card ? { aim: inHand(seat, card) } : null;
    };
    let target: CardView | undefined;
    let attacker: CardView | undefined;
    return [
      () => ({
        aim: wander(seat),
        act: () => {
          for (const card of zoneOf(seat, 'battlefield')) if (card.tapped) act(seat, { t: 'tap', iid: card.iid, tapped: false });
          phase('Upkeep');
        },
      }),
      () => ({ aim: point(seat, 'library'), act: () => (phase('Draw'), act(seat, { t: 'draw', n: 1 })) }),
      look,
      look,
      () => (phase('Main1'), null),
      fromHand(isLand, (c) => move(c, 'battlefield')),
      fromHand((c) => !isLand(c) && !isSpell(c), (c) => move(c, 'battlefield')),
      () => {
        const land = zoneOf(seat, 'battlefield').find((c) => isLand(c) && !c.tapped);
        return land ? { aim: onTable(seat, land), act: () => act(seat, { t: 'tap', iid: land.iid, tapped: true }) } : null;
      },
      () => {
        const commander = view(seat).turn!.number > 3 ? zoneOf(seat, 'command')[0] : undefined;
        return commander ? { aim: point(seat, 'command', { iid: commander.iid }), act: () => move(commander, 'battlefield') } : null;
      },
      // A spell: hold it, point at what it is for, then let it go.
      fromHand(isSpell, () => {}),
      () => {
        target = pick(zoneOf(other, 'battlefield').filter((c) => !isLand(c)));
        return view(seat).hand.some(isSpell) ? { aim: target ? onTable(other, target) : point(other, 'plate') } : null;
      },
      () => {
        const spell = view(seat).hand.find(isSpell);
        return spell ? { aim: point(seat, 'graveyard'), act: () => (move(spell, 'graveyard'), hurt(other, 2)) } : null;
      },
      () => {
        attacker = pick(zoneOf(seat, 'battlefield').filter((c) => !isLand(c) && !c.tapped));
        if (!attacker) return null;
        phase('Combat');
        return { aim: onTable(seat, attacker) };
      },
      () => {
        const card = attacker;
        if (!card) return null;
        return { aim: point(other, 'plate'), act: () => (act(seat, { t: 'attack', seat: other, iid: card.iid }), act(seat, { t: 'tap', iid: card.iid, tapped: true }), hurt(other, 3)) };
      },
      () => (phase('Main2'), { aim: wander(seat) }),
      // Keeps the board and the hand from growing without end.
      () => {
        const oldest = zoneOf(seat, 'battlefield').length > 10 ? zoneOf(seat, 'battlefield')[0] : undefined;
        return oldest ? { aim: onTable(seat, oldest), act: () => move(oldest, 'graveyard') } : null;
      },
      fromHand(() => view(seat).hand.length > 7, (c) => move(c, 'graveyard')),
      () => (phase('End'), { aim: point(seat, 'plate'), act: () => act(seat, { t: 'passTurn' }) }),
    ];
  }

  // ---- the clock -------------------------------------------------------------------------------

  let script: (() => Move | null)[] = [];
  let doing: { move: Move; left: number } | null = null;
  /** Where each bot's mouse is, where it is going, and how long it stays once there. */
  const mice = BOTS.map((_, seat) => ({ at: point(seat, 'library'), to: point(seat, 'library'), rest: 0 }));

  /** One step of the mouse: a jump to another thing (the watcher's screen glides it), then small movements on it. */
  function glide(seat: number): void {
    const mouse = mice[seat]!;
    const { at, to } = mouse;
    const same = at.seat === to.seat && at.zone === to.zone && at.iid === to.iid && at.index === to.index;
    const step = (from: number, goal: number): number => Math.round((from + (goal - from) * 0.35 + (rng() - 0.5) * 0.04) * 1000) / 1000;
    const within = (n: number): number => Math.min(1, Math.max(0, n));
    mouse.at = same ? { ...to, x: within(step(at.x, to.x)), y: within(step(at.y, to.y)) } : { ...to, x: between(0.1, 0.9), y: between(0.1, 0.9) };
    room.pov.point(seat, mouse.at);
  }

  function gameOver(): boolean {
    const { turn, players } = view(0);
    return !turn || turn.number > LAST_TURN || players.some((p) => p.life <= 0 || p.libraryCount < 3);
  }

  function play(): void {
    const active = view(0).turn!.activeSeat;
    if (!doing) {
      if (script.length === 0) script = turnOf(active);
      // Steps with nothing to do are passed over.
      let move: Move | null = null;
      while (!move && script.length > 0) move = script.shift()!();
      if (move) {
        doing = { move, left: 5 + Math.floor(rng() * 6) };
        mice[active]!.to = move.aim;
      }
    } else if (--doing.left <= 0) {
      const { act: then } = doing.move;
      doing = null;
      then?.();
    }
    const idle = mice[1 - active]!;
    if (--idle.rest <= 0) {
      idle.to = wander(1 - active);
      idle.rest = 6 + Math.floor(rng() * 14);
    }
    glide(0);
    glide(1);
  }

  let unwatched = 0;
  const interval: TimerId = timers.setInterval(() => {
    if (room.watching === 0) {
      // Nothing to show: the game waits, and in the end the table closes.
      unwatched += TICK_MS;
      if (unwatched >= BOT_IDLE_MS) registry.discard(room);
      return;
    }
    unwatched = 0;
    if (gameOver()) {
      room.game.restart();
      room.broadcast();
      script = [];
      doing = null;
      return;
    }
    play();
  }, TICK_MS);
  room.onDispose = () => timers.clearInterval(interval);

  return { room, refused };
}
