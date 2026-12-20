// The public API: newGame, apply, legalActions, defaultAnswer, waitingOn (docs 2.1), with the neighbours' modules faked (testing/fakesB.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openPrompts } from './agenda.js';
import { validateAnswer } from './answers.js';
import { checkAnswer } from './casting.js';
import { clone, hashState } from './clone.js';
import type { GameSetup } from './contracts.js';
import * as engine from './engine.js';
import type { Action } from './actions.js';
import { defKey, type CardLibrary } from './library.js';
import { seedFrom } from './rng.js';
import { removeFromStack } from './stack.js';
import type { GameState, Seat } from './state.js';
import { defaultStops, zoneList } from './state.js';
import { driver, everyoneStopsEverywhere, resetFakes, script, wire, type Table } from './testing/fakesB.js';
import {
  basic, commander, creature, expectInvariants, instant, libraryOf, scenario, sorcery, type CardSpec, type ScenarioOptions,
} from './testing/scenario.js';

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

const bear = creature('Test Bear', '{1}{G}', 2, 2);
const trick = instant('Odd Trick', '{U}');
const fillers = Array.from({ length: 6 }, (_, i) => creature('Filler ' + i, '{1}', 1, 1));

function table(opts: ScenarioOptions = {}) {
  const sc = scenario(opts);
  everyoneStopsEverywhere(sc.state);
  return { sc, d: driver(engine, sc) };
}

/** Decks of invented cards: a commander, some lands, creatures and spells for each seat. */
function decks(players: number, size = 40): { lib: CardLibrary; setup: GameSetup } {
  const bySeat: CardSpec[][] = Array.from({ length: players }, (_, seat) => [
    commander('Chief of Seat ' + seat, '{2}{G}', 3, 3),
    ...Array.from({ length: size }, (_, i): CardSpec =>
      i % 3 === 0 ? basic('Forest', 'Forest ' + i) : i % 3 === 1 ? creature('Critter ' + i, '{1}{G}', 2, 2) : i % 2 === 0 ? instant('Trick ' + i, '{G}') : sorcery('Rite ' + i, '{1}{G}')),
  ]);
  return {
    lib: libraryOf(bySeat),
    setup: {
      decks: bySeat.map((cards, seat) => ({
        commanders: cards.filter((c) => c.commander).map((c) => defKey(seat, c.card.name)),
        cards: cards.filter((c) => !c.commander).map((c) => defKey(seat, c.card.name)),
      })),
      settings: {},
      startingPlayer: null,
    },
  };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** Every open prompt has a default its checker accepts (docs 2.4, 7). */
function expectLegalDefaults(t: Table): void {
  for (const p of openPrompts(t.state)) {
    const bad = validateAnswer(t.state, t.lib, p, p.default);
    // The one exception by contract: a payment nobody can make, where cancel is the default way on.
    if (!(p.body.k === 'pay' && script.payMode === 'unpayable')) expect(bad, p.body.k + ' default').toBeNull();
  }
}

/**
 * A simple deterministic player: with priority in a main phase it plays a land and casts what
 * it is offered (answering every prompt with the default), otherwise it takes the default.
 */
function playOn(t: Table, until: (s: GameState) => boolean, max = 4000): number {
  let n = 0;
  for (; n < max && !until(t.state); n++) {
    const waiting = engine.waitingOn(t.state)[0];
    if (!waiting) break;
    expectLegalDefaults(t);
    const hints = openPrompts(t.state, waiting.seat).length > 0 ? [] : engine.legalActions(t.state, t.lib, waiting.seat);
    const pick = hints.find((h) => h.action.t === 'playLand') ?? hints.find((h) => h.action.t === 'cast');
    const action = pick?.action ?? engine.defaultAnswer(t.state, t.lib, waiting.seat);
    if (!action) throw new Error('no default for seat ' + waiting.seat);
    const frozen = deepFreeze(t.state);
    const r = engine.apply(frozen, t.lib, waiting.seat, action, frozen.v);
    if (!r.ok) throw new Error(action.t + ' by seat ' + waiting.seat + ' was refused: ' + r.reason);
    expect(r.state.v).toBe(frozen.v + 1);
    expectInvariants(r.state, t.lib);
    t.state = r.state;
  }
  return n;
}

describe('newGame (CR 103)', () => {
  it.each([2, 3, 4])('%i players: sets the table and waits for the first mulligan decision', (players) => {
    const { lib, setup } = decks(players);
    const state = engine.newGame(lib, setup, seedFrom([players]));
    expectInvariants(state, lib);
    expect(state).toMatchObject({ v: 0, seats: players, stage: 'mulligan', casting: null });
    expect(state.settings).toMatchObject({ startingLife: 40, skipFirstDraw: players === 2, freeFirstMulligan: players > 2 });
    expect(state.zones.command).toHaveLength(players);
    for (let seat = 0; seat < players; seat++) {
      expect(zoneList(state, 'hand', seat)).toHaveLength(7);
      expect(zoneList(state, 'library', seat)).toHaveLength(33);
    }
    // In turn order from the starting player.
    expect(engine.waitingOn(state)).toStrictEqual([{ seat: state.turn.startingPlayer, what: 'deciding whether to mulligan' }]);
    expect(engine.defaultAnswer(state, lib, state.turn.startingPlayer)).toMatchObject({ t: 'answer', answer: { k: 'mulligan', keep: true } });
    expect(engine.defaultAnswer(state, lib, (state.turn.startingPlayer + 1) % players)).toBeNull();
  });

  it('takes the settings and the starting player it is given, and does not keep the seed object', () => {
    const { lib, setup } = decks(3);
    const seed = seedFrom([5]);
    const state = engine.newGame(lib, { ...setup, startingPlayer: 2, settings: { startingLife: 30, startingHandSize: 5 } }, seed);
    expect(state.turn.startingPlayer).toBe(2);
    expect(state.players.map((p) => p.life)).toStrictEqual([30, 30, 30]);
    expect(zoneList(state, 'hand', 0)).toHaveLength(5);
    expect(seed).toStrictEqual(seedFrom([5]));
  });

  it('refuses a table of one or of five', () => {
    const { lib, setup } = decks(2);
    expect(() => engine.newGame(lib, { ...setup, decks: setup.decks.slice(0, 1) }, seedFrom([1]))).toThrow(/2 to 4 players/);
    expect(() => engine.newGame(lib, { ...setup, decks: [...setup.decks, ...setup.decks, ...setup.decks] }, seedFrom([1]))).toThrow(/2 to 4 players/);
  });

  it('after the mulligans the starting player is in the first main phase of turn 1; the mulligan was final', () => {
    const { lib, setup } = decks(4);
    const t: Table = { state: engine.newGame(lib, { ...setup, startingPlayer: 3 }, seedFrom([11])), lib };
    const d = driver(engine, t);
    const finals: boolean[] = [];
    for (const seat of [3, 0, 1, 2]) {
      expect(engine.waitingOn(t.state)[0]?.seat).toBe(seat);
      finals.push(d.answerDefault(seat).final);
    }
    // The fake announces the mulligans when the last player has decided.
    expect(finals).toStrictEqual([false, false, false, true]);
    expect(t.state).toMatchObject({ stage: 'playing', turn: { number: 1, active: 3, step: 'main1', priority: 3 } });
    // Four players: nobody skips the first draw (CR 103.8c).
    expect(zoneList(t.state, 'hand', 3)).toHaveLength(8);
  });
});

describe('apply: who may do what, and when (docs 2.1)', () => {
  it('refuses a stale version and leaves the state alone', () => {
    const t = table();
    const before = JSON.stringify(t.sc.state);
    for (const v of [t.sc.state.v - 1, t.sc.state.v + 1, Number.NaN]) {
      const r = engine.apply(t.sc.state, t.sc.lib, 0, { t: 'pass' }, v);
      expect(r).toStrictEqual({ ok: false, reason: 'The table changed before that arrived. Look again and retry.', fix: null });
    }
    expect(JSON.stringify(t.sc.state)).toBe(before);
    // A click that was made on the old state is refused after any other action.
    const old = t.sc.state.v;
    t.d.pass(0);
    expect(engine.apply(t.sc.state, t.sc.lib, 1, { t: 'pass' }, old).ok).toBe(false);
    expect(engine.apply(t.sc.state, t.sc.lib, 1, { t: 'pass' }, old + 1).ok).toBe(true);
  });

  it.each<[string, Seat, unknown, string]>([
    ['a seat that does not exist', 5, { t: 'pass' }, 'There is no such seat.'],
    ['a negative seat', -1, { t: 'pass' }, 'There is no such seat.'],
    ['half a seat', 0.5, { t: 'pass' }, 'There is no such seat.'],
    ['no action', 0, null, 'That is not an action.'],
    ['an action of no known kind', 0, { t: 'dance' }, 'That is not an action.'],
    ['passing without priority', 1, { t: 'pass' }, 'You do not have priority.'],
    ['a mana ability without priority', 1, { t: 'manaAbility', obj: 'x', ability: 0, choice: null }, 'You do not have priority.'],
    ['cancelling nothing', 0, { t: 'cancel' }, 'You are not casting or activating anything.'],
    ['answering a question nobody asked', 0, { t: 'answer', prompt: 'p0', answer: { k: 'yesNo', yes: true } }, 'That question is no longer open.'],
    ['stop settings of the wrong shape', 0, { t: 'setStops', stops: { own: ['main1'] } }, 'Those are not stop settings.'],
    ['stops in a step that does not exist', 0, { t: 'setStops', stops: { ...defaultStops(), own: ['teatime'] } }, 'Those are not stop settings.'],
    ['a malformed "pass until"', 0, { t: 'setStops', stops: { ...defaultStops(), passUntil: { k: 'endOfTurn', turn: -1 } } }, 'Those are not stop settings.'],
  ])('refuses %s', (_name, seat, action, reason) => {
    const t = table({ battlefield: [[basic('Forest')], []] });
    const before = JSON.stringify(t.sc.state);
    const r = engine.apply(t.sc.state, t.sc.lib, seat, action as Action, t.sc.state.v);
    expect(r).toMatchObject({ ok: false, reason });
    expect(JSON.stringify(t.sc.state)).toBe(before);
  });

  it('refuses an answer of the wrong shape, and one the checker rejects', () => {
    const t = table({ hands: [Array.from({ length: 9 }, (_, i) => creature('Filler ' + i, '{1}', 1, 1)), []], turn: { step: 'end' } });
    t.d.pass(0);
    t.d.pass(1);
    const prompt = t.sc.state.pending!.prompts[0]!;
    expect(t.d.refuse(0, { t: 'answer', prompt: prompt.id, answer: { k: 'yesNo', yes: true } })).toBe('That is not an answer to this question.');
    expect(t.d.refuse(0, { t: 'answer', prompt: prompt.id, answer: { k: 'chooseObjects', objs: 'all' } as never })).toBe('That is not an answer to this question.');
    expect(t.d.refuse(0, { t: 'answer', prompt: prompt.id, answer: { k: 'chooseObjects', objs: [] } })).toMatch(/Choose 2/);
    expect(t.d.refuse(0, { t: 'pass' })).toBe('The game is waiting for a decision first.');
  });

  it('a mana ability works with priority and adds to the pool at once (CR 605.3)', () => {
    const t = table({ battlefield: [[basic('Forest')], [basic('Island')]] });
    const r = t.d.act(0, { t: 'manaAbility', obj: t.sc.id('Forest'), ability: 0, choice: null });
    expect(r.events.map((ev) => ev.e.k)).toStrictEqual(['tap', 'mana']);
    expect(t.sc.state.players[0]?.pool.map((m) => m.type)).toStrictEqual(['G']);
    // It is not passing, and it does not move priority.
    expect(t.sc.state.turn).toMatchObject({ priority: 0, passes: [] });
    expect(t.d.refuse(0, { t: 'manaAbility', obj: t.sc.id('Forest'), ability: 0, choice: null })).toBe('Forest is already tapped.');
  });

  it('setStops is for anyone at any time, and only changes that player', () => {
    const t = table({ players: 3 });
    const stops = { ...defaultStops(), own: [], whenAttacked: false };
    const r = t.d.act(2, { t: 'setStops', stops });
    expect(t.sc.state.players[2]?.stops).toStrictEqual(stops);
    expect(t.sc.state.players[1]?.stops).not.toStrictEqual(stops);
    expect(r).toMatchObject({ events: [], final: false });
    expect(t.sc.state.turn.priority).toBe(0);
  });

  it('conceding is for anyone at any time; the last player left wins and the game stops', () => {
    const t = table({ players: 3 });
    t.d.act(2, { t: 'concede' });
    expect(t.sc.state.players[2]).toMatchObject({ status: 'left', lossReason: 'conceded' });
    expect(t.d.refuse(2, { t: 'pass' })).toBe('You are no longer in the game.');
    expect(t.d.refuse(2, { t: 'concede' })).toBe('You are no longer in the game.');
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 2)).toBeNull();
    const r = t.d.act(0, { t: 'concede' });
    expect(t.sc.state).toMatchObject({ stage: 'over', result: { winners: [1], draw: false } });
    expect(r.events.map((ev) => ev.e.k)).toStrictEqual(['left', 'gameOver']);
    expect(engine.waitingOn(t.sc.state)).toStrictEqual([]);
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 1)).toBeNull();
    expect(engine.legalActions(t.sc.state, t.sc.lib, 1)).toStrictEqual([]);
    expect(t.d.refuse(1, { t: 'pass' })).toBe('The game is over.');
    // A finished game can still be corrected.
    t.d.act(1, { t: 'fix', op: { op: 'life', seat: 1, set: 12 } });
    expect(t.sc.state.players[1]?.life).toBe(12);
  });

  it('a fix is for anyone at any time, also while a prompt waits', () => {
    const t = table({ hands: [[trick], []] });
    t.d.act(0, { t: 'cast', obj: t.sc.id('Odd Trick'), face: 'front' });
    t.d.pass(0);
    t.d.pass(1);
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('resolveByHand');
    const r = t.d.act(1, { t: 'fix', op: { op: 'addMana', seat: 1, mana: ['R'] } });
    expect(r.events.map((ev) => ev.e.k)).toStrictEqual(['fix']);
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('resolveByHand');
  });
});

describe('apply: the state passed in is never changed', () => {
  it('a bug in a task refuses the action and leaves the state untouched', () => {
    const t = table({ hands: [[bear], []] });
    const before = JSON.stringify(t.sc.state);
    const hash = hashState(t.sc.state);
    script.sba = () => {
      throw new Error('boom');
    };
    for (const action of [{ t: 'pass' }, { t: 'cast', obj: t.sc.id('Test Bear'), face: 'front' }, { t: 'fix', op: { op: 'life', seat: 0, set: 1 } }] as Action[]) {
      const r = engine.apply(deepFreeze(clone(t.sc.state)), t.sc.lib, 0, action, t.sc.state.v);
      expect(r).toStrictEqual({ ok: false, reason: 'That action could not be applied (boom).', fix: null });
    }
    expect(JSON.stringify(t.sc.state)).toBe(before);
    expect(hashState(t.sc.state)).toBe(hash);
    // Nothing of the failed attempts is left: the same action works once the bug is gone.
    script.sba = null;
    t.d.act(0, { t: 'cast', obj: t.sc.id('Test Bear'), face: 'front' });
    expect(t.sc.state.v).toBe(1);
  });

  it('a bug late in a task, after it already changed the draft, leaves no trace either', () => {
    const t = table({ hands: [[bear], []], battlefield: [[basic('Forest')], []] });
    script.putTriggers = (s) => {
      (s.players[0] as GameState['players'][number]).life = 1;
      s.zones.battlefield.length = 0;
      throw new Error('late');
    };
    const before = JSON.stringify(t.sc.state);
    expect(t.d.refuse(0, { t: 'pass' })).toBe('That action could not be applied (late).');
    expect(JSON.stringify(t.sc.state)).toBe(before);
    expectInvariants(t.sc.state, t.sc.lib);
  });

  it('accepted and refused actions alike work on a deeply frozen state', () => {
    const { lib, setup } = decks(4);
    const t: Table = { state: engine.newGame(lib, setup, seedFrom([3])), lib };
    const n = playOn(t, (s) => s.turn.number >= 6);
    expect(n).toBeGreaterThan(50);
    expect(t.state.turn.number).toBe(6);
    const frozen = deepFreeze(t.state);
    expect(engine.apply(frozen, lib, 0, { t: 'cast', obj: 'nothing', face: 'front' }, frozen.v).ok).toBe(false);
  });
});

describe('apply: final (it cannot be undone)', () => {
  it.each<[string, ScenarioOptions, Seat[], boolean]>([
    ['a pass that ends a step', {}, [0, 1], false],
    ['a pass that moves into the draw step', { libraries: [[bear], [bear]], turn: { step: 'upkeep' } }, [0, 1], true],
    ['a pass into the draw step of an empty library still tried to draw', { turn: { step: 'upkeep' } }, [0, 1], true],
  ])('%s: %j', (_name, opts, passes, final) => {
    const t = table(opts);
    let last = false;
    for (const seat of passes) last = t.d.pass(seat).final;
    expect(last).toBe(final);
  });

  it.each<[string, Action, boolean]>([
    ['a fix that draws', { t: 'fix', op: { op: 'draw', seat: 1, n: 1 } }, true],
    ['a fix that sets life', { t: 'fix', op: { op: 'life', seat: 1, set: 3 } }, false],
    ['playing a land', { t: 'playLand', obj: '', face: 'front' }, false],
    ['changing stops', { t: 'setStops', stops: defaultStops() }, false],
  ])('%s', (_name, action, final) => {
    const t = table({ hands: [[basic('Forest')], []], libraries: [[bear], [bear]] });
    const a = action.t === 'playLand' ? { ...action, obj: t.sc.id('Forest') } : action;
    expect(t.d.act(0, a).final).toBe(final);
  });

  it('a fix that shows hidden cards is refused while a cast could still be cancelled (CR 734.1)', () => {
    script.payMode = 'prompt';
    const t = table({ hands: [[bear], []], libraries: [[trick], [trick]] });
    t.d.act(0, { t: 'cast', obj: t.sc.id('Test Bear'), face: 'front' });
    expect(t.d.refuse(1, { t: 'fix', op: { op: 'draw', seat: 1, n: 1 } })).toBe('Finish or cancel the spell being cast before drawing, shuffling or revealing cards.');
    // Other fixes are fine, and adding mana by hand is how an unread mana source pays.
    t.d.act(0, { t: 'fix', op: { op: 'addMana', seat: 0, mana: ['G', 'G'] } });
    t.d.answerDefault(0);
    t.d.act(1, { t: 'fix', op: { op: 'draw', seat: 1, n: 1 } });
  });
});

describe('determinism and plain JSON', () => {
  const game = (seed: number, players = 4, turns = 5): GameState => {
    const { lib, setup } = decks(players);
    const t: Table = { state: engine.newGame(lib, setup, seedFrom([seed])), lib };
    playOn(t, (s) => s.turn.number >= turns);
    return t.state;
  };

  it('the same seed and actions give the same state hash', () => {
    const a = game(42);
    const b = game(42);
    expect(hashState(a)).toBe(hashState(b));
    expect(a.v).toBeGreaterThan(40);
    // Something happened in it: permanents arrived and spells went to graveyards.
    expect(a.zones.battlefield.length).toBeGreaterThan(4);
    expect(a.zones.graveyard.flat().length).toBeGreaterThan(0);
  });

  it('another seed gives another game', () => {
    expect(hashState(game(42, 4, 2))).not.toBe(hashState(game(43, 4, 2)));
  });

  it.each<[string, (t: ReturnType<typeof table>) => void]>([
    ['in the middle of a cast, at the payment', (t) => { t.d.act(0, { t: 'cast', obj: t.sc.id('Test Bear'), face: 'front' }); }],
    ['in the middle of a cast, with mana already made', (t) => {
      t.d.act(0, { t: 'cast', obj: t.sc.id('Test Bear'), face: 'front' });
      t.d.act(0, { t: 'manaAbility', obj: t.sc.id('Forest'), ability: 0, choice: null });
    }],
    ['while a spell is resolved by hand', (t) => {
      script.payMode = 'auto';
      t.d.act(0, { t: 'cast', obj: t.sc.id('Odd Trick'), face: 'front' });
      t.d.pass(0);
      t.d.pass(1);
    }],
    ['while a discard is asked', (t) => {
      t.sc.state.turn.step = 'end';
      (t.sc.state.players[0] as GameState['players'][number]).maxHandSize = 1;
      t.d.pass(0);
      t.d.pass(1);
    }],
  ])('a JSON round trip %s changes nothing about what follows', (_name, arrange) => {
    script.payMode = 'prompt';
    const t = table({ hands: [[bear, trick], []], battlefield: [[basic('Forest'), basic('Forest', 'Second Forest')], []], libraries: [fillers, fillers] });
    for (const p of t.sc.state.players) p.stops = defaultStops();
    arrange(t);
    expect(t.sc.state.pending).not.toBeNull();
    const copy: Table = { state: JSON.parse(JSON.stringify(t.sc.state)) as GameState, lib: t.sc.lib };
    expect(hashState(copy.state)).toBe(hashState(t.sc.state));
    const original: Table = { state: t.sc.state, lib: t.sc.lib };
    for (const each of [original, copy]) {
      playOn(each, (s) => s.turn.number >= t.sc.state.turn.number + 3);
      expectInvariants(each.state, each.lib);
    }
    expect(original.state.v).toBeGreaterThan(t.sc.state.v + 5);
    expect(hashState(copy.state)).toBe(hashState(original.state));
    // Cancel from the copy restores the same state as cancel from the original.
    if (t.sc.state.casting) {
      const a = engine.apply(t.sc.state, t.sc.lib, 0, { t: 'cancel' }, t.sc.state.v);
      const b = engine.apply(JSON.parse(JSON.stringify(t.sc.state)) as GameState, t.sc.lib, 0, { t: 'cancel' }, t.sc.state.v);
      expect(a.ok && b.ok && hashState(a.state) === hashState(b.state)).toBe(true);
    }
  });
});

describe('whole games on defaults (no stall, every default legal)', () => {
  it.each([2, 3, 4])('%i players: taking every default reaches turn 20', (players) => {
    const { lib, setup } = decks(players);
    const t: Table = { state: engine.newGame(lib, setup, seedFrom([players, 9])), lib };
    const d = driver(engine, t);
    let actions = 0;
    while (t.state.turn.number < 20 && actions < 3000) {
      const waiting = engine.waitingOn(t.state);
      expect(waiting.length).toBeGreaterThan(0);
      expectLegalDefaults(t);
      const seat = waiting[0]!.seat;
      const action = engine.defaultAnswer(t.state, lib, seat);
      expect(action).not.toBeNull();
      d.act(seat, action!);
      actions += 1;
    }
    expect(t.state.turn.number).toBe(20);
    expect(t.state.stage).toBe('playing');
    // Seven cards kept, one drawn a turn, the rest discarded in cleanup.
    for (let seat = 0; seat < players; seat++) expect(zoneList(t.state, 'hand', seat).length).toBeLessThanOrEqual(8);
  });

  it('a game where spells are cast and paid for by prompt keeps every default legal', () => {
    script.payMode = 'prompt';
    const { lib, setup } = decks(3);
    const t: Table = { state: engine.newGame(lib, setup, seedFrom([77])), lib };
    playOn(t, (s) => s.turn.number >= 8);
    expect(t.state.turn.number).toBe(8);
    expect(t.state.zones.battlefield.length).toBeGreaterThan(6);
  });

  it('when nothing can be paid, the defaults cancel every cast and the game still moves', () => {
    script.payMode = 'unpayable';
    const { lib, setup } = decks(2);
    const t: Table = { state: engine.newGame(lib, setup, seedFrom([5])), lib };
    // Cast whatever is offered; the default for the payment is to cancel.
    let cancelled = 0;
    const tried = new Set<number>();
    for (let i = 0; i < 400 && t.state.turn.number < 4; i++) {
      const seat = engine.waitingOn(t.state)[0]!.seat;
      // One attempt a turn.
      const cast = tried.has(t.state.turn.number) ? undefined : engine.legalActions(t.state, lib, seat).find((h) => h.action.t === 'cast');
      if (cast) tried.add(t.state.turn.number);
      const action = cast?.action ?? engine.defaultAnswer(t.state, lib, seat)!;
      if (action.t === 'cancel') cancelled += 1;
      const r = engine.apply(t.state, lib, seat, action, t.state.v);
      if (!r.ok) throw new Error(r.reason);
      expectInvariants(r.state, lib);
      t.state = r.state;
    }
    expect(cancelled).toBeGreaterThan(0);
    expect(t.state.turn.number).toBe(4);
    expect(t.state.zones.stack).toStrictEqual([]);
  });
});

describe('waitingOn and defaultAnswer', () => {
  it('name the player with priority, and the default is to pass', () => {
    const t = table({ players: 3 });
    expect(engine.waitingOn(t.sc.state)).toStrictEqual([{ seat: 0, what: 'has priority' }]);
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 0)).toStrictEqual({ t: 'pass' });
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 1)).toBeNull();
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 2)).toBeNull();
  });

  it('name the player a prompt is for, with its public title, and the default answers it', () => {
    const t = table({ hands: [[trick], []] });
    t.d.act(0, { t: 'cast', obj: t.sc.id('Odd Trick'), face: 'front' });
    t.d.pass(0);
    t.d.pass(1);
    const prompt = t.sc.state.pending!.prompts[0]!;
    expect(engine.waitingOn(t.sc.state)).toStrictEqual([{ seat: 0, what: 'resolving by hand' }]);
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 0)).toStrictEqual({ t: 'answer', prompt: prompt.id, answer: { k: 'resolveByHand', done: true } });
    expect(engine.defaultAnswer(t.sc.state, t.sc.lib, 1)).toBeNull();
  });
});
