// Golden replay: about 200 scripted actions on a 3-seat table with a seeded RNG. After each one the
// readable record notes the action, its result, what every seat's outbox received and a hash of
// every seat's view (plus an unseated viewer); every 50 steps it dumps the views in full. A change in
// any of it fails the file snapshot: the split of game.ts must leave it exactly as it is.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { CardRef, ClientMsg, PlayerView, PublicZone } from '@proxytable/shared';
import { Game } from '../game.js';

/** mulberry32, as in game.test.ts. */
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

const ref = (name: string, set = 'GLD', num = '1'): CardRef => ({ name, set, num });

function deck(tag: string, commanders: string[], listCommander = false): ClientMsg {
  const cards = Array.from({ length: 40 }, (_, i) => ref(tag + ' card ' + String(i).padStart(2, '0')));
  if (listCommander && commanders[0]) cards[39] = ref(commanders[0]);
  return { t: 'deck', cards, commanders: commanders.map((c) => ref(c)) };
}

type Where = 'hand' | 'looking' | PublicZone;
const UNSEATED = 99;
const CHECKPOINT = 50;

class Driver {
  readonly game = new Game({ rng: seeded(20261220), settings: {}, newSeatKey: this.keys() });
  readonly lines: string[] = [];
  steps = 0;

  private keys(): () => string {
    let n = 0;
    return () => 'key-' + ++n;
  }

  seatCount(): number {
    return this.game.seatStatus().length;
  }
  key(seat: number): string {
    return this.game.seatStatus()[seat]?.seatKey ?? 'no-key';
  }
  name(seat: number): string {
    return this.game.viewFor(seat).players[seat]?.name ?? 'nobody';
  }
  active(): number {
    return this.game.viewFor(0).turn?.activeSeat ?? 0;
  }
  /** The iid of a card as its owner sees it; a negative index counts from the end. */
  iid(seat: number, where: Where, i = 0): string {
    const view = this.game.viewFor(seat);
    const list = where === 'hand' ? view.hand : where === 'looking' ? view.looking : (view.players[seat]?.zones[where] ?? []);
    return list.at(i)?.iid ?? 'missing';
  }

  msg(seat: number, m: unknown): void {
    this.game.applyMessage(seat, m as ClientMsg);
    const text = JSON.stringify(m ?? null);
    this.record('msg ' + seat + ' ' + (text.length > 300 ? text.slice(0, 200) + '... (' + text.length + ' chars, ' + digest(text) + ')' : text), undefined);
  }
  join(name: string, seatKey?: string): void {
    const r = this.game.join(name, seatKey);
    this.record('join ' + JSON.stringify(name) + (seatKey === undefined ? '' : ' key ' + seatKey), r);
  }
  disconnect(seat: number): void {
    this.game.disconnect(seat);
    this.record('disconnect ' + seat, undefined);
  }
  remove(seat: number): void {
    const r = this.game.removeSeat(seat);
    this.record('removeSeat ' + seat, r);
  }

  private record(action: string, result: unknown): void {
    this.steps += 1;
    const n = this.seatCount();
    this.lines.push('#' + String(this.steps).padStart(3, '0') + ' ' + action + (result === undefined ? '' : ' => ' + JSON.stringify(result)));
    // Seats that received the same messages share a line.
    const bySeats = new Map<string, number[]>();
    for (let seat = 0; seat < n; seat++) {
      const out = this.game.takeMessages(seat);
      if (out.length) bySeats.set(JSON.stringify(out), [...(bySeats.get(JSON.stringify(out)) ?? []), seat]);
    }
    for (const [out, seats] of bySeats) this.lines.push('  out ' + seats.join(',') + ': ' + out);
    const viewers = [...Array.from({ length: n }, (_, i) => i), UNSEATED];
    const views = viewers.map((seat) => this.game.viewFor(seat));
    this.lines.push('  views ' + views.map((v) => hash(v)).join(' ') + ' started ' + this.game.started + ' seats ' + JSON.stringify(this.game.seatStatus()));
    this.lines.push('  keys ' + viewers.map((_, i) => this.game.seatOfKey('key-' + (i + 1))).join(' '));
    if (this.steps % CHECKPOINT === 0) {
      views.forEach((v, i) => this.lines.push('  view ' + viewers[i] + ' ' + JSON.stringify({ ...v, log: v.log.length + ' lines' })));
    }
  }
}

function digest(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function hash(view: PlayerView): string {
  return digest(JSON.stringify(view));
}

function script(d: Driver): void {
  // ---- lobby: joins, refusals, settings, decks, undo, reclaim and seat removal
  d.join('Ann');
  d.join('Bob');
  d.join('Cat');
  d.join('Dan');
  d.join(' ann ');
  d.join('Eve');
  d.msg(0, { t: 'chat', text: 'hello table' });
  d.msg(1, { t: 'die', sides: 20 });
  d.msg(2, { t: 'die', sides: 2 });
  d.msg(2, { t: 'die', sides: 1 });
  d.msg(0, { t: 'chat', text: '   ' });
  d.msg(1, { t: 'join', room: 'ROOM', name: 'Bob' });
  d.msg(0, { t: 'draw', n: 1 });
  d.msg(0, { t: 'start' });
  d.msg(0, { t: 'settings', startingLife: 30 });
  d.msg(1, { t: 'settings', autoUntap: true, autoDraw: false });
  d.msg(1, { t: 'settings' });
  d.msg(2, { t: 'settings', autoDraw: 'yes' });
  d.msg(3, { t: 'settings', skipFirstDraw: false });
  d.msg(0, deck('Ann', ['Ann Commander'], true));
  d.msg(0, { t: 'undo' });
  d.msg(1, { t: 'undo' });
  d.msg(0, deck('Ann', ['Ann Commander'], true));
  d.msg(0, { t: 'deck', cards: 'lots', commanders: [] });
  d.msg(0, { t: 'deck', cards: Array.from({ length: 399 }, (_, i) => ref('Big ' + i)), commanders: [ref('X'), ref('Y')] });
  d.msg(0, null);
  d.msg(0, { t: 5 });
  d.msg(0, { t: 'toString' });
  d.msg(0, { t: 'leave' });
  d.msg(9, { t: 'chat', text: 'nobody' });
  d.disconnect(3);
  d.msg(3, { t: 'chat', text: 'talking while away' });
  d.join('DAN');
  d.disconnect(3);
  d.remove(3);
  d.remove(7);
  d.join('  ');
  d.msg(3, { t: 'chat', text: 'I am new' });
  d.remove(1);
  d.msg(2, { t: 'settings', startingLife: 25, autoDraw: true });
  d.remove(2);
  d.join('Bob');
  d.msg(1, deck('Cat', ['Cat Commander']));
  d.msg(2, deck('Bob', ['Bob Commander', 'Bob Partner']));
  d.msg(2, { t: 'settings', skipFirstDraw: true });
  d.msg(2, { t: 'undo' });
  d.msg(2, deck('Bob', ['Bob Commander', 'Bob Partner']));
  d.msg(1, { t: 'start' });

  // ---- started: lobby-only actions and new players are refused
  d.msg(1, { t: 'start' });
  d.msg(0, deck('Ann', []));
  d.msg(0, { t: 'settings', startingLife: 20 });
  d.join('Zed');
  d.join('Cat');
  d.remove(0);
  d.msg(0, { t: 'toString' });
  d.msg(0, { t: 'playmat', hideOthers: true });
  d.msg(0, { t: 'nonsense' });

  // ---- mulligans and the bottom they owe
  d.msg(0, { t: 'mulligan' });
  d.msg(0, { t: 'move', iid: d.iid(0, 'hand'), to: 'library', index: -1 });
  d.msg(0, { t: 'undo' });
  d.msg(0, { t: 'move', iid: d.iid(0, 'hand', 1), to: 'library', index: -1 });
  d.msg(1, { t: 'mulligan' });
  d.msg(1, { t: 'mulligan' });
  d.msg(1, { t: 'move', iid: d.iid(1, 'hand'), to: 'library', index: 0 });
  d.msg(1, { t: 'move', iid: d.iid(1, 'hand'), to: 'library', index: -1 });
  d.msg(1, { t: 'move', iid: d.iid(1, 'hand'), to: 'library', index: 3 });

  // ---- the first turn: phases, plays, taps, face-down, transform, counters, tokens, life
  const a = d.active();
  const b = (a + 1) % 3;
  const c = (a + 2) % 3;
  d.msg(b, { t: 'phase', phase: 'Main1' });
  d.msg(a, { t: 'phase', phase: 'Lunch' });
  d.msg(a, { t: 'phase', phase: 'Upkeep' });
  d.msg(a, { t: 'phase', phase: 'Main1' });
  d.msg(a, { t: 'draw', n: 0 });
  d.msg(a, { t: 'draw', n: 21 });
  d.msg(a, { t: 'draw', n: 2 });
  d.msg(a, { t: 'undo' });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', pos: { x: 0.1, y: 0.2 } });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', faceDown: true });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', pos: { x: 0.5, y: 0.5 } });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'nowhere' });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', pos: { x: 'left' } });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', index: 5000 });
  d.msg(a, { t: 'move', iid: d.iid(a, 'hand'), to: 'battlefield', faceDown: 'maybe' });
  d.msg(b, { t: 'move', iid: d.iid(a, 'battlefield'), to: 'graveyard' });
  d.msg(a, { t: 'tap', iid: d.iid(a, 'battlefield'), tapped: true });
  d.msg(a, { t: 'tap', iid: d.iid(a, 'battlefield', 2), tapped: true });
  d.msg(a, { t: 'tap', iid: d.iid(a, 'battlefield', 2), tapped: false });
  d.msg(a, { t: 'undo' });
  d.msg(a, { t: 'undo' });
  d.msg(a, { t: 'tap', iid: d.iid(a, 'battlefield'), tapped: 'yes' });
  d.msg(c, { t: 'tap', iid: d.iid(a, 'battlefield'), tapped: false });
  d.msg(a, { t: 'faceDown', iid: d.iid(a, 'battlefield'), down: true });
  d.msg(a, { t: 'faceDown', iid: d.iid(a, 'battlefield', 1), down: false });
  d.msg(a, { t: 'faceDown', iid: d.iid(a, 'battlefield', 1), down: 'no' });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield', 2), ref: ref('Back Face', 'GLD', '2') });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield', 2), ref: ref('Back Face', 'GLD', '2') });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield', 2), ref: null });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield', 2), ref: ref('Back Face', 'GLD', '2') });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield'), ref: ref('Hidden Back') });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'hand'), ref: ref('Nope') });
  d.msg(a, { t: 'transform', iid: d.iid(a, 'battlefield', 2), ref: { name: '' } });
  d.msg(a, { t: 'counter', iid: null, kind: 'poison', delta: 3 });
  d.msg(a, { t: 'counter', iid: d.iid(a, 'battlefield', 2), kind: '+1/+1', delta: 2 });
  d.msg(a, { t: 'counter', iid: d.iid(a, 'battlefield'), kind: 'charge', delta: 1 });
  d.msg(a, { t: 'counter', iid: d.iid(a, 'battlefield', 2), kind: '+1/+1', delta: -2 });
  d.msg(a, { t: 'counter', iid: null, kind: '!bad', delta: 1 });
  d.msg(a, { t: 'counter', iid: null, kind: 'poison', delta: 0 });
  d.msg(a, { t: 'token', ref: ref('Goblin', 'TOK', '1') });
  d.msg(a, { t: 'token', ref: 'Goblin' });
  d.msg(a, { t: 'faceDown', iid: d.iid(a, 'battlefield', -1), down: true });
  d.msg(a, { t: 'token', ref: ref('Soldier', 'TOK', '2') });
  d.msg(a, { t: 'move', iid: d.iid(a, 'battlefield', -1), to: 'exile' });
  d.msg(a, { t: 'move', iid: d.iid(a, 'battlefield', -1), to: 'graveyard' });
  d.msg(a, { t: 'life', delta: -3 });
  d.msg(b, { t: 'life', delta: 2 });
  d.msg(c, { t: 'life', delta: 0 });
  d.msg(c, { t: 'life', delta: 5000 });

  // ---- commanders and their tax
  d.msg(a, { t: 'move', iid: d.iid(a, 'command'), to: 'battlefield', pos: { x: 1, y: 1 } });
  d.msg(a, { t: 'counter', iid: d.iid(a, 'battlefield', -1), kind: 'shield', delta: 1 });
  d.msg(a, { t: 'move', iid: d.iid(a, 'battlefield', -1), to: 'command' });
  d.msg(a, { t: 'move', iid: d.iid(a, 'command'), to: 'battlefield', faceDown: true });
  d.msg(a, { t: 'move', iid: d.iid(a, 'battlefield', -1), to: 'graveyard' });
  d.msg(a, { t: 'move', iid: d.iid(a, 'graveyard', -1), to: 'command' });
  d.msg(2, { t: 'move', iid: d.iid(2, 'command', 1), to: 'hand' });
  d.msg(2, { t: 'move', iid: d.iid(2, 'hand', -1), to: 'exile', faceDown: true });
  d.msg(2, { t: 'move', iid: d.iid(2, 'exile', -1), to: 'command' });

  // ---- library: look, search, reveal, mill, shuffle
  d.msg(b, { t: 'look', n: 0 });
  d.msg(b, { t: 'look', n: 3 });
  d.msg(b, { t: 'move', iid: d.iid(b, 'looking'), to: 'hand' });
  d.msg(b, { t: 'reveal', iids: [d.iid(b, 'looking'), d.iid(b, 'hand')] });
  d.msg(b, { t: 'move', iid: d.iid(b, 'looking', 1), to: 'library', index: -1 });
  d.msg(b, { t: 'faceDown', iid: d.iid(b, 'looking'), down: true });
  const peeked = d.iid(b, 'looking');
  d.msg(b, { t: 'closeLook' });
  d.msg(b, { t: 'closeLook' });
  d.msg(b, { t: 'reveal', iids: [] });
  d.msg(b, { t: 'reveal', iids: [d.iid(a, 'hand')] });
  d.msg(a, { t: 'reveal', iids: [d.iid(a, 'battlefield', 2)] });
  d.msg(b, { t: 'move', iid: peeked, to: 'hand' });
  d.msg(b, { t: 'draw', n: 1 });
  d.msg(b, { t: 'hideRevealed' });
  d.msg(b, { t: 'hideRevealed' });
  d.msg(c, { t: 'look', n: 'all' });
  d.msg(c, { t: 'reveal', iids: Array.from({ length: 12 }, (_, i) => d.iid(c, 'looking', i)) });
  d.msg(c, { t: 'move', iid: d.iid(c, 'looking', 4), to: 'battlefield' });
  d.msg(c, { t: 'move', iid: d.iid(c, 'looking', 5), to: 'graveyard' });
  d.msg(c, { t: 'shuffle' });
  d.msg(c, { t: 'undo' });
  d.msg(c, { t: 'mill', n: 12, to: 'graveyard' });
  d.msg(c, { t: 'mill', n: 1, to: 'exile' });
  d.msg(c, { t: 'mill', n: 1, to: 'hand' });
  d.msg(c, { t: 'mill', n: 999, to: 'graveyard' });
  d.msg(c, { t: 'move', iid: d.iid(c, 'graveyard'), to: 'library', index: 2 });
  d.msg(c, { t: 'move', iid: d.iid(c, 'graveyard'), to: 'hand' });
  d.msg(c, { t: 'move', iid: d.iid(c, 'hand'), to: 'hand', index: 0 });
  d.msg(c, { t: 'reveal', iids: [d.iid(c, 'hand', -1)] });
  d.msg(c, { t: 'move', iid: d.iid(c, 'hand', -1), to: 'library', index: 0 });
  d.msg(c, { t: 'draw', n: 1 });
  d.msg(c, { t: 'mulligan' });

  // ---- attacks and passing the turn (auto untap and draw)
  d.msg(b, { t: 'attack', seat: a });
  d.msg(a, { t: 'attack', seat: a });
  d.msg(a, { t: 'attack', seat: 7 });
  d.msg(a, { t: 'attack', seat: b });
  d.msg(a, { t: 'undo' });
  d.msg(b, { t: 'passTurn' });
  d.msg(a, { t: 'phase', phase: 'Combat' });
  d.msg(a, { t: 'passTurn' });
  d.msg(b, { t: 'undo' });
  d.msg(b, { t: 'tap', iid: d.iid(b, 'battlefield'), tapped: true });
  d.msg(b, { t: 'move', iid: d.iid(b, 'hand'), to: 'battlefield' });
  d.msg(b, { t: 'tap', iid: d.iid(b, 'battlefield', -1), tapped: true });
  d.msg(b, { t: 'phase', phase: 'End' });
  d.msg(b, { t: 'phase', phase: 'Upkeep' });
  d.msg(b, { t: 'passTurn' });
  d.msg(c, { t: 'phase', phase: 'Draw' });
  d.msg(c, { t: 'passTurn' });

  // ---- disconnect, pass for a disconnected player, reclaim by name, reconnect by key
  d.disconnect(b);
  d.msg(a, { t: 'chat', text: 'where did they go?' });
  d.msg(c, { t: 'passTurn' });
  d.msg(a, { t: 'passTurn' });
  d.msg(c, { t: 'passTurn' });
  d.msg(b, { t: 'passTurn' });
  d.msg(c, { t: 'passTurn' });
  d.join('Nobody');
  d.join(d.name(a));
  d.join(d.name(b).toUpperCase());
  d.disconnect(c);
  d.disconnect(c);
  d.join('Cathy', d.key(c));
  d.join(d.name(a), d.key(c));
  d.join('', d.key(c));
  d.join('Ghost', 'key-404');
  d.msg(a, { t: 'counter', iid: d.iid(a, 'command'), kind: 'tax', delta: 1 });

  // ---- a long log: the view keeps the newest 100 lines and at most 20000 characters
  for (let i = 0; i < 42; i++) d.msg(i % 3, { t: 'chat', text: String(i).padStart(3, '0') + ' ' + 'x'.repeat(496) });
  d.msg(a, { t: 'chat', text: 'y'.repeat(501) });
  for (let i = 0; i < 8; i++) d.msg(i % 3, { t: 'die', sides: 6 + i });
  d.msg(d.active(), { t: 'passTurn' });
  d.msg(d.active(), { t: 'move', iid: d.iid(d.active(), 'hand'), to: 'battlefield' });
  d.msg(d.active(), { t: 'undo' });
}

describe('golden replay', () => {
  it('replays the scripted table exactly as recorded', async () => {
    const d = new Driver();
    script(d);
    expect(d.steps).toBeGreaterThanOrEqual(200);
    await expect(d.lines.join('\n') + '\n').toMatchFileSnapshot('./__snapshots__/golden.txt');
  });
});
