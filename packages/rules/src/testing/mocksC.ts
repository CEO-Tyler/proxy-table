// Stand-ins for the neighbours of mana.ts, costs.ts and payment.ts, for their tests only.
//
// The real characteristics, commander and zones modules are other people's work; these small
// versions do just what item C calls: chars/allChars (printed values plus the abilities given
// as data plus the intrinsic mana of basic land types, CR 305.6), commander.tax and
// commander.identity, and zones.moveObject(s) (a new object in the owner's zone, CR 400.7).
// A test file uses them like this:
//
//   vi.mock('./characteristics.js', async () => (await import('./testing/mocksC.js')).characteristicsMock);
//   vi.mock('./commander.js', async () => (await import('./testing/mocksC.js')).commanderMock);
//   vi.mock('./zones.js', async () => (await import('./testing/mocksC.js')).zonesMock);
import type { Color } from '@proxytable/shared';
import { emit } from '../events.js';
import { BASIC_LAND_MANA, tapForMana } from '../ir.js';
import type { CardLibrary, DefKey } from '../library.js';
import { getDef, manaValueOf, printedValues } from '../library.js';
import { newObjId } from '../rng.js';
import type { Derived, DerivedAbility, GameState, ObjId, ZoneName } from '../state.js';
import { COLORS, findObject, getObject, hasSubtype, makeObject, stamp, zoneList } from '../state.js';
import type { MoveRequest } from '../state.js';
import type { MoveResult } from '../contracts.js';

type Kw = Derived['keywords'][number];

export function mockChars(state: GameState, lib: CardLibrary, id: ObjId): Derived {
  const obj = getObject(state, id);
  const values = printedValues(state, lib, obj);
  if (!values) throw new Error('mockChars: ' + id + ' has no values');
  const abilities: DerivedAbility[] = values.abilities.map((ir, index) => ({ ir, origin: { k: 'printed', index } }));
  for (const [subtype, color] of Object.entries(BASIC_LAND_MANA)) {
    if (hasSubtype(values, subtype)) abilities.push({ ir: tapForMana(color), origin: { k: 'intrinsic', subtype } });
  }
  const keywords = [...new Set(abilities.flatMap((a) => (a.ir.kind === 'keyword' ? [a.ir.kw] : [])))] as Kw[];
  const card = obj.card === null ? null : state.cards[obj.card] ?? null;
  return {
    id, kind: obj.kind, card: obj.card, def: card?.def ?? obj.tokenDef?.def ?? null, face: obj.face, zone: obj.zone,
    owner: obj.owner, controller: obj.controller, commander: card?.commander ?? false, name: values.name,
    manaCost: values.manaCost, manaValue: manaValueOf(values.manaCost), colors: values.colors,
    supertypes: values.supertypes, types: values.types, subtypes: values.subtypes,
    power: values.power?.n ?? null, toughness: values.toughness?.n ?? null,
    basePower: values.power?.n ?? null, baseToughness: values.toughness?.n ?? null, loyalty: values.loyalty?.n ?? null,
    abilities, keywords, tapped: obj.status.tapped, faceDown: obj.status.faceDown,
    counters: { ...obj.counters }, damage: obj.damage, attachedTo: obj.attachedTo, partial: false,
  };
}

export function mockAllChars(state: GameState, lib: CardLibrary, zone: ZoneName = 'battlefield'): Derived[] {
  const ids = zone === 'library' || zone === 'hand' || zone === 'graveyard' ? state.zones[zone].flat() : zoneList(state, zone);
  return ids.map((id) => mockChars(state, lib, id));
}

export const characteristicsMock = { chars: mockChars, allChars: mockAllChars };

/** CR 903.8: twice the casts from the command zone. */
export function mockTax(state: GameState, card: string): number {
  return 2 * (state.cards[card]?.castsFromCommand ?? 0);
}

export function mockIdentity(lib: CardLibrary, commanders: readonly DefKey[]): Color[] {
  const found = new Set<string>();
  for (const key of commanders) for (const c of getDef(lib, key).colorIdentity) found.add(c);
  return COLORS.filter((c) => found.has(c));
}

export const commanderMock = { tax: mockTax, identity: mockIdentity };

export function mockMoveObject(state: GameState, lib: CardLibrary, req: MoveRequest): MoveResult {
  const obj = findObject(state, req.obj);
  if (!obj) return { k: 'gone' };
  const lki = mockChars(state, lib, obj.id);
  const list = zoneList(state, obj.zone, obj.owner);
  list.splice(list.indexOf(obj.id), 1);
  delete state.objects[obj.id];
  const cardKey = obj.card;
  let fresh: ObjId | null = null;
  if (obj.kind === 'card') {
    fresh = newObjId(state);
    const moved = makeObject({ id: fresh, kind: 'card', owner: obj.owner, zone: req.to, card: cardKey, timestamp: stamp(state) });
    state.objects[fresh] = moved;
    zoneList(state, req.to, obj.owner).push(fresh);
    if (cardKey !== null) (state.cards[cardKey] as { obj: ObjId | null }).obj = fresh;
  }
  emit(state, 'public', { k: 'zone', from: obj.zone, to: req.to, old: obj.id, new: fresh, card: cardKey, seat: obj.owner, cause: req.cause, lki });
  return { k: 'moved', old: obj.id, obj: fresh, to: req.to };
}

export function mockMoveObjects(state: GameState, lib: CardLibrary, reqs: readonly MoveRequest[]): MoveResult[] {
  return reqs.map((r) => mockMoveObject(state, lib, r));
}

export const zonesMock = { moveObject: mockMoveObject, moveObjects: mockMoveObjects };
