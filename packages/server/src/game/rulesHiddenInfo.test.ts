// Property: over seeded random rules-room sessions played through the Room (the same fan-out the
// server sends over its sockets), no seat and no spectator is ever sent the name of a card hidden
// from it, or the id of an object in another player's hand or library it may not see, unless it was
// legitimately shown that card before. Moves come from each seat's own view (its prompt's default,
// a random offered action, a few attacks and blocks), plus fixes (some naming objects the seat
// cannot see), "Do it anyway" fixes, undo, stale versions, reconnects and the odd concession. The
// oracle reads the engine's internal state with its own statement of the visibility rules, never
// the view code it checks. In the style of game/hiddenInfo.test.ts.
import { describe, expect, it } from 'vitest';
import type { Action, CardLibrary, FixOp, GameObject, GameState as EngineState, SeatView, ZoneName } from '@proxytable/rules';
import { seedFrom, nextInt, ZONE_NAMES } from '@proxytable/rules';
import type { Game } from '../game.js';
import { act, peer, sit } from '../testkit.js';
import { NAME_PATTERN, rulesCards, rulesDeck, rulesRegistry, type RulesMsg } from './rules/testkit.js';

/** RULES_PROPERTY_RUNS=100 for a long run; the default keeps npm test quick. */
const SESSIONS = Math.max(4, Number(process.env.RULES_PROPERTY_RUNS ?? '') || 12);
const STEPS = 150;
const NAMES = ['P0', 'P1', 'P2', 'P3'];
const OBJ_ID = /\bo[0-9a-z]{10}\b/g;

/** Test-only reading of a rules room's engine state. */
function engine(game: Game): { state: EngineState; lib: CardLibrary } | null {
  const host = (game as unknown as { g: { rules: { game: { state: EngineState; lib: CardLibrary } | null } } }).g.rules;
  return host.game;
}

/** Who may know which card an object is (CR 400.2, 401.2, 402.3, 708.5), from the internal state alone. */
function oracleSees(obj: GameObject, viewer: number | null): boolean {
  if (obj.revealedTo === 'all') return true;
  if (viewer !== null && obj.revealedTo.includes(viewer)) return true;
  switch (obj.zone) {
    case 'library': return false;
    case 'hand': return viewer === obj.owner;
    default: return !obj.status.faceDown || (viewer !== null && viewer === obj.controller);
  }
}

function cardName(e: { state: EngineState; lib: CardLibrary }, obj: GameObject): string | null {
  if (obj.card === null) return null;
  const card = e.state.cards[obj.card];
  return card ? e.lib.defs[card.def]?.name ?? null : null;
}

interface Failure { seed: number; step: number; viewer: number | null; what: string; actions: string[] }

/** How often the situations that matter came up, so the property cannot pass by never meeting them. */
const stats = { actions: 0, refused: 0, fixesSent: 0, doItAnyway: 0, undos: 0, reconnects: 0, stale: 0, hiddenIdProbes: 0, frames: 0, turns: 0 };

function runSession(seed: number): Failure | null {
  const r = { rng: seedFrom([seed, 4243]) };
  const int = (n: number): number => (n <= 0 ? 0 : nextInt(r, n));
  const chance = (p: number): boolean => int(1000) < p * 1000;
  const one = <T,>(xs: readonly T[]): T | undefined => xs[int(xs.length)];
  const seats = 2 + (seed % 3);
  const viewers: (number | null)[] = [...Array.from({ length: seats }, (_, i) => i), null];
  const { reg } = rulesRegistry(seed);
  const room = reg.create('HIDE', 'rules')!;
  const peers = Array.from({ length: seats }, (_, i) => sit(room, NAMES[i]!));
  const keys = peers.map((p) => p.seatKey);
  const watcher = peer();
  room.addSpectator(watcher);
  room.sendState(null, watcher);
  const actions: string[] = [];
  const seen = new Map<number | null, Set<string>>(viewers.map((v) => [v, new Set<string>()]));
  // A player knows their own decklist: it is what they sent.
  for (let s = 0; s < seats; s++) for (const c of rulesCards('S' + s)) seen.get(s)!.add(c.name);
  const read = new Map<unknown, number>();
  const conn = (v: number | null) => (v === null ? watcher : peers[v]!);

  for (let s = 0; s < seats; s++) {
    act(room, peers[s]!, { t: 'rulesCards', cards: rulesCards('S' + s), reset: true } as never);
    act(room, peers[s]!, rulesDeck('S' + s));
  }
  act(room, peers[0]!, { t: 'start' });

  const latest = (s: number): { view: SeatView; v: number } => {
    const got = peers[s]!.got as unknown as RulesMsg[];
    for (let i = got.length - 1; i >= 0; i--) {
      const m = got[i]!;
      if (m.t === 'rulesView') return m;
    }
    throw new Error('no view for seat ' + s);
  };
  const send = (s: number, msg: Record<string, unknown>): RulesMsg[] => {
    actions.push(s + ' ' + JSON.stringify(msg).slice(0, 160));
    const mark = peers[s]!.got.length;
    act(room, peers[s]!, msg as never);
    stats.actions++;
    return peers[s]!.got.slice(mark) as unknown as RulesMsg[];
  };
  const rulesAct = (s: number, action: Action, v = latest(s).v): void => {
    const refused = send(s, { t: 'rules', action, v }).find((m) => m.t === 'rulesRefused');
    if (!refused || refused.t !== 'rulesRefused') return;
    stats.refused++;
    if (refused.fix && chance(0.5)) {
      stats.doItAnyway++;
      send(s, { t: 'rules', action: refused.fix, v: refused.v });
    }
  };

  const learn = (): void => {
    const e = engine(room.game);
    if (!e) return;
    for (const obj of Object.values(e.state.objects)) {
      const name = cardName(e, obj);
      if (name === null) continue;
      for (const v of viewers) if (oracleSees(obj, v)) seen.get(v)!.add(name);
    }
  };

  const check = (step: number): Failure | null => {
    learn();
    const e = engine(room.game);
    for (const v of viewers) {
      const p = conn(v);
      const from = read.get(p) ?? 0;
      const frames = p.got.slice(from).map((m) => JSON.stringify(m));
      read.set(p, p.got.length);
      stats.frames += frames.length;
      const text = frames.join('\n');
      for (const name of text.match(NAME_PATTERN) ?? []) {
        if (!seen.get(v)!.has(name)) return { seed, step, viewer: v, what: name, actions: actions.slice(-10) };
      }
      if (!e) continue;
      const ids = new Set(text.match(OBJ_ID) ?? []);
      for (const obj of Object.values(e.state.objects)) {
        if (obj.zone !== 'hand' && obj.zone !== 'library') continue;
        if (obj.owner === v || oracleSees(obj, v)) continue;
        if (ids.has(obj.id)) return { seed, step, viewer: v, what: 'the id of ' + cardName(e, obj) + ' in ' + obj.zone, actions: actions.slice(-10) };
      }
    }
    return null;
  };

  /** A random fix: mostly about objects the seat's view shows, sometimes about any object at all. */
  const randomFix = (s: number, view: SeatView): FixOp => {
    const e = engine(room.game)!;
    const visible = [...view.hand, ...view.battlefield, ...view.graveyards.flat(), ...view.exile, ...view.command, ...view.stack].map((o) => o.id);
    const id = (): string => {
      if (chance(0.15)) {
        stats.hiddenIdProbes++;
        return one(Object.keys(e.state.objects)) ?? 'onone';
      }
      return one(visible) ?? 'onone';
    };
    const zone = (): ZoneName => one(ZONE_NAMES) as ZoneName;
    const ops: (() => FixOp)[] = [
      () => ({ op: 'move', obj: id(), to: zone(), pos: chance(0.5) ? 'top' : 'bottom', controller: null, tapped: false }),
      () => ({ op: 'tap', obj: id(), tapped: chance(0.5) }),
      () => ({ op: 'draw', seat: int(seats), n: 1 + int(2) }),
      () => ({ op: 'mill', seat: int(seats), n: 1 + int(2) }),
      () => ({ op: 'shuffle', seat: int(seats) }),
      () => ({ op: 'reveal', objs: [id()], to: chance(0.5) ? 'all' : [int(seats)] }),
      () => ({ op: 'look', seat: chance(0.8) ? s : int(seats), n: 1 + int(3) }),
      () => ({ op: 'life', seat: int(seats), set: 1 + int(40) }),
      () => ({ op: 'removeStackItem', obj: id(), to: 'graveyard' }),
    ];
    return one(ops)!();
  };

  /** What the seat the game waits on does, from its own view. */
  const move = (s: number): void => {
    const { view, v } = latest(s);
    const p = view.myPrompt;
    if (p) {
      if (p.body.k === 'attackers' && chance(0.6)) {
        return rulesAct(s, { t: 'answer', prompt: p.id, answer: { k: 'attackers', attacks: p.body.options.flatMap((o) => (o.targets[0] ? [{ id: o.id, target: o.targets[0] }] : [])) } }, v);
      }
      if (p.body.k === 'blockers' && chance(0.5)) {
        return rulesAct(s, { t: 'answer', prompt: p.id, answer: { k: 'blockers', blocks: p.body.options.flatMap((o) => (o.canBlock[0] ? [{ id: o.id, attackers: [o.canBlock[0]] }] : [])) } }, v);
      }
      if (p.body.k === 'pay' && p.body.plan === null) return rulesAct(s, { t: 'cancel' }, v);
      if (p.body.k === 'mulligan' && chance(0.2)) return rulesAct(s, { t: 'answer', prompt: p.id, answer: { k: 'mulligan', keep: false } }, v);
      return rulesAct(s, { t: 'answer', prompt: p.id, answer: p.default }, v);
    }
    const offered = view.myActions;
    const pass = offered.find((h) => h.action.t === 'pass');
    const other = offered.filter((h) => h.action.t !== 'pass');
    const pick = other.length > 0 && chance(0.6) ? one(other)! : pass ?? one(offered);
    if (pick) rulesAct(s, pick.action, v);
  };

  let failure = check(0);
  for (let step = 1; step <= STEPS && !failure; step++) {
    const view0 = latest(0).view;
    const waited = view0.waiting[0]?.seat ?? int(seats);
    const roll = int(100);
    const s = int(seats);
    if (roll < 62) {
      move(waited);
    } else if (roll < 70) {
      // Out of turn, or without the mana: refused, usually with the fix that does it anyway.
      const card = one(latest(s).view.hand);
      if (card) rulesAct(s, card.def?.name.includes('L') ? { t: 'playLand', obj: card.id, face: 'front' } : { t: 'cast', obj: card.id, face: 'front' });
    } else if (roll < 82) {
      stats.fixesSent++;
      rulesAct(s, { t: 'fix', op: randomFix(s, latest(s).view) });
    } else if (roll < 87) {
      stats.undos++;
      send(s, { t: 'undo' });
    } else if (roll < 90) {
      stats.stale++;
      rulesAct(s, { t: 'pass' }, latest(s).v - 1 - int(3));
    } else if (roll < 95) {
      // A dropped connection and a reconnect: the new one gets the seat's view again.
      stats.reconnects++;
      actions.push('reconnect ' + s);
      const old = peers[s]!;
      room.detach(s, old);
      room.game.disconnect(s);
      room.broadcast();
      const fresh = peer();
      room.game.join(NAMES[s]!, keys[s]);
      room.attach(s, fresh);
      room.sendState(s, fresh);
      room.broadcast(fresh);
      peers[s] = Object.assign(fresh, { seatKey: keys[s]! });
    } else if (roll < 97 && chance(0.2)) {
      send(s, { t: 'rules', action: { t: 'concede' }, v: latest(s).v });
    } else {
      send(s, { t: 'chat', text: 'hm' });
    }
    failure = check(step);
  }
  stats.turns += latest(0).view.turn.number;
  reg.dispose();
  return failure;
}

describe('no seat or spectator of a rules room is sent a hidden card', () => {
  it('holds over ' + SESSIONS + ' random sessions of ' + STEPS + ' steps', () => {
    const failures: Failure[] = [];
    for (let seed = 1; seed <= SESSIONS; seed++) {
      const f = runSession(seed);
      if (f) failures.push(f);
    }
    console.log('rules hidden-information sessions:', JSON.stringify({ sessions: SESSIONS, steps: STEPS, ...stats }));
    expect(failures.slice(0, 3)).toEqual([]);
    // The sessions met what they are meant to test.
    for (const [what, n] of Object.entries(stats)) expect(n, what).toBeGreaterThan(SESSIONS);
    expect(stats.turns, 'turns played').toBeGreaterThan(SESSIONS * 3);
  }, 120_000);
});
