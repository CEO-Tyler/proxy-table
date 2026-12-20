// Stand-ins for the modules item B calls but does not own, so that the driver (engine,
// priority, turn, stack, casting) can be tested before its neighbours exist.
//
// DELETE AT INTEGRATION: once the real zones, characteristics, costs, mana, combat, sba,
// triggers, commander, mulligan, multiplayer, answers and fix modules are in, the vi.mock lines
// at the top of item B's tests go away and so does this file (keep driver() if it is useful).
//
// Each fake is the simplest thing that honours the return shapes of contracts.ts; what each
// one assumes about the real module is written on it. A test steers them through "script".
// Nothing here imports a module of item B: the tests hand over the two functions needed
// (wire), because a mock factory that imported them would load the real modules in a circle.
//
//   vi.mock('./zones.js', async () => (await import('./testing/fakesB.js')).zones);
import type { CostSymbol, ManaChoice } from '@proxytable/shared';
import type { Action } from '../actions.js';
import { ask, dropPending, makePrompt, pushTask, takeAnswer, takeAnswers } from '../agenda.js';
import { clone } from '../clone.js';
import type {
  AnswerChecker, AnswersModule, ApplyResult, CharacteristicsModule, CombatModule, CommanderModule, CostsModule, EngineModule, FixModule,
  ManaModule, MulliganModule, MultiplayerModule, Refusal, SbaModule, StackModule, TriggersModule, ZonesModule,
} from '../contracts.js';
import { emit } from '../events.js';
import type { GameEvent } from '../events.js';
import type { KeywordId } from '../ir.js';
import { BASIC_LAND_MANA, tapForMana } from '../ir.js';
import type { CardLibrary } from '../library.js';
import { getDef, manaValueOf, printedValues } from '../library.js';
import { isAnswerShape } from '../prompts.js';
import { newCardKey, newObjId, nextInt, shuffle } from '../rng.js';
import type { Derived, DerivedAbility, GameState, ManaType, ObjId, Seat, StopPrefs, Target } from '../state.js';
import {
  countersOn, defaultStops, emptyPaid, findObject, getObject, invariants, isPlaying, isSummoningSick, libraryTop, livingSeats, makeMoveRequest,
  makeObject, makeStackData, nextSeat, permanentsOf, stamp, STEPS, task, zoneList,
} from '../state.js';

// ---------------------------------------------------------------------------------------------
// The script: how a test steers the fakes
// ---------------------------------------------------------------------------------------------

export interface FakeScript {
  /**
   * costs.runTask: 'auto' pays without asking; 'prompt' asks one 'pay' prompt (default: pay
   * from the pool) and then spends the whole pool; 'unpayable' asks the same prompt but refuses
   * every answer, as the real module does when no payment exists.
   */
  payMode: 'auto' | 'prompt' | 'unpayable';
  /** What costs.canPay answers. */
  canPay: boolean;
  /** What combat.needsFirstStrikeStep answers. */
  firstStrike: boolean;
  /** The attackers combat's 'declareAttackers' task declares (no prompt); null: none. */
  attacks: ((state: GameState) => { id: ObjId; target: Target }[]) | null;
  /** sba.performSBAs; null: nothing ever applies. */
  sba: ((state: GameState, lib: CardLibrary) => boolean) | null;
  /** triggers.putPendingTriggers; null: puts state.pendingTriggers on the stack in order. */
  putTriggers: ((state: GameState, lib: CardLibrary) => boolean) | null;
  /** Calls the fakes received, for tests that check order: 'declareBlockers:1,2', 'combatDamage:first', 'emptyPools'. */
  log: string[];
  /** casting.checkAnswer and stack.removeFromStack, handed over by the test (see wire). */
  checkTargets: AnswerChecker | null;
  removeFromStack: StackModule['removeFromStack'] | null;
}

export const script: FakeScript = {
  payMode: 'auto', canPay: true, firstStrike: false, attacks: null, sba: null, putTriggers: null, log: [],
  checkTargets: null, removeFromStack: null,
};

/** Back to the defaults; call it in beforeEach. */
export function resetFakes(): void {
  Object.assign(script, {
    payMode: 'auto', canPay: true, firstStrike: false, attacks: null, sba: null, putTriggers: null, log: [],
    checkTargets: null, removeFromStack: null,
  } satisfies FakeScript);
}

/** Gives the fakes the two real functions of item B they call back into. */
export function wire(real: { checkTargets: AnswerChecker; removeFromStack: StackModule['removeFromStack'] }): void {
  script.checkTargets = real.checkTargets;
  script.removeFromStack = real.removeFromStack;
}

const no = (reason: string): Refusal => ({ ok: false, reason, fix: null });

// ---------------------------------------------------------------------------------------------
// characteristics (item F)
// ---------------------------------------------------------------------------------------------

/**
 * ASSUMES of the real chars(): printed values of the face that is up; a land gets the mana
 * ability of each basic land type it has, after the printed abilities (CR 305.6); power and
 * toughness include +1/+1 and -1/-1 counters; an 'ability' object on the stack has no types
 * and no abilities and does not throw. The fake applies no other layer.
 */
export const characteristics: CharacteristicsModule = {
  chars(state, lib, id) {
    const obj = getObject(state, id);
    const v = printedValues(state, lib, obj);
    const abilities: DerivedAbility[] = (v?.abilities ?? []).map((ir, index) => ({ ir, origin: { k: 'printed', index } }));
    if (v?.types.includes('land')) {
      for (const subtype of v.subtypes) {
        const color = BASIC_LAND_MANA[subtype];
        if (color) abilities.push({ ir: tapForMana(color), origin: { k: 'intrinsic', subtype } });
      }
    }
    const bonus = countersOn(obj, '+1/+1') - countersOn(obj, '-1/-1');
    const keywords: KeywordId[] = [];
    for (const a of abilities) if (a.ir.kind === 'keyword' && !keywords.includes(a.ir.kw)) keywords.push(a.ir.kw);
    const card = obj.card === null ? null : state.cards[obj.card] ?? null;
    const d: Derived = {
      id, kind: obj.kind, card: obj.card, def: card?.def ?? obj.tokenDef?.def ?? null, face: obj.face, zone: obj.zone,
      owner: obj.owner, controller: obj.controller, commander: card?.commander === true,
      name: v?.name ?? obj.stack?.text ?? '', manaCost: v ? [...v.manaCost] : [], manaValue: v ? manaValueOf(v.manaCost) : 0,
      colors: v ? [...v.colors] : [], supertypes: v ? [...v.supertypes] : [], types: v ? [...v.types] : [], subtypes: v ? [...v.subtypes] : [],
      power: v?.power ? v.power.n + bonus : null, toughness: v?.toughness ? v.toughness.n + bonus : null,
      basePower: v?.power ? v.power.n : null, baseToughness: v?.toughness ? v.toughness.n : null,
      loyalty: obj.zone === 'battlefield' && v?.loyalty ? countersOn(obj, 'loyalty') : v?.loyalty?.n ?? null,
      abilities, keywords, tapped: obj.status.tapped, faceDown: obj.status.faceDown, counters: { ...obj.counters },
      damage: obj.damage, attachedTo: obj.attachedTo, partial: false,
    };
    return clone(d);
  },
  allChars(state, lib, zone = 'battlefield') {
    const ids = zone === 'library' || zone === 'hand' || zone === 'graveyard' ? state.zones[zone].flat() : state.zones[zone];
    return ids.map((id) => characteristics.chars(state, lib, id));
  },
};

// ---------------------------------------------------------------------------------------------
// zones (item A)
// ---------------------------------------------------------------------------------------------

/**
 * ASSUMES of the real moveObject(): a move to the stack, the battlefield or a graveyard is
 * never 'deferred'; the result's obj is the new object's id, already in the destination zone
 * (on top of the stack: last); a card keeps its face and copy values; an object moved to the
 * stack has stack === null until casting.ts fills it; an 'ability' moved anywhere ceases to
 * exist (obj: null); a battlefield arrival takes request.controller and the current turn as
 * controlSinceTurn. The fake never asks the commander question and never returns 'deferred'.
 */
export const zones: ZonesModule = {
  moveObject(state, lib, req) {
    const old = findObject(state, req.obj);
    if (!old) return { k: 'gone' };
    const lki = characteristics.chars(state, lib, old.id);
    const from = old.zone;
    const list = zoneList(state, from, old.owner);
    list.splice(list.indexOf(old.id), 1);
    delete state.objects[old.id];
    combat.removeFromCombat(state, old.id);
    for (const other of Object.values(state.objects)) {
      if (other.attachedTo !== null && 'obj' in other.attachedTo && other.attachedTo.obj === old.id) other.attachedTo = null;
    }
    const card = old.card === null ? null : state.cards[old.card] ?? null;
    const hidden = (zone: string): boolean => zone === 'library' || zone === 'hand';
    const vis = hidden(from) && hidden(req.to) ? [old.owner] : 'public';
    const ceases = old.kind === 'ability' || old.kind === 'spellCopy' || (old.kind === 'token' && req.to !== 'battlefield') || !isPlaying(state, old.owner);
    if (ceases) {
      if (card) card.obj = null;
      emit(state, vis, { k: 'zone', from, to: req.to, old: old.id, new: null, card: old.card, seat: old.owner, cause: req.cause, lki });
      return { k: 'moved', old: old.id, obj: null, to: req.to };
    }
    const onBattlefield = req.to === 'battlefield';
    const obj = makeObject({
      id: newObjId(state), kind: old.kind, owner: old.owner, zone: req.to, timestamp: stamp(state), card: old.card, tokenDef: old.tokenDef,
      controller: onBattlefield ? req.controller ?? old.owner : old.owner, controlSinceTurn: state.turn.number,
    });
    obj.face = old.face;
    obj.copyOf = old.copyOf;
    if (onBattlefield) {
      obj.status.tapped = req.tapped;
      obj.status.faceDown = req.faceDown;
      obj.counters = { ...req.counters };
      obj.attachedTo = req.attachTo;
    }
    if (req.to === 'command' && card?.commander) obj.revealedTo = 'all';
    state.objects[obj.id] = obj;
    if (card) card.obj = obj.id;
    const dest = zoneList(state, req.to, old.owner);
    if (req.to === 'library' && req.pos !== 'top') dest.splice(req.pos === 'bottom' ? 0 : Math.max(0, dest.length - req.pos), 0, obj.id);
    else dest.push(obj.id);
    emit(state, vis, { k: 'zone', from, to: req.to, old: old.id, new: obj.id, card: old.card, seat: old.owner, cause: req.cause, lki });
    return { k: 'moved', old: old.id, obj: obj.id, to: req.to };
  },
  moveObjects(state, lib, requests) {
    return requests.map((req) => zones.moveObject(state, lib, req));
  },
  createToken(state, _lib, def, controller, opts) {
    const ids: ObjId[] = [];
    for (let i = 0; i < opts.n; i++) {
      const obj = makeObject({
        id: newObjId(state), kind: 'token', owner: controller, zone: 'battlefield', timestamp: stamp(state), tokenDef: clone(def),
        controlSinceTurn: state.turn.number,
      });
      obj.status.tapped = opts.tapped;
      state.objects[obj.id] = obj;
      state.zones.battlefield.push(obj.id);
      emit(state, 'public', { k: 'created', obj: obj.id, zone: 'battlefield', controller });
      ids.push(obj.id);
    }
    return ids;
  },
  /** ASSUMES of the real one: the new ability is the last element of zones.stack, controlled by init.controller, with sourceLki filled when the source exists. */
  createStackAbility(state, lib, init) {
    const obj = makeObject({ id: newObjId(state), kind: 'ability', owner: init.controller, zone: 'stack', timestamp: stamp(state) });
    obj.stack = makeStackData({
      kind: init.kind, text: init.text, confidence: init.confidence, source: init.source,
      sourceLki: init.source !== null && findObject(state, init.source) ? characteristics.chars(state, lib, init.source) : null,
      ability: init.ability === null ? null : clone(init.ability), abilityIndex: init.abilityIndex, bindings: clone(init.bindings),
    });
    state.objects[obj.id] = obj;
    state.zones.stack.push(obj.id);
    return obj.id;
  },
  /** ASSUMES of the real one: one public 'draw' event per call, which is what makes the action final. */
  draw(state, lib, seat, n) {
    const ids: ObjId[] = [];
    for (let i = 0; i < n; i++) {
      const top = libraryTop(state, seat);
      if (!top) {
        (state.players[seat] as GameState['players'][number]).drewFromEmpty = true;
        continue;
      }
      const moved = zones.moveObject(state, lib, makeMoveRequest(top.id, 'hand', 'draw', { commanderChoiceMade: true }));
      if (moved.k === 'moved' && moved.obj !== null) ids.push(moved.obj);
    }
    emit(state, 'public', { k: 'draw', seat, n });
    return ids;
  },
  shuffleLibrary(state, _lib, seat) {
    shuffle(state, zoneList(state, 'library', seat));
    emit(state, 'public', { k: 'shuffle', seat });
  },
  runTask() {
    throw new Error('fake zones never defers a move, so there is no move task to run');
  },
};

// ---------------------------------------------------------------------------------------------
// mana, costs (item C)
// ---------------------------------------------------------------------------------------------

function manaChoices(d: Derived, index: number): ManaType[][] | null {
  const a = d.abilities[index]?.ir;
  if (!a || a.kind !== 'activated' || !a.mana) return null;
  const step = a.effect.steps.find((s) => s.op === 'addMana');
  if (!step || step.op !== 'addMana' || !Array.isArray(step.choices)) return [['C']];
  return (step.choices as ManaChoice[]).map((choice) => [...choice] as ManaType[]);
}

/**
 * ASSUMES of the real mana module: activateManaAbility refuses a tapped or uncontrolled source
 * with a Refusal and otherwise taps it and adds the mana at once; emptyPools empties every
 * pool. The fake knows only "{T}: Add ..." abilities and takes the first choice when given null.
 */
export const mana: ManaModule = {
  activateManaAbility(state, lib, seat, id, index, choice) {
    const obj = findObject(state, id);
    if (!obj || obj.zone !== 'battlefield' || obj.controller !== seat) return no('You do not control that.');
    const d = characteristics.chars(state, lib, id);
    const choices = manaChoices(d, index);
    if (choices === null) return no('That is not a mana ability.');
    if (obj.status.tapped) return no(d.name + ' is already tapped.');
    if (d.types.includes('creature') && isSummoningSick(state, obj) && !d.keywords.includes('haste')) return no(d.name + ' has summoning sickness.');
    const made = choices[choice ?? 0];
    if (!made) return no('That ability cannot make that.');
    obj.status.tapped = true;
    emit(state, 'public', { k: 'tap', obj: id });
    mana.addMana(state, seat, made.map((type) => ({ type, snow: false, source: id, restriction: null })));
    emit(state, 'public', { k: 'mana', seat, source: id, added: [...made] });
    return { ok: true };
  },
  manaSources(state, lib, seat) {
    return permanentsOf(state, seat).filter((o) => !o.status.tapped).flatMap((o) => {
      const d = characteristics.chars(state, lib, o.id);
      return d.abilities.flatMap((_, i) => {
        const produces = manaChoices(d, i);
        return produces === null ? [] : [{ source: o.id, ability: i, produces, costly: false, isLand: d.types.includes('land') }];
      });
    });
  },
  addMana(state, seat, units) {
    (state.players[seat] as GameState['players'][number]).pool.push(...units.map((u) => ({ ...u })));
  },
  emptyPools(state) {
    script.log.push('emptyPools');
    for (const p of state.players) p.pool = [];
  },
};

/**
 * ASSUMES of the real costs module: totalCost of a spell is its mana cost plus the commander
 * tax as generic mana when it was cast from the command zone, of an ability its cost; runTask
 * for 'pay' either pays at once or asks ONE 'pay' prompt whose continuation is the same task
 * (so casting's 'finish' task below it runs only after payment), and leaves the object on the
 * stack with StackData.paid set; it never finishes while the cost is unpaid. The fake checks no
 * mana at all: in 'prompt' mode an accepted answer spends whatever is in the pool.
 */
export const costs: CostsModule = {
  totalCost(state, lib, id) {
    const obj = getObject(state, id);
    const st = obj.stack;
    if (!st) throw new Error('fake totalCost: ' + id + ' is not on the stack');
    if (st.kind !== 'spell') return st.ability?.kind === 'activated' ? clone(st.ability.cost) : { parts: [] };
    const manaCost: CostSymbol[] = [...characteristics.chars(state, lib, id).manaCost];
    const card = obj.card === null ? null : state.cards[obj.card] ?? null;
    const tax = card && st.castFrom === 'command' ? commander.tax(state, card.key) : 0;
    if (tax > 0) manaCost.push({ kind: 'generic', n: tax });
    return { mana: manaCost, parts: [] };
  },
  payCost() {
    return { ok: true, paid: emptyPaid() };
  },
  canPay() {
    return script.canPay;
  },
  runTask(state, _lib, t) {
    const obj = findObject(state, t.obj);
    if (script.payMode !== 'auto' && t.stage === 0) {
      const prompt = makePrompt(state, {
        seat: t.seat, for: t.obj, title: 'paying a cost', body: { k: 'pay', cost: t.cost, plan: null }, default: { k: 'pay', plan: null },
      });
      ask(state, prompt, { ...t, stage: 1 });
      return;
    }
    if (t.stage > 0) takeAnswer(state, 'pay');
    if (!obj?.stack) return;
    const paid = emptyPaid();
    const player = state.players[t.seat] as GameState['players'][number];
    if (script.payMode !== 'auto') paid.mana = player.pool.splice(0);
    obj.stack.paid = paid;
  },
  checkAnswer() {
    return script.payMode === 'unpayable' ? 'You cannot pay that cost.' : null;
  },
};

// ---------------------------------------------------------------------------------------------
// combat (item D)
// ---------------------------------------------------------------------------------------------

/**
 * ASSUMES of the real combat module: the 'declareAttackers' task leaves the declared attackers
 * in turn.combat.attackers (turn.ts creates an empty turn.combat at the beginning of combat
 * and reads the attackers to skip steps, CR 508.8, and to list the defending players);
 * needsFirstStrikeStep is asked once, as the declare blockers step ends; the three tasks give
 * nobody priority (turn.ts does, after them). The fake asks no prompts, deals no damage, and
 * declares what script.attacks says.
 */
export const combat: CombatModule = {
  declareAttackers(state) {
    const fight = state.turn.combat;
    if (!fight) throw new Error('fake declareAttackers: no combat');
    const attacks = script.attacks ? script.attacks(state) : [];
    fight.attackers = attacks.map((a) => ({ id: a.id, target: a.target, blockedBy: [], blocked: false }));
    fight.attackersDeclared = true;
    for (const a of attacks) emit(state, 'public', { k: 'attack', obj: a.id, target: a.target });
    script.log.push('declareAttackers:' + attacks.length);
  },
  declareBlockers(state, _lib, t) {
    if (state.turn.combat) state.turn.combat.blockersDeclared = true;
    script.log.push('declareBlockers:' + t.defenders.join(','));
  },
  dealCombatDamage(_state, _lib, t) {
    script.log.push('combatDamage:' + (t.firstStrike ? 'first' : 'regular'));
  },
  attackOptions: () => [],
  blockOptions: () => [],
  needsFirstStrikeStep: () => script.firstStrike,
  removeFromCombat(state, id) {
    const fight = state.turn.combat;
    if (!fight) return;
    fight.attackers = fight.attackers.filter((a) => a.id !== id);
    fight.blockers = fight.blockers.filter((b) => b.id !== id);
    for (const a of fight.attackers) a.blockedBy = a.blockedBy.filter((b) => b !== id);
    for (const b of fight.blockers) b.blocking = b.blocking.filter((a) => a !== id);
  },
  runTask(state, lib, t) {
    if (t.k === 'declareAttackers') combat.declareAttackers(state, lib, t);
    else if (t.k === 'declareBlockers') combat.declareBlockers(state, lib, t);
    else combat.dealCombatDamage(state, lib, t);
  },
  checkAnswer: () => null,
};

// ---------------------------------------------------------------------------------------------
// sba, triggers, commander, mulligan, multiplayer (item E)
// ---------------------------------------------------------------------------------------------

/** ASSUMES of the real one: false means the state is stable; true means "call me again" (after any task or prompt it queued). */
export const sba: SbaModule = {
  performSBAs: (state, lib) => (script.sba ? script.sba(state, lib) : false),
  runTask() { /* the fake queues no choices */ },
};

/**
 * ASSUMES of the real triggers module: collect only fills state.pendingTriggers and moves the
 * cursor; putPendingTriggers returns true exactly when it put something on the stack or asked,
 * and false with nothing waiting. The fake's collect finds nothing: a test pushes
 * PendingTriggers itself, or scripts putTriggers.
 */
export const triggers: TriggersModule = {
  collect(state) {
    state.triggerCursor = state.eventSeq;
    return 0;
  },
  putPendingTriggers(state, lib) {
    if (script.putTriggers) return script.putTriggers(state, lib);
    const waiting = state.pendingTriggers.splice(0);
    for (const t of waiting) {
      const id = zones.createStackAbility(state, lib, {
        kind: 'triggered', controller: t.controller, source: t.source, ability: t.ability, abilityIndex: t.abilityIndex,
        text: t.text, confidence: t.confidence, bindings: t.bindings,
      });
      emit(state, 'public', { k: 'trigger', obj: id, controller: t.controller });
    }
    return waiting.length > 0;
  },
  runTask() { /* the fake never asks for an order */ },
};

/**
 * ASSUMES of the real commander.setup: after it every card of every deck is an object
 * (commanders in the command zone, the rest in libraries), opening hands are drawn,
 * turn.startingPlayer is set, and nothing is queued or asked; tax is twice castsFromCommand.
 */
export const commander: CommanderModule = {
  setup(state, lib, setup) {
    setup.decks.forEach((deck, seat) => {
      const add = (def: string, isCommander: boolean): void => {
        getDef(lib, def);
        const key = newCardKey(state);
        const zone = isCommander ? 'command' : 'library';
        const obj = makeObject({ id: newObjId(state), kind: 'card', owner: seat, zone, timestamp: stamp(state), card: key });
        if (isCommander) obj.revealedTo = 'all';
        state.cards[key] = { key, owner: seat, def, commander: isCommander, castsFromCommand: 0, obj: obj.id };
        state.objects[obj.id] = obj;
        zoneList(state, zone, seat).push(obj.id);
      };
      for (const def of deck.commanders) add(def, true);
      for (const def of deck.cards) add(def, false);
      shuffle(state, zoneList(state, 'library', seat));
    });
    state.turn.startingPlayer = setup.startingPlayer ?? nextInt(state, state.seats);
    for (let seat = 0; seat < state.seats; seat++) zones.draw(state, lib, seat, state.settings.startingHandSize);
  },
  tax: (state, card) => 2 * (state.cards[card]?.castsFromCommand ?? 0),
  identity: () => [],
  checkDeck: () => [],
};

/**
 * ASSUMES of the real mulligan.runTask: it ends by queueing 'beginGame' once everybody has
 * kept, and emits 'mulligan' events (which make the action final). The fake asks every player
 * once, in turn order from the starting player, and everybody keeps whatever they answer.
 */
export const mulligan: MulliganModule = {
  runTask(state, _lib, t) {
    if (t.stage === 0) {
      const order: Seat[] = [];
      for (let i = 0; i < state.seats; i++) {
        const seat = (state.turn.startingPlayer + i) % state.seats;
        if (isPlaying(state, seat)) order.push(seat);
      }
      const prompts = order.map((seat) => makePrompt(state, {
        seat, title: 'deciding whether to mulligan',
        body: { k: 'mulligan', handSize: zoneList(state, 'hand', seat).length, free: state.settings.freeFirstMulligan },
        default: { k: 'mulligan', keep: true },
      }));
      ask(state, prompts, { ...t, stage: 1 });
      return;
    }
    const { prompts } = takeAnswers(state);
    for (const p of prompts) {
      (state.players[p.seat] as GameState['players'][number]).kept = true;
      emit(state, 'public', { k: 'mulligan', seat: p.seat, keep: true, handSize: zoneList(state, 'hand', p.seat).length });
    }
    pushTask(state, task({ k: 'beginGame' }));
  },
  cardsToBottom: () => 0,
  checkAnswer: () => null,
};

/**
 * ASSUMES of the real multiplayer module: after eliminate the player's status is not 'playing',
 * prompts for them are gone (with the task that waited for them), and the game is over when
 * one player is left. The fake leaves the player's objects where they are, and leaves
 * turn.priority alone: priority.advance moves it on from a player who left.
 */
export const multiplayer: MultiplayerModule = {
  eliminate(state, _lib, seat, why) {
    const p = state.players[seat] as GameState['players'][number];
    if (p.status !== 'playing') return;
    const left = why === 'conceded' || why === 'left';
    p.status = left ? 'left' : 'lost';
    p.lossReason = why;
    if (state.pending?.prompts.some((prompt) => prompt.seat === seat)) dropPending(state);
    if (state.turn.priority === seat) state.turn.priority = livingSeats(state).length > 0 ? nextSeat(state, seat) : null;
    emit(state, 'public', { k: left ? 'left' : 'lost', seat, why });
    multiplayer.checkGameEnd(state);
  },
  concede(state, lib, seat) {
    multiplayer.eliminate(state, lib, seat, 'conceded');
    return { ok: true };
  },
  checkGameEnd(state) {
    const living = livingSeats(state);
    if (state.stage === 'over' || living.length > 1) return;
    state.stage = 'over';
    state.result = { winners: living, draw: living.length === 0 };
    emit(state, 'public', { k: 'gameOver', winners: living, draw: living.length === 0 });
  },
};

// ---------------------------------------------------------------------------------------------
// answers (item F), fix (item A)
// ---------------------------------------------------------------------------------------------

/**
 * ASSUMES of the real validateAnswer: null for a legal answer, a sentence otherwise; it calls
 * casting.checkAnswer for 'targets' and costs.checkAnswer for 'pay' (PROMPT_OWNER). The fake's
 * generic checks cover only the prompt kinds item B asks: chooseObjects, modes and x.
 */
export const answers: AnswersModule = {
  validateAnswer(state, lib, prompt, answer) {
    const body = prompt.body;
    if (!isAnswerShape(body, answer)) return 'That is not an answer to this question.';
    if (body.k === 'chooseObjects' && answer.k === 'chooseObjects') {
      const ok = new Set(answer.objs).size === answer.objs.length && answer.objs.every((id) => body.from.includes(id))
        && answer.objs.length >= body.min && answer.objs.length <= body.max;
      return ok ? null : 'Choose ' + (body.min === body.max ? body.min : body.min + ' to ' + body.max) + ' of the cards offered.';
    }
    if (body.k === 'modes' && answer.k === 'modes') {
      const ok = new Set(answer.modes).size === answer.modes.length && answer.modes.every((m) => m < body.texts.length)
        && answer.modes.length >= body.min && answer.modes.length <= body.max;
      return ok ? null : 'Choose ' + body.min + ' to ' + body.max + ' of the modes.';
    }
    if (body.k === 'x' && answer.k === 'x') return body.max !== null && answer.x > body.max ? 'X is at most ' + body.max + '.' : null;
    if (body.k === 'targets') {
      if (!script.checkTargets) throw new Error('fakesB: call wire() before a targets prompt is answered');
      return script.checkTargets(state, lib, prompt, answer);
    }
    if (body.k === 'pay') return costs.checkAnswer(state, lib, prompt, answer);
    return null;
  },
};

/**
 * ASSUMES of the real fix module: applyFix emits a public 'fix' event and never queues work of
 * its own; removing a stack item goes through stack.removeFromStack with how 'fix'; fixFor may
 * return null. The fake knows a handful of ops and accepts the rest without doing anything.
 */
export const fix: FixModule = {
  applyFix(state, lib, seat, op) {
    switch (op.op) {
      case 'addMana':
        mana.addMana(state, op.seat, op.mana.map((type) => ({ type, snow: false, source: null, restriction: null })));
        break;
      case 'life':
        (state.players[op.seat] as GameState['players'][number]).life = op.set;
        break;
      case 'draw':
        zones.draw(state, lib, op.seat, op.n);
        break;
      case 'setPriority':
        state.turn.priority = op.seat;
        state.turn.passes = [];
        break;
      case 'removeStackItem':
        if (!findObject(state, op.obj)) return no('That is no longer on the stack.');
        if (!script.removeFromStack) throw new Error('fakesB: call wire() before removing a stack item');
        script.removeFromStack(state, lib, op.obj, 'fix', op.to);
        break;
      case 'endGame':
        state.stage = 'over';
        state.result = { winners: [...op.winners], draw: op.winners.length === 0 };
        emit(state, 'public', { k: 'gameOver', winners: [...op.winners], draw: op.winners.length === 0 });
        break;
      default:
        break;
    }
    emit(state, 'public', { k: 'fix', seat, op: clone(op) });
    return { ok: true };
  },
  fixFor: () => null,
};

// ---------------------------------------------------------------------------------------------
// A small driver for tests (not a fake: it can stay)
// ---------------------------------------------------------------------------------------------

export interface Table { state: GameState; lib: CardLibrary }
export type Applied = Extract<ApplyResult, { ok: true }>;

/**
 * Applies actions to table.state through the given engine, checking the invariants after every
 * one. The engine is passed in so that this file imports nothing of item B.
 */
export function driver(engine: Pick<EngineModule, 'apply' | 'defaultAnswer' | 'waitingOn'>, table: Table) {
  const check = (state: GameState): void => {
    const bad = invariants(state, table.lib);
    if (bad.length > 0) throw new Error('state invariants broken:\n  ' + bad.join('\n  '));
  };
  const d = {
    /** Applies an action that must be accepted; table.state becomes the new state. */
    act(seat: Seat, action: Action): Applied {
      const r = engine.apply(table.state, table.lib, seat, action, table.state.v);
      if (!r.ok) throw new Error('seat ' + seat + ' ' + action.t + ' was refused: ' + r.reason);
      check(r.state);
      table.state = r.state;
      return r;
    },
    /** Applies an action that must be refused, and returns the reason. */
    refuse(seat: Seat, action: Action): string {
      const r = engine.apply(table.state, table.lib, seat, action, table.state.v);
      if (r.ok) throw new Error('seat ' + seat + ' ' + action.t + ' was accepted');
      return r.reason;
    },
    pass(seat: Seat): Applied {
      return d.act(seat, { t: 'pass' });
    },
    /** Answers the seat's open prompt with its default. */
    answerDefault(seat: Seat): Applied {
      const action = engine.defaultAnswer(table.state, table.lib, seat);
      if (!action || action.t !== 'answer') throw new Error('seat ' + seat + ' has no prompt to answer');
      return d.act(seat, action);
    },
    /**
     * The "all defaults" policy: whoever the game waits for takes their default, until done()
     * holds or max actions were taken. Returns the events of every action.
     */
    run(done: (state: GameState) => boolean, max = 2000): GameEvent[] {
      const events: GameEvent[] = [];
      for (let i = 0; i < max && !done(table.state); i++) {
        const waiting = engine.waitingOn(table.state)[0];
        if (!waiting) break;
        const action = engine.defaultAnswer(table.state, table.lib, waiting.seat);
        if (!action) throw new Error('the game waits for seat ' + waiting.seat + ' (' + waiting.what + ') but has no default for it');
        events.push(...d.act(waiting.seat, action).events);
      }
      return events;
    },
  };
  return d;
}

/** The object a card or token became, by following 'zone' events from its old id. */
export function follow(events: readonly GameEvent[], id: ObjId): ObjId | null {
  let now: ObjId | null = id;
  for (const ev of events) {
    if (ev.e.k === 'zone' && ev.e.old === now) now = ev.e.new;
  }
  return now;
}

/** Stops in every step of every turn, so that a test passes priority by hand, one pass at a time. */
export function stopEverywhere(): StopPrefs {
  return { ...defaultStops(), own: [...STEPS], opponents: [...STEPS] };
}

/** Gives every seat stopEverywhere() directly in the state (a scenario state is the test's to edit). */
export function everyoneStopsEverywhere(state: GameState): void {
  for (const p of state.players) p.stops = stopEverywhere();
}
