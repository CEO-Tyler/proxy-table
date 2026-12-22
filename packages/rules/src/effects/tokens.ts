// Creating tokens (CR 111, 707.2).
import { PREDEFINED_TOKENS } from '../builtin.js';
import { clone } from '../clone.js';
import type { Quantity, StepIR, TokenSpec } from '../ir.js';
import type { CardDef } from '../library.js';
import { defByName, faceValues, findDef, printedValues } from '../library.js';
import { tokenBaseName, tokenEntryFor } from '../tokenDefs.js';
import type { CopiableValues, ObjId, Seat, StatValue, Target, TokenDef } from '../state.js';
import { findObject, opponentsOf } from '../state.js';
import * as zones from '../zones.js';
import { attach } from './permanents.js';
import type { Out, Run } from './context.js';
import { MANUAL, objectsOf, players, quantity, whole } from './context.js';

/** The most tokens one instruction makes, and the most permanents the engine will fill a battlefield to (docs section 7). */
export const MAX_TOKENS = 100;
export const MAX_BATTLEFIELD = 1000;

// --- tokens ----------------------------------------------------------------------------------

function statOf(run: Run, q: Quantity | undefined): StatValue | null {
  if (q === undefined) return null;
  const n = quantity(run, q);
  // A size the engine cannot work out is not 0: the token is made by hand (makeTokens).
  if (n === null) run.blind = 'how big the token is';
  return { n: n ?? 0, star: false };
}

/** What a token is (CR 111.4, 111.10, 707.2), or null when the engine cannot tell. */
function tokenDefOf(run: Run, spec: TokenSpec): TokenDef | null {
  const { state, lib } = run;
  if (spec.copyOf) {
    const id = objectsOf(run, spec.copyOf)[0];
    const o = id === undefined ? undefined : findObject(state, id);
    const values = o ? printedValues(state, lib, o) : null;
    if (!o || !values) return null;
    return { values: clone(values) as CopiableValues, def: o.tokenDef ? o.tokenDef.def : o.card !== null ? state.cards[o.card]?.def ?? null : null };
  }
  const given = spec.def !== undefined ? findDef(lib, spec.def) : undefined;
  // The card-database entries the creating card is linked to come first, then its owner's and its controller's.
  const maker = sourceDefOf(run);
  const how = { prefer: maker?.related ?? [], seats: [run.obj.owner, run.you] };
  if (spec.predefined !== undefined && Object.hasOwn(PREDEFINED_TOKENS, spec.predefined)) {
    // CR 111.10: the rules say what it is; an entry of the same name and types only lends its picture.
    const values = clone(PREDEFINED_TOKENS[spec.predefined]) as CopiableValues;
    return { values, def: given?.key ?? tokenEntryFor(lib, values, { ...how, abilities: false })?.key ?? null };
  }
  if (given && given.faces[0]) return { values: clone(faceValues(given.faces[0])) as CopiableValues, def: given.key };
  if (spec.types.length === 0) {
    // "a Lucky Coin token": only a name, so a card-database entry has to say what it is (CR 111.4).
    // The entry may be written "Lucky Coin Token"; a linked one first, then by name.
    if (spec.name === undefined) return null;
    const base = tokenBaseName(spec.name);
    const linked = how.prefer.map((key) => findDef(lib, key)).find((d) => d !== undefined && tokenBaseName(d.name) === base);
    const named = linked ?? [run.obj.owner, run.you].flatMap((seat) => [defByName(lib, seat, spec.name as string), defByName(lib, seat, spec.name + ' Token')]).find((d) => d !== undefined);
    return named && named.faces[0] ? { values: clone(faceValues(named.faces[0])) as CopiableValues, def: named.key } : null;
  }
  const values: CopiableValues = {
    // CR 111.4: its name is its subtypes plus "Token" unless the effect names it.
    name: spec.name ?? (spec.subtypes.length > 0 ? spec.subtypes.join(' ') : 'Token'),
    manaCost: [], colors: [...spec.colors], supertypes: [...spec.supertypes], types: [...spec.types], subtypes: [...spec.subtypes],
    power: statOf(run, spec.power), toughness: statOf(run, spec.toughness), loyalty: null, abilities: clone(spec.abilities),
  };
  // What the text says is what the token is; a card-database entry that is the very same token
  // (name, types, colours, power and toughness, abilities) names it, so its picture can be shown.
  return { values, def: tokenEntryFor(lib, values, { ...how, abilities: true })?.key ?? null };
}

/** The card definition of the spell, or of the source of the ability, that is resolving; undefined when it has none. */
function sourceDefOf(run: Run): CardDef | undefined {
  const { state, lib } = run;
  const key = run.st.sourceLki?.def ?? (run.obj.card !== null ? state.cards[run.obj.card]?.def : undefined);
  return key ? findDef(lib, key) : undefined;
}

export function makeTokens(run: Run, step: Extract<StepIR, { op: 'token' }>): Out {
  const { state, lib, memo } = run;
  const n = whole(quantity(run, step.n));
  const def = tokenDefOf(run, step.spec);
  if (n === null || !def || run.blind) return MANUAL('Create the token' + (step.spec.name ? ' (' + step.spec.name + ')' : '') + ': the engine could not work out what it is or how many.');
  const made: ObjId[] = [];
  for (const seat of players(run, step.under ?? 'you', step.underRef)) {
    const room = Math.max(0, MAX_BATTLEFIELD - state.zones.battlefield.length);
    let attacking: Target | null = null;
    if (step.attacking && state.turn.combat && state.turn.active === seat) {
      // CR 508.4: it attacks what the source attacks, else the first defending player.
      const src = state.turn.combat.attackers.find((a) => a.id === (run.self ?? run.st.source));
      const other = state.turn.combat.attackers[0];
      attacking = src?.target ?? (src ? { player: src.defender } : other ? { player: other.defender } : opponentsOf(state, seat)[0] !== undefined ? { player: opponentsOf(state, seat)[0] as Seat } : null);
      // "attacking defending player": that player, also when the source attacks one of their planeswalkers or battles (CR 506.2).
      if (step.attackingPlayer && src) attacking = { player: src.defender };
    }
    made.push(...zones.createToken(state, lib, def, seat, { n: Math.min(n, MAX_TOKENS, room), tapped: step.tapped === true, attacking }));
  }
  if (step.attachTo) {
    // "a token attached to target creature" (CR 303.4f, 301.5): attached as it is made, where the rules allow.
    const to = objectsOf(run, step.attachTo)[0];
    if (to !== undefined) for (const id of made) attach(state, lib, id, to);
  }
  memo.them = made;
  return 'next';
}
