// Priority and the driver loop (CR 117, 733, 104.4b), with the neighbours' modules faked (testing/fakesB.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAnswer } from './casting.js';
import * as engine from './engine.js';
import type { GameEvent } from './events.js';
import { dataSpan } from './ir.js';
import { advance, givePriority, HASH_AFTER_ROUNDS, LOOP_TEXT, MAX_ROUNDS, pass } from './priority.js';
import { removeFromStack } from './stack.js';
import type { GameState, PendingTrigger, Seat } from './state.js';
import { defaultStops, task, yieldKey } from './state.js';
import { driver, everyoneStopsEverywhere, resetFakes, script, wire, zones as fakeZones } from './testing/fakesB.js';
import { basic, creature, expectInvariants, instant, scenario, type CardSpec, type ScenarioOptions } from './testing/scenario.js';

vi.mock('./answers.js', async () => (await import('./testing/fakesB.js')).answers);
vi.mock('./characteristics.js', async () => (await import('./testing/fakesB.js')).characteristics);
vi.mock('./combat.js', async () => (await import('./testing/fakesB.js')).combat);
vi.mock('./commander.js', async () => (await import('./testing/fakesB.js')).commander);
vi.mock('./costs.js', async () => (await import('./testing/fakesB.js')).costs);
vi.mock('./fix.js', async () => (await import('./testing/fakesB.js')).fix);
vi.mock('./mana.js', async () => (await import('./testing/fakesB.js')).mana);
vi.mock('./mulligan.js', async () => (await import('./testing/fakesB.js')).mulligan);
vi.mock('./multiplayer.js', async () => (await import('./testing/fakesB.js')).multiplayer);
vi.mock('./sba.js', async () => (await import('./testing/fakesB.js')).sba);
vi.mock('./triggers.js', async () => (await import('./testing/fakesB.js')).triggers);
vi.mock('./zones.js', async () => (await import('./testing/fakesB.js')).zones);

beforeEach(() => {
  resetFakes();
  wire({ checkTargets: checkAnswer, removeFromStack });
});

/** An instant the engine fully understands and that does nothing: it resolves by itself. */
const blank = (name: string): CardSpec =>
  instant(name, '{U}', { abilities: [{ kind: 'spell', conf: 'understood', span: dataSpan('Nothing happens.'), effect: { steps: [] } }] });

function table(opts: ScenarioOptions = {}, stopAll = true) {
  const sc = scenario(opts);
  if (stopAll) everyoneStopsEverywhere(sc.state);
  return { sc, d: driver(engine, sc) };
}

const out = (state: GameState, seat: Seat): void => {
  Object.assign(state.players[seat] as object, { status: 'lost', lossReason: 'life' });
};
const kinds = (events: readonly GameEvent[], k: string): GameEvent[] => events.filter((ev) => ev.e.k === k);
const trigger = (id: string, controller: Seat, text = 'A test trigger.'): PendingTrigger => ({
  id, controller, source: null, sourceLki: null, ability: null, abilityIndex: null, delayed: null, builtin: 'test', event: 0,
  bindings: {}, confidence: 'understood', text,
});

describe('passing priority (CR 117.3d, 117.4)', () => {
  it.each<[string, number, Seat[], Seat, Seat[]]>([
    ['two players', 2, [], 0, [0, 1]],
    ['three players', 3, [], 0, [0, 1, 2]],
    ['four players', 4, [], 0, [0, 1, 2, 3]],
    ['four players, the active one in the middle', 4, [], 2, [2, 3, 0, 1]],
    ['four players, one eliminated', 4, [2], 0, [0, 1, 3]],
    ['three players, one eliminated', 3, [1], 2, [2, 0]],
  ])('%s: everybody passing in turn order ends the step', (_name, players, gone, active, order) => {
    const t = table({ players, turn: { active } });
    for (const seat of gone) out(t.sc.state, seat);
    const holders: Seat[] = [];
    while (t.sc.state.turn.step === 'main1') {
      const seat = t.sc.state.turn.priority as Seat;
      holders.push(seat);
      // Nobody else may pass, and passing is all it takes.
      for (let other = 0; other < players; other++) {
        if (other !== seat && !gone.includes(other)) expect(t.d.refuse(other, { t: 'pass' })).toBe('You do not have priority.');
      }
      const r = t.d.pass(seat);
      expect(kinds(r.events, 'pass').map((ev) => (ev.e.k === 'pass' ? ev.e.seat : -1))).toStrictEqual([seat]);
    }
    expect(holders).toStrictEqual(order);
    // The next step began and the active player has priority again, with no passes recorded.
    expect(t.sc.state.turn).toMatchObject({ step: 'beginCombat', priority: active, passes: [], active });
  });

  it.each<[number, Seat[]]>([[2, []], [3, []], [4, []], [4, [1]]])('%i players (out: %j): all passing with a spell on the stack resolves it (CR 117.4, 405.5)', (players, gone) => {
    const hands = Array.from({ length: players }, (_, seat) => (seat === 0 ? [blank('Blank Trick')] : []));
    const t = table({ players, hands });
    for (const seat of gone) out(t.sc.state, seat);
    t.d.act(0, { t: 'cast', obj: t.sc.id('Blank Trick'), face: 'front' });
    expect(t.sc.state.turn).toMatchObject({ priority: 0, passes: [] });
    const living = Array.from({ length: players }, (_, s) => s).filter((s) => !gone.includes(s));
    let last: GameEvent[] = [];
    for (const seat of living) {
      expect(t.sc.state.zones.stack).toHaveLength(1);
      expect(t.sc.state.turn.priority).toBe(seat);
      last = t.d.pass(seat).events;
    }
    expect(kinds(last, 'resolve')).toHaveLength(1);
    expect(t.sc.state.zones.stack).toHaveLength(0);
    // CR 117.3b: the active player gets priority; the step has not ended.
    expect(t.sc.state.turn).toMatchObject({ step: 'main1', priority: 0, passes: [] });
    expect(t.sc.find('Blank Trick').zone).toBe('graveyard');
  });

  it('an action between passes starts the count again (CR 117.4 "in succession")', () => {
    const t = table({ players: 3, hands: [[blank('First Trick')], [blank('Second Trick')], []] });
    t.d.act(0, { t: 'cast', obj: t.sc.id('First Trick'), face: 'front' });
    t.d.pass(0);
    expect(t.sc.state.turn.passes).toStrictEqual([0]);
    t.d.act(1, { t: 'cast', obj: t.sc.id('Second Trick'), face: 'front' });
    // CR 117.3c: the caster has priority; the earlier pass no longer counts.
    expect(t.sc.state.turn).toMatchObject({ priority: 1, passes: [] });
    t.d.pass(1);
    t.d.pass(2);
    expect(t.sc.state.zones.stack).toHaveLength(2);
    const r = t.d.pass(0);
    // Last in, first out (CR 405.2, 608.1).
    expect(kinds(r.events, 'resolve')).toHaveLength(1);
    expect(t.sc.find('Second Trick').zone).toBe('graveyard');
    expect(t.sc.find('First Trick').zone).toBe('stack');
    expect(t.sc.state.turn.priority).toBe(0);
  });

  it('givePriority clears the passes, and goes to the next player when the seat has left (CR 800.4j)', () => {
    const { state } = scenario({ players: 3 });
    state.turn.passes = [0, 1];
    givePriority(state, 2);
    expect(state.turn).toMatchObject({ priority: 2, passes: [] });
    out(state, 0);
    givePriority(state, 0);
    expect(state.turn.priority).toBe(1);
    expect(state.events.at(-1)?.e).toStrictEqual({ k: 'priority', seat: 1 });
  });

  it('pass() queues resolveTop or endStep when the last player passes', () => {
    const sc = scenario({ players: 2 });
    pass(sc.state, sc.lib, 0);
    expect(sc.state.turn).toMatchObject({ priority: 1, passes: [0] });
    expect(sc.state.agenda).toStrictEqual([]);
    pass(sc.state, sc.lib, 1);
    expect(sc.state.turn).toMatchObject({ priority: null, passes: [] });
    expect(sc.state.agenda).toStrictEqual([task({ k: 'endStep' })]);
  });

  it('a player who leaves while holding priority is passed over', () => {
    const t = table({ players: 3 });
    t.d.pass(0);
    const r = t.d.act(1, { t: 'concede' });
    expect(t.sc.state.turn).toMatchObject({ step: 'main1', priority: 2, passes: [0] });
    expect(kinds(r.events, 'left')).toHaveLength(1);
    t.d.pass(2);
    expect(t.sc.state.turn).toMatchObject({ step: 'beginCombat', priority: 0 });
  });
});

describe('state-based actions and triggers before priority (CR 117.5)', () => {
  it('repeats state-based actions until none apply, then puts triggers on the stack, then repeats', () => {
    const t = table();
    let sbaLeft = 2;
    script.sba = (s) => {
      script.log.push('sba');
      if (sbaLeft === 0) return false;
      sbaLeft -= 1;
      (s.players[1] as GameState['players'][number]).life -= 1;
      return true;
    };
    script.putTriggers = (s, lib) => {
      script.log.push('triggers:' + s.pendingTriggers.length);
      const waiting = s.pendingTriggers.splice(0);
      for (const w of waiting) fakeZones.createStackAbility(s, lib, { kind: 'triggered', controller: w.controller, source: null, ability: null, abilityIndex: null, text: w.text, confidence: 'understood', bindings: {} });
      return waiting.length > 0;
    };
    t.sc.state.pendingTriggers.push(trigger('t1', 1));
    // Any action will do: the checks run before anybody gets priority again.
    t.d.act(1, { t: 'setStops', stops: t.sc.state.players[1]!.stops });
    expect(script.log).toStrictEqual(['sba', 'sba', 'sba', 'triggers:1', 'sba', 'triggers:0']);
    expect(t.sc.state.players[1]?.life).toBe(38);
    expect(t.sc.state.zones.stack).toHaveLength(1);
    expect(t.sc.state.turn.priority).toBe(0);
  });
});

describe('auto-passing by stops (CR 733.1)', () => {
  const defaults = (opts: ScenarioOptions = {}) => table({ libraries: [[], []].map(() => Array.from({ length: 5 }, (_, i) => creature('Filler ' + i, '{1}', 1, 1))), ...opts }, false);

  it('with the default stops a turn takes four passes: main, attackers, second main, the opponent\'s end step', () => {
    const t = defaults();
    const stops: [Seat, string][] = [];
    const turn = t.sc.state.turn.number;
    while (t.sc.state.turn.number === turn) {
      const seat = t.sc.state.turn.priority as Seat;
      stops.push([seat, t.sc.state.turn.step]);
      t.d.pass(seat);
    }
    expect(stops).toStrictEqual([[0, 'main1'], [0, 'declareAttackers'], [0, 'main2'], [1, 'end']]);
    expect(t.sc.state.turn).toMatchObject({ active: 1, step: 'main1', priority: 1 });
  });

  it('records the automatic passes as events too', () => {
    const t = defaults();
    const r = t.d.pass(0);
    // Seat 0 by hand, seat 1 by itself, then both through the beginning of combat.
    expect(kinds(r.events, 'pass').map((ev) => (ev.e.k === 'pass' ? ev.e.seat : -1))).toStrictEqual([0, 1, 0, 1]);
  });

  it.each<[string, boolean, Seat | null]>([
    ['stops for an opponent\'s spell by default', true, 1],
    ['passes it by when the stop is off', false, null],
  ])('%s', (_name, onOpponentStack, holder) => {
    const t = defaults({ hands: [[blank('Blank Trick')], []] });
    (t.sc.state.players[1] as GameState['players'][number]).stops.onOpponentStack = onOpponentStack;
    t.d.act(0, { t: 'cast', obj: t.sc.id('Blank Trick'), face: 'front' });
    // The caster keeps priority with their own spell on top (CR 117.3c): no automatic pass.
    expect(t.sc.state.turn.priority).toBe(0);
    t.d.pass(0);
    if (holder === null) {
      expect(t.sc.state.zones.stack).toHaveLength(0);
      expect(t.sc.state.turn.priority).toBe(0);
    } else {
      expect(t.sc.state.zones.stack).toHaveLength(1);
      expect(t.sc.state.turn.priority).toBe(holder);
    }
  });

  it('"pass until end of turn" skips every stop of that turn and then ends', () => {
    const t = defaults();
    const turn = t.sc.state.turn.number;
    t.d.act(0, { t: 'setStops', stops: { ...defaultStops(), passUntil: { k: 'endOfTurn', turn } } });
    // Seat 0 passed all the way; seat 1 stops at seat 0's end step as usual.
    expect(t.sc.state.turn).toMatchObject({ number: turn, step: 'end', priority: 1 });
    t.d.pass(1);
    expect(t.sc.state.turn).toMatchObject({ number: turn + 1, step: 'main1', priority: 1 });
    t.d.run((s) => s.turn.step === 'end');
    // Seat 0's own stop in an opponent's end step works again, and the setting is gone.
    expect(t.sc.state.turn.priority).toBe(0);
    expect(t.sc.state.players[0]?.stops.passUntil).toBeNull();
  });

  it('"pass until something changes" passes until an event the seat can see, other than passing itself', () => {
    const t = defaults({ hands: [[basic('Forest')], []], turn: { step: 'main2' } });
    (t.sc.state.players[1] as GameState['players'][number]).stops = { ...defaultStops(), opponents: ['main2', 'end'], passUntil: { k: 'change', sinceSeq: t.sc.state.eventSeq } };
    t.d.act(0, { t: 'playLand', obj: t.sc.id('Forest'), face: 'front' });
    t.d.pass(0);
    // The land was a change: seat 1 stops here (its main2 stop) and the setting is cleared.
    expect(t.sc.state.turn).toMatchObject({ step: 'main2', priority: 1 });
    expect(t.sc.state.players[1]?.stops.passUntil).toBeNull();
  });

  it('"pass until something changes" keeps passing through quiet steps', () => {
    const t = defaults({ turn: { step: 'main2' } });
    (t.sc.state.players[1] as GameState['players'][number]).stops = { ...defaultStops(), passUntil: { k: 'change', sinceSeq: t.sc.state.eventSeq } };
    t.d.pass(0);
    // Not stopped at seat 0's end step: the first change is seat 1's own untap and draw.
    expect(t.sc.state.turn.active).toBe(1);
  });

  it('a yield passes an ability by, for that player only', () => {
    const t = defaults({ players: 3 });
    for (const seat of [1, 2]) (t.sc.state.players[seat] as GameState['players'][number]).stops.onOpponentStack = true;
    (t.sc.state.players[2] as GameState['players'][number]).yields = [yieldKey(null, null, 'A test trigger.')];
    t.sc.state.pendingTriggers.push(trigger('t1', 0));
    t.d.pass(0);
    expect(t.sc.state.zones.stack).toHaveLength(1);
    expect(t.sc.state.turn.priority).toBe(1);
    const r = t.d.pass(1);
    // Seat 2 yielded: the trigger resolved without asking it.
    expect(kinds(r.events, 'resolve')).toHaveLength(1);
  });

  it.each<[string, CardSpec[], boolean, boolean, Seat]>([
    ['skipWhenNothingToDo passes a stop with an empty hand', [], true, true, 0],
    ['but not with a spell it could cast', [blank('Blank Trick')], true, true, 1],
    ['it passes when that spell cannot be paid for', [blank('Blank Trick')], true, false, 0],
    ['and with the option off the stop always holds', [], false, true, 1],
  ])('%s', (_name, hand, skip, canPay, holder) => {
    const t = defaults({ hands: [[], hand], turn: { step: 'main2', active: 1, priority: 0 } });
    (t.sc.state.players[1] as GameState['players'][number]).stops = { ...defaultStops(), own: ['end'], skipWhenNothingToDo: skip };
    script.canPay = canPay;
    t.d.pass(0);
    // Seat 1 stops in its own end step, unless it opted in and has nothing to do; then seat 0's stop there is next.
    expect(t.sc.state.turn).toMatchObject({ step: 'end', active: 1, priority: holder });
  });
});

describe('the loop guard (CR 104.4b, 733.4; docs 2.1)', () => {
  const endless = (): void => {
    script.putTriggers = (s, lib) => {
      fakeZones.createStackAbility(s, lib, { kind: 'triggered', controller: s.turn.active, source: null, ability: null, abilityIndex: null, text: 'Again.', confidence: 'understood', bindings: {} });
      return true;
    };
  };

  it('stops an endless chain of triggers after ' + MAX_ROUNDS + ' rounds and asks the active player', () => {
    const t = table({ players: 3, turn: { active: 1 } });
    endless();
    const r = t.d.pass(1);
    expect(kinds(r.events, 'loop')).toHaveLength(1);
    const prompt = t.sc.state.pending?.prompts[0];
    expect(prompt).toMatchObject({ seat: 1, body: { k: 'resolveByHand', obj: null, text: LOOP_TEXT }, default: { k: 'resolveByHand', done: true } });
    expect(engine.waitingOn(t.sc.state)).toStrictEqual([{ seat: 1, what: 'sorting out a loop' }]);
    expect(t.sc.state.zones.stack.length).toBeGreaterThan(MAX_ROUNDS - 10);
    expect(t.sc.state.zones.stack.length).toBeLessThanOrEqual(MAX_ROUNDS);

    // Still looping after "Done": it stops again instead of hanging.
    const again = t.d.answerDefault(1);
    expect(kinds(again.events, 'loop')).toHaveLength(1);
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('resolveByHand');

    // Once the loop is broken, Done lets the game carry on where it was.
    script.putTriggers = null;
    t.d.answerDefault(1);
    expect(t.sc.state.pending).toBeNull();
    expect(t.sc.state.turn).toMatchObject({ step: 'main1', priority: 2, passes: [1] });
  });

  it('stops a loop that changes nothing as soon as a state repeats', () => {
    const t = table();
    let calls = 0;
    script.sba = () => {
      calls += 1;
      return true;
    };
    const r = t.d.pass(0);
    expect(kinds(r.events, 'loop')).toHaveLength(1);
    expect(calls).toBeLessThan(HASH_AFTER_ROUNDS + 5);
    expect(t.sc.state.pending?.prompts[0]).toMatchObject({ seat: 0, body: { k: 'resolveByHand', obj: null } });
    script.sba = null;
    t.d.answerDefault(0);
    expect(t.sc.state.turn.priority).toBe(1);
  });

  it('asks the next player when the active player has left', () => {
    const t = table({ players: 3 });
    out(t.sc.state, 0);
    t.sc.state.turn.priority = 1;
    endless();
    t.d.pass(1);
    expect(t.sc.state.pending?.prompts[0]?.seat).toBe(1);
  });

  it('does not trip on a long quiet game: everybody passing for many turns', () => {
    const filler = Array.from({ length: 30 }, (_, i) => creature('Filler ' + i, '{1}', 1, 1));
    const t = table({ players: 4, libraries: [filler, filler, filler, filler] }, false);
    for (const p of t.sc.state.players) p.maxHandSize = null;
    const start = t.sc.state.turn.number;
    const events = t.d.run((s) => s.turn.number >= start + 20);
    expect(t.sc.state.turn.number).toBe(start + 20);
    expect(kinds(events, 'loop')).toHaveLength(0);
    expectInvariants(t.sc.state, t.sc.lib);
  });

  it('advance on a state that waits for an answer does nothing', () => {
    const t = table();
    endless();
    t.d.pass(0);
    const before = JSON.stringify(t.sc.state);
    advance(t.sc.state, t.sc.lib);
    expect(JSON.stringify(t.sc.state)).toBe(before);
  });
});

describe('tasks', () => {
  it('a task no module owns is a bug: the action is refused and nothing changes', () => {
    const t = table();
    t.sc.state.agenda.push(task({ k: 'custom', module: 'nowhere', name: 'x' }));
    const before = JSON.stringify(t.sc.state);
    expect(t.d.refuse(0, { t: 'fix', op: { op: 'tap', obj: 'none', tapped: true } })).toMatch(/could not be applied.*no module runs the task custom of nowhere/);
    expect(JSON.stringify(t.sc.state)).toBe(before);
  });
});
