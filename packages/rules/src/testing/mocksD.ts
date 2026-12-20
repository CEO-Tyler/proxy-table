// Test double for the neighbours combat.ts calls, for item D's tests (vi.mock in combat.test.ts).
//
// characteristics.ts (item F) is written in parallel; until it lands, combat's tests use these
// stand-ins: the printed values of a scenario card plus +1/+1 and -1/-1 counters, its keyword
// abilities as listed, and on the battlefield loyalty read from loyalty counters. No layers.
// A test can change an object's keywords or power and toughness with charOverrides (and must
// call resetOverrides() before each test), to model an effect without writing one.
import type { KeywordId } from '../ir.js';
import { printedValues } from '../library.js';
import type { CardLibrary } from '../library.js';
import type { Derived, GameState, ObjId, ZoneName } from '../state.js';
import { cardOf, countersOn, getObject, isCommander, objectsIn } from '../state.js';

export interface CharsOverride {
  /** Replaces the keyword list. */
  keywords?: KeywordId[];
  power?: number;
  toughness?: number;
}

/** Per object id; cleared by resetOverrides(). */
export const charOverrides: Record<ObjId, CharsOverride> = {};

export function resetOverrides(): void {
  for (const id of Object.keys(charOverrides)) delete charOverrides[id];
}

/** chars() as item D's tests assume it behaves, for vanilla creatures with keywords as data. */
export function fakeChars(state: GameState, lib: CardLibrary, id: ObjId): Derived {
  const obj = getObject(state, id);
  const v = printedValues(state, lib, obj);
  if (!v) throw new Error('fakeChars: ' + id + ' has no characteristics');
  const over = Object.hasOwn(charOverrides, id) ? charOverrides[id] : undefined;
  const pump = countersOn(obj, '+1/+1') - countersOn(obj, '-1/-1');
  const basePower = v.power ? v.power.n : null;
  const baseToughness = v.toughness ? v.toughness.n : null;
  const keywords = over?.keywords ?? [...new Set(v.abilities.flatMap((a) => (a.kind === 'keyword' ? [a.kw] : [])))];
  const card = cardOf(state, obj);
  return {
    id,
    kind: obj.kind,
    card: obj.card,
    def: card?.def ?? obj.tokenDef?.def ?? null,
    face: obj.face,
    zone: obj.zone,
    owner: obj.owner,
    controller: obj.controller,
    commander: isCommander(state, obj),
    name: v.name,
    manaCost: [...v.manaCost],
    manaValue: 0,
    colors: [...v.colors],
    supertypes: [...v.supertypes],
    types: [...v.types],
    subtypes: [...v.subtypes],
    power: over?.power ?? (basePower === null ? null : basePower + pump),
    toughness: over?.toughness ?? (baseToughness === null ? null : baseToughness + pump),
    basePower,
    baseToughness,
    loyalty: obj.zone === 'battlefield' && v.types.includes('planeswalker') ? countersOn(obj, 'loyalty') : (v.loyalty?.n ?? null),
    abilities: v.abilities.map((ir, index) => ({ ir, origin: { k: 'printed', index } })),
    keywords,
    tapped: obj.status.tapped,
    faceDown: obj.status.faceDown,
    counters: { ...obj.counters },
    damage: obj.damage,
    attachedTo: obj.attachedTo,
    partial: false,
  };
}

export function fakeAllChars(state: GameState, lib: CardLibrary, zone: ZoneName = 'battlefield'): Derived[] {
  return objectsIn(state, zone).map((o) => fakeChars(state, lib, o.id));
}

/** The module vi.mock('./characteristics.js') returns. */
export const characteristicsMock = { chars: fakeChars, allChars: fakeAllChars };
