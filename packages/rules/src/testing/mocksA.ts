// Stand-ins for the neighbours of item A (zones, view, log, fix) while their owners write them.
//
// Every test file of item A mocks the same four modules with these, in one line each:
//
//   vi.mock('./characteristics.js', async () => (await import('./testing/mocksA.js')).characteristicsMock);
//   vi.mock('./combat.js', async () => (await import('./testing/mocksA.js')).combatMock);
//   vi.mock('./stack.js', async () => (await import('./testing/mocksA.js')).stackMockWith(await import('./zones.js')));
//   vi.mock('./engine.js', async () => (await import('./testing/mocksA.js')).engineMock);
//
// Delete this file and those lines once characteristics.ts, combat.ts, stack.ts and engine.ts are
// real: the tests should pass against the real modules unchanged. What each stand-in assumes about
// the real one is written on it. This file is plain package source (no vitest import), so the
// purity test holds for it too.
import { openPrompts } from '../agenda.js';
import type { ActionHint } from '../contracts.js';
import { emit } from '../events.js';
import type { CardLibrary } from '../library.js';
import { manaValueOf, printedValues } from '../library.js';
import type { CopiableValues, Derived, GameState, ObjId, Seat, ZoneName } from '../state.js';
import { countersOn, getObject, makeMoveRequest, objectsIn } from '../state.js';
import type { ZonesModule } from '../contracts.js';

/** CR 708.2a: what a face-down permanent or spell is when nothing says otherwise. */
const FACE_DOWN: CopiableValues = {
  name: '', manaCost: [], colors: [], supertypes: [], types: ['creature'], subtypes: [],
  power: { n: 2, star: false }, toughness: { n: 2, star: false }, loyalty: null, abilities: [],
};

/**
 * characteristics.chars without layers: library.printedValues (or the face-down 2/2 of CR 708.2a
 * on the battlefield and the stack), +1/+1 and -1/-1 counters added (CR 122.1a), loyalty from
 * counters on the battlefield (CR 306.5c). Assumes the real chars throws for a missing id, returns
 * a Derived whose name is '' for a face-down object and for an ability, and never needs state.v.
 */
export function printedChars(state: GameState, lib: CardLibrary, id: ObjId): Derived {
  const obj = getObject(state, id);
  const faceDown = obj.status.faceDown && (obj.zone === 'battlefield' || obj.zone === 'stack');
  const v = faceDown ? FACE_DOWN : printedValues(state, lib, obj);
  const card = obj.card === null ? null : state.cards[obj.card] ?? null;
  const plus = countersOn(obj, '+1/+1') - countersOn(obj, '-1/-1');
  const onField = obj.zone === 'battlefield';
  const power = v?.power ? v.power.n : null;
  const toughness = v?.toughness ? v.toughness.n : null;
  const abilities = (v?.abilities ?? []).map((ir, index) => ({ ir, origin: { k: 'printed' as const, index } }));
  const keywords = [...new Set(abilities.flatMap((a) => (a.ir.kind === 'keyword' ? [a.ir.kw] : [])))];
  return {
    id: obj.id,
    kind: obj.kind,
    card: obj.card,
    def: card ? card.def : obj.tokenDef?.def ?? null,
    face: obj.face,
    zone: obj.zone,
    owner: obj.owner,
    controller: obj.controller,
    commander: card?.commander ?? false,
    name: v?.name ?? '',
    manaCost: [...(v?.manaCost ?? [])],
    manaValue: manaValueOf(v?.manaCost ?? []),
    colors: [...(v?.colors ?? [])],
    supertypes: [...(v?.supertypes ?? [])],
    types: [...(v?.types ?? [])],
    subtypes: [...(v?.subtypes ?? [])],
    power: power === null ? null : power + plus,
    toughness: toughness === null ? null : toughness + plus,
    basePower: power,
    baseToughness: toughness,
    loyalty: onField && v?.loyalty ? countersOn(obj, 'loyalty') : v?.loyalty?.n ?? null,
    abilities,
    keywords,
    tapped: obj.status.tapped,
    faceDown: obj.status.faceDown,
    counters: { ...obj.counters },
    damage: obj.damage,
    attachedTo: obj.attachedTo,
    partial: false,
  };
}

export const characteristicsMock = {
  chars: printedChars,
  allChars: (state: GameState, lib: CardLibrary, zone: ZoneName = 'battlefield'): Derived[] =>
    objectsIn(state, zone).map((o) => printedChars(state, lib, o.id)),
};

/**
 * combat.removeFromCombat (CR 506.4): drops the id from attackers and blockers and from every
 * blockedBy and blocking list; an attacker stays "blocked" (CR 509.1h). Safe without combat.
 */
export function removeFromCombatMock(state: GameState, obj: ObjId): void {
  const combat = state.turn.combat;
  if (!combat) return;
  combat.attackers = combat.attackers.filter((a) => a.id !== obj);
  combat.blockers = combat.blockers.filter((b) => b.id !== obj);
  for (const a of combat.attackers) a.blockedBy = a.blockedBy.filter((b) => b !== obj);
  for (const b of combat.blockers) b.blocking = b.blocking.filter((a) => a !== obj);
}

export const combatMock = { removeFromCombat: removeFromCombatMock };

/**
 * stack.removeFromStack: moves the object to "to" through zones.moveObject (an ability ceases to
 * exist) and emits 'countered' or 'fizzled' for those two ways. Assumes the real one emits
 * nothing more than the zone event for 'fix'. zones is passed in, not imported, so that this file
 * can be imported by a test without importing zones.ts before its mocks are ready.
 */
export function stackMockWith(zones: Pick<ZonesModule, 'moveObject'>): {
  removeFromStack: (state: GameState, lib: CardLibrary, obj: ObjId, how: 'countered' | 'fizzled' | 'fix', to: ZoneName) => void;
} {
  return {
    removeFromStack: (state, lib, obj, how, to) => {
      if (how !== 'fix') emit(state, 'public', { k: how, obj });
      zones.moveObject(state, lib, makeMoveRequest(obj, to, how === 'countered' ? 'countered' : 'fix'));
    },
  };
}

/** What the engine stand-in offers a seat; a test may replace it to check how the view uses hints. */
export const engineHooks: { legalActions: (state: GameState, lib: CardLibrary, seat: Seat) => ActionHint[] } = {
  legalActions: () => [],
};

/**
 * engine.legalActions (engineHooks, default nothing) and engine.waitingOn: the open prompts'
 * public titles, then the priority holder. Assumes the real waitingOn uses only titles and seats.
 */
export const engineMock = {
  legalActions: (state: GameState, lib: CardLibrary, seat: Seat): ActionHint[] => engineHooks.legalActions(state, lib, seat),
  waitingOn: (state: GameState): { seat: Seat; what: string }[] => {
    const open = openPrompts(state).map((p) => ({ seat: p.seat, what: p.title }));
    if (open.length > 0) return open;
    return state.turn.priority === null ? [] : [{ seat: state.turn.priority, what: 'has priority' }];
  },
};
