// Small in-memory stand-ins for the neighbours of item E (sba, triggers, commander, mulligan,
// multiplayer), for tests while zones.ts, characteristics.ts and combat.ts are still stubs.
// Each test file installs them with vi.mock; this file itself imports no test library, so it
// stays inside the package's purity rules.
//
// They keep the contract's return shapes and the guarantees item E relies on, and nothing more:
//  - zones: one 'zone' event per move with the old object's Derived as lki, computed for every
//    move before any of them in moveObjects; a new id on every move (CR 400.7); a token leaving
//    the battlefield, an ability leaving the stack and anything owned by a player who left
//    cease to exist (obj null, PhysicalCard.obj null); battlefield state is dropped and
//    attachments to the old object end; library 'top', 'bottom' or n from the top. A commander
//    going to a hand or library returns 'deferred' (and queues nothing) only while
//    mockState.deferCommanders is on. draw sets drewFromEmpty; shuffleLibrary shuffles with
//    the state generator but keeps ids.
//  - characteristics: the printed values plus +1/+1 and -1/-1 counters, loyalty counters on
//    the battlefield, layer-2 'control' effects (latest timestamp wins) and layer-6
//    'addAbilities' effects on locked objects. No other layer.
//  - combat.removeFromCombat: drops the creature from turn.combat.
import { clone } from '../clone.js';
import type { MoveResult, StackAbilityInit } from '../contracts.js';
import { emit } from '../events.js';
import type { CardLibrary } from '../library.js';
import { getDef, manaValueOf, printedValues } from '../library.js';
import type { Answer, Prompt, PromptBody } from '../prompts.js';
import { isAnswerShape } from '../prompts.js';
import { newObjId, shuffle } from '../rng.js';
import type { Derived, DerivedAbility, GameObject, GameState, MoveRequest, ObjId, Seat, TokenDef, ZoneName } from '../state.js';
import {
  findObject, getObject, isCommander, isPlaying, makeObject, makeStackData, objectsIn, playerOf, stamp, zoneList,
} from '../state.js';

/** Switches the tests can flip. */
export const mockState = { deferCommanders: false };

// ---------------------------------------------------------------------------------------------
// characteristics
// ---------------------------------------------------------------------------------------------

function chars(state: GameState, lib: CardLibrary, id: ObjId): Derived {
  const obj = getObject(state, id);
  const values = printedValues(state, lib, obj);
  const counter = (k: string): number => obj.counters[k] ?? 0;
  const onField = obj.zone === 'battlefield';
  const pt = onField ? counter('+1/+1') - counter('-1/-1') : 0;
  let controller = obj.controller;
  const abilities: DerivedAbility[] = (values?.abilities ?? []).map((ir, index) => ({ ir: clone(ir), origin: { k: 'printed', index } }));
  if (onField) {
    const mine = state.effects
      .filter((e) => 'locked' in e.affected && e.affected.locked.includes(id))
      .sort((a, b) => a.timestamp - b.timestamp);
    for (const e of mine) {
      if (e.modify.k === 'control') controller = e.modify.to;
      if (e.modify.k === 'addAbilities') {
        for (const ir of e.modify.abilities) abilities.push({ ir: clone(ir), origin: { k: 'effect', effect: e.id } });
      }
    }
  }
  const power = values?.power ? values.power.n + pt : null;
  const toughness = values?.toughness ? values.toughness.n + pt : null;
  const keywords = [...new Set(abilities.flatMap((a) => (a.ir.kind === 'keyword' ? [a.ir.kw] : [])))];
  const card = obj.card === null ? null : state.cards[obj.card] ?? null;
  return {
    id,
    kind: obj.kind,
    card: obj.card,
    def: card ? card.def : obj.tokenDef?.def ?? null,
    face: obj.face,
    zone: obj.zone,
    owner: obj.owner,
    controller,
    commander: isCommander(state, obj),
    name: values?.name ?? (obj.stack?.text ?? ''),
    manaCost: clone(values?.manaCost ?? []),
    manaValue: manaValueOf(values?.manaCost ?? []),
    colors: [...(values?.colors ?? [])],
    supertypes: [...(values?.supertypes ?? [])],
    types: [...(values?.types ?? [])],
    subtypes: [...(values?.subtypes ?? [])],
    power,
    toughness,
    basePower: values?.power?.n ?? null,
    baseToughness: values?.toughness?.n ?? null,
    loyalty: onField ? (values?.loyalty ? counter('loyalty') : null) : values?.loyalty?.n ?? null,
    abilities,
    keywords,
    tapped: obj.status.tapped,
    faceDown: obj.status.faceDown,
    counters: { ...obj.counters },
    damage: obj.damage,
    attachedTo: obj.attachedTo ? { ...obj.attachedTo } : null,
    partial: false,
  };
}

function allChars(state: GameState, lib: CardLibrary, zone: ZoneName = 'battlefield'): Derived[] {
  return objectsIn(state, zone).map((o) => chars(state, lib, o.id));
}

export const characteristicsMock = { chars, allChars };

// ---------------------------------------------------------------------------------------------
// combat
// ---------------------------------------------------------------------------------------------

function removeFromCombat(state: GameState, id: ObjId): void {
  const combat = state.turn.combat;
  if (!combat) return;
  combat.attackers = combat.attackers.filter((a) => a.id !== id);
  for (const a of combat.attackers) a.blockedBy = a.blockedBy.filter((b) => b !== id);
  combat.blockers = combat.blockers.filter((b) => b.id !== id);
  for (const b of combat.blockers) b.blocking = b.blocking.filter((a) => a !== id);
}

export const combatMock = { removeFromCombat };

// ---------------------------------------------------------------------------------------------
// zones
// ---------------------------------------------------------------------------------------------

function listOf(state: GameState, obj: GameObject): ObjId[] {
  return zoneList(state, obj.zone, obj.owner);
}

function moveOne(state: GameState, lib: CardLibrary, req: MoveRequest, lki: Derived): MoveResult {
  const old = findObject(state, req.obj);
  if (!old) return { k: 'gone' };
  if (mockState.deferCommanders && isCommander(state, old) && (req.to === 'hand' || req.to === 'library') && !req.commanderChoiceMade) {
    return { k: 'deferred' };
  }
  const from = old.zone;
  const list = listOf(state, old);
  list.splice(list.indexOf(old.id), 1);
  delete state.objects[old.id];
  removeFromCombat(state, old.id);
  for (const other of objectsIn(state, 'battlefield')) {
    if (other.attachedTo && 'obj' in other.attachedTo && other.attachedTo.obj === old.id) other.attachedTo = null;
  }
  const card = old.card === null ? null : state.cards[old.card] ?? null;
  const ceases = (old.kind === 'token' && from === 'battlefield' && req.to !== 'battlefield')
    || ((old.kind === 'ability' || old.kind === 'spellCopy') && from === 'stack')
    || (old.kind === 'token' && from !== 'battlefield')
    || !isPlaying(state, old.owner);
  // A card always goes to its owner's hand, library or graveyard (CR 400.3).
  const vis = (from === 'library' || from === 'hand') && (req.to === 'library' || req.to === 'hand') ? [old.owner] : 'public';
  if (ceases) {
    if (card) card.obj = null;
    emit(state, vis, { k: 'zone', from, to: req.to, old: old.id, new: null, card: old.card, seat: old.owner, cause: req.cause, lki });
    return { k: 'moved', old: old.id, obj: null, to: req.to };
  }
  const id = newObjId(state);
  const onField = req.to === 'battlefield';
  const obj = makeObject({
    id, kind: old.kind, owner: old.owner, zone: req.to, card: old.card, tokenDef: old.tokenDef as TokenDef | null,
    controller: onField ? req.controller ?? old.owner : old.owner, timestamp: stamp(state), controlSinceTurn: state.turn.number,
  });
  if (onField) {
    obj.status.tapped = req.tapped;
    obj.counters = { ...req.counters };
    obj.attachedTo = req.attachTo;
  }
  if (req.to === 'command') obj.revealedTo = 'all';
  state.objects[id] = obj;
  const dest = zoneList(state, req.to, old.owner);
  if (req.to === 'library') {
    if (req.pos === 'bottom') dest.unshift(id);
    else if (req.pos === 'top') dest.push(id);
    else dest.splice(Math.max(0, dest.length - req.pos), 0, id);
  } else dest.push(id);
  if (card) card.obj = id;
  emit(state, vis, { k: 'zone', from, to: req.to, old: old.id, new: id, card: old.card, seat: old.owner, cause: req.cause, lki });
  return { k: 'moved', old: old.id, obj: id, to: req.to };
}

function moveObjects(state: GameState, lib: CardLibrary, requests: readonly MoveRequest[]): MoveResult[] {
  const lkis = requests.map((r) => (findObject(state, r.obj) ? chars(state, lib, r.obj) : null));
  return requests.map((r, i) => {
    const lki = lkis[i];
    return lki ? moveOne(state, lib, r, lki) : { k: 'gone' };
  });
}

function moveObject(state: GameState, lib: CardLibrary, request: MoveRequest): MoveResult {
  return moveObjects(state, lib, [request])[0] as MoveResult;
}

function draw(state: GameState, lib: CardLibrary, seat: Seat, n: number): ObjId[] {
  const drawn: ObjId[] = [];
  for (let i = 0; i < n; i++) {
    const top = zoneList(state, 'library', seat).at(-1);
    if (top === undefined) {
      playerOf(state, seat).drewFromEmpty = true;
      break;
    }
    const r = moveObject(state, lib, { obj: top, to: 'hand', pos: 'top', cause: 'draw', controller: null, tapped: false, faceDown: false, counters: {}, attachTo: null, commanderChoiceMade: true });
    if (r.k === 'moved' && r.obj !== null) drawn.push(r.obj);
  }
  emit(state, 'public', { k: 'draw', seat, n: drawn.length });
  return drawn;
}

function shuffleLibrary(state: GameState, _lib: CardLibrary, seat: Seat): void {
  shuffle(state, zoneList(state, 'library', seat));
  emit(state, 'public', { k: 'shuffle', seat });
}

function createStackAbility(state: GameState, _lib: CardLibrary, init: StackAbilityInit): ObjId {
  const id = newObjId(state);
  const obj = makeObject({ id, kind: 'ability', owner: init.controller, controller: init.controller, zone: 'stack', timestamp: stamp(state) });
  obj.stack = makeStackData({
    kind: init.kind, text: init.text, confidence: init.confidence, source: init.source,
    ability: init.ability === null ? null : clone(init.ability), abilityIndex: init.abilityIndex,
    bindings: clone(init.bindings), complete: true,
  });
  state.objects[id] = obj;
  state.zones.stack.push(id);
  return id;
}

export const zonesMock = { moveObject, moveObjects, draw, shuffleLibrary, createStackAbility };

/** The def name of a card object, for assertions. */
export function nameOf(state: GameState, lib: CardLibrary, id: ObjId): string {
  const obj = getObject(state, id);
  return obj.card === null ? (obj.tokenDef?.values.name ?? '') : getDef(lib, (state.cards[obj.card] as { def: string }).def).name;
}

/**
 * Throws unless every waiting prompt's default answer has the right shape and passes the
 * asking module's check (prompts.ts: every default is legal). answers.validateAnswer is not
 * written yet, so the generic checks it would make for these kinds are repeated here.
 */
export function expectDefaultsValid(
  state: GameState,
  lib: CardLibrary,
  check: (state: GameState, lib: CardLibrary, prompt: Prompt, answer: Answer) => string | null,
): void {
  const group = state.pending;
  if (!group) throw new Error('no prompts are waiting');
  for (const p of group.prompts) {
    if (!isAnswerShape(p.body, p.default)) throw new Error('default of ' + p.body.k + ' has the wrong shape');
    const why = check(state, lib, p, p.default) ?? genericCheck(p.body, p.default);
    if (why !== null) throw new Error('default of ' + p.body.k + ' is illegal: ' + why);
  }
}

function genericCheck(body: PromptBody, a: Answer): string | null {
  if (body.k === 'legend' && a.k === 'legend') return body.objs.includes(a.keep) ? null : 'keeps an object not offered';
  if (body.k === 'orderTriggers' && a.k === 'orderTriggers') {
    const ids = body.items.map((i) => i.id);
    return a.order.length === ids.length && ids.every((id) => a.order.includes(id)) ? null : 'not a permutation';
  }
  if (body.k === 'bottom' && a.k === 'bottom') {
    return a.objs.length === body.n && a.objs.every((id) => body.from.includes(id)) && new Set(a.objs).size === a.objs.length ? null : 'wrong cards';
  }
  return null;
}
