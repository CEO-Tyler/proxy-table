// The bot test table: two computer players who play on forever, so that watching can be tried
// without two people.
import type { Aim, AnyServerMsg, CardRef } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { BOT_IDLE_MS, openBotTable, parseBotDeck, type BotDeck } from './bots.js';
import { PlaymatSocket } from './playmats.js';
import { boot, connect, registry, spectate } from './testkit.js';

const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });
const deck: BotDeck = {
  cards: [...Array.from({ length: 12 }, (_, i) => ref(`land-${i % 3}`)), ...Array.from({ length: 12 }, (_, i) => ref(`beast-${i}`)), ...Array.from({ length: 6 }, (_, i) => ref(`bolt-${i}`))],
  commanders: [ref('boss')],
  lands: ['land-0', 'land-1', 'land-2'],
  spells: Array.from({ length: 6 }, (_, i) => `bolt-${i}`),
};

function seeded(seed = 7): () => number {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

function table() {
  const { reg, clock } = registry();
  const bots = openBotTable(reg, deck, { rng: seeded(), timers: clock, now: clock.now })!;
  return { reg, clock, bots, room: bots.room };
}

type State = Extract<AnyServerMsg, { t: 'state' }>;

describe('the bot test table', () => {
  it('seats two bots with playmats and shared hands, in a started game', () => {
    const { clock, room } = table();
    const watcher = spectate(room);
    room.playmats.watch(Object.assign(watcher, { playmat: new PlaymatSocket(clock.now) }), { hideOthers: false });
    expect(room.started).toBe(true);
    expect(watcher.view().players.map((p) => p.name)).toEqual(['Bot Ada', 'Bot Brio']);
    expect(watcher.of('playmat').map((m) => m.seat)).toEqual([0, 1]);
    for (const seat of [0, 1]) {
      room.pov.follow(watcher, seat);
      expect(watcher.of('pov').at(-1)).toMatchObject({ seat, shared: true });
      expect(watcher.of('pov').at(-1)!.hand.length).toBeGreaterThan(0);
    }
  });

  it('plays on: turns pass, both point about, cards reach the battlefield, and the game starts over', () => {
    const { clock, bots, room } = table();
    const watcher = spectate(room);
    const turns: number[] = [];
    const active = new Set<number>();
    const aims = new Map<number, Set<string>>([[0, new Set()], [1, new Set()]]);
    const kinds = new Set<string>();
    let most = 0;
    let attacked = false;
    for (let i = 0; i < 1200; i++) {
      clock.advance(1000);
      for (const m of watcher.got.splice(0)) {
        if (m.t === 'cursors') for (const c of m.cursors as { seat: number; aim: Aim }[]) {
          aims.get(c.seat)!.add(`${c.aim.seat}:${c.aim.zone}:${c.aim.index ?? ''}`);
          kinds.add(c.aim.seat === c.seat ? c.aim.zone : `their ${c.aim.zone}`);
        }
        if (m.t !== 'state') continue;
        const { view } = m as State;
        if (view.turn && view.turn.number !== turns.at(-1)) turns.push(view.turn.number);
        if (view.turn) active.add(view.turn.activeSeat);
        most = Math.max(most, ...view.players.map((p) => p.zones.battlefield.length));
        attacked ||= view.players.some((p) => p.zones.battlefield.some((c) => c.attacking !== undefined));
      }
    }
    expect([...active].sort()).toEqual([0, 1]);
    expect(Math.max(...turns)).toBeGreaterThan(6);
    // Turn 1 again after a later turn: it began afresh.
    expect(turns.filter((n) => n === 1).length).toBeGreaterThan(1);
    expect(aims.get(0)!.size).toBeGreaterThan(5);
    expect(aims.get(1)!.size).toBeGreaterThan(5);
    expect([...kinds]).toEqual(expect.arrayContaining(['hand', 'battlefield', 'library', 'their battlefield']));
    expect(most).toBeGreaterThan(3);
    expect(attacked).toBe(true);
    expect(bots.refused).toEqual([]);
  });

  it('keeps one table, and closes it once nobody has watched for a while', () => {
    const { reg, clock, bots, room } = table();
    expect(openBotTable(reg, deck, { rng: seeded(), timers: clock, now: clock.now })).toBe(bots);
    const watcher = spectate(room);
    clock.advance(BOT_IDLE_MS * 2);
    expect(reg.get(room.code)).toBe(room);
    room.removeSpectator(watcher);
    clock.advance(BOT_IDLE_MS + 1000);
    expect(reg.get(room.code)).toBeUndefined();
    expect(clock.pending).toBe(0);
  });

  it('takes a deck of names and nothing else', () => {
    expect(parseBotDeck(deck)).toEqual(deck);
    expect(parseBotDeck({ cards: [], commanders: [], lands: [], spells: [] })!.cards.length).toBeGreaterThan(20);
    expect(parseBotDeck({ cards: 'x' })).toBeNull();
    expect(parseBotDeck(null)).toBeNull();
  });

  it('is opened by a join that asks to watch bots', async () => {
    const server = await boot();
    const client = await connect(server);
    client.send({ t: 'join', room: '', name: '', spectate: true, bots: deck });
    await client.until(() => client.view.players.length === 2, 'the bots\' table');
    expect(client.view.players.map((p) => p.name)).toEqual(['Bot Ada', 'Bot Brio']);
  });
});
