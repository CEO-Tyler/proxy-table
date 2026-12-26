// Creature types (CR 205.3m) as the engine asks about them: which subtypes of an object are
// creature types, and whether two objects share one.
import { OTHER_SUBTYPES } from './ir.js';
import type { Derived } from './state.js';

/** Whether a subtype is a creature type: any subtype that is not an artifact, enchantment, land or battle type. */
export function isCreatureType(subtype: string): boolean {
  return !OTHER_SUBTYPES.has(subtype.toLowerCase());
}

/** The creature types an object has, lower case. */
export function creatureTypesOf(d: Pick<Derived, 'subtypes'>): string[] {
  return d.subtypes.filter(isCreatureType).map((s) => s.toLowerCase());
}

/** Whether a and b share at least one creature type (CR 205.3m); an object with none shares none. */
export function shareCreatureType(a: Pick<Derived, 'subtypes'>, b: Pick<Derived, 'subtypes'>): boolean {
  const mine = creatureTypesOf(a);
  return creatureTypesOf(b).some((s) => mine.includes(s));
}
