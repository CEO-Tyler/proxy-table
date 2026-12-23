// The template table: fixed idioms the grammar of parts does not cover, each with its own examples
// (docs/RULES-ENGINE.md section 3.2, step 5). templates.test.ts runs every example. The grammar of
// small parts (grammar/*.ts) is the main reader; a template is for wording that is one fixed idiom.
import type { AbilityIR, ObjectFilter, Quantity, Ref } from '../../ir.js';
import type { P } from '../grammar/kit.js';
import type { Slots } from './dsl.js';
import { compilePattern, specificity } from './dsl.js';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** An ability without the fields the compiler adds (confidence and where it was read). */
export type AbilityBody = DistributiveOmit<AbilityIR, 'conf' | 'span' | 'why'>;

export interface Template {
  id: string;
  pattern: string;
  build: (s: Slots) => AbilityBody | null;
  /** Card text (with ~ for the card's name) and what it must compile to. */
  examples: [string, AbilityBody][];
}

const q = (s: Slots, k: string): Quantity => s[k] as Quantity;
const f = (s: Slots, k: string): ObjectFilter => s[k] as ObjectFilter;

export const TEMPLATES: readonly Template[] = [
  {
    id: 'etb-damage-target',
    pattern: 'when ~ enters, (~|it) deals {n:amount} damage to {t:recipient}',
    build: (s) => ({ kind: 'triggered', when: { ev: 'enters', filter: { nameIsSelf: true } }, optional: false,
      effect: { steps: [{ op: 'damage', n: q(s, 'n'), to: s.t as Ref }] } }),
    examples: [['When ~ enters, ~ deals 2 damage to each opponent.', { kind: 'triggered', when: { ev: 'enters', filter: { nameIsSelf: true } }, optional: false,
      effect: { steps: [{ op: 'damage', n: 2, to: { t: 'player', p: 'eachOpponent' } }] } }]],
  },
  {
    id: 'self-pump-for-each',
    pattern: '~ gets +1/+1 for each {f:filter}',
    build: (s) => ({ kind: 'static', mods: [{ layer: '7c', affected: { t: 'self' }, modify: { k: 'addPT', power: { count: f(s, 'f') }, toughness: { count: f(s, 'f') } } }] }),
    examples: [['~ gets +1/+1 for each other Wizard you control.', { kind: 'static', mods: [{ layer: '7c', affected: { t: 'self' },
      modify: { k: 'addPT', power: { count: { subtypes: ['Wizard'], controller: 'you', other: true } }, toughness: { count: { subtypes: ['Wizard'], controller: 'you', other: true } } } }] }]],
  },
  {
    id: 'extra-land',
    pattern: 'you may play an additional land on each of your turns',
    build: () => ({ kind: 'static', mods: [{ rule: { k: 'extraLandDrops', who: 'you', n: 1 } }] }),
    examples: [['You may play an additional land on each of your turns.', { kind: 'static', mods: [{ rule: { k: 'extraLandDrops', who: 'you', n: 1 } }] }]],
  },
  {
    id: 'extra-lands',
    pattern: 'you may play {n:number} additional lands on each of your turns',
    build: (s) => ({ kind: 'static', mods: [{ rule: { k: 'extraLandDrops', who: 'you', n: s.n as number } }] }),
    examples: [['You may play two additional lands on each of your turns.', { kind: 'static', mods: [{ rule: { k: 'extraLandDrops', who: 'you', n: 2 } }] }]],
  },
  {
    id: 'no-max-hand',
    pattern: 'you have no maximum hand size',
    build: () => ({ kind: 'static', mods: [{ rule: { k: 'maxHandSize', who: 'you', n: null } }] }),
    examples: [['You have no maximum hand size.', { kind: 'static', mods: [{ rule: { k: 'maxHandSize', who: 'you', n: null } }] }]],
  },
  {
    id: 'max-hand',
    pattern: 'your maximum hand size is {n:number}',
    build: (s) => ({ kind: 'static', mods: [{ rule: { k: 'maxHandSize', who: 'you', n: s.n as number } }] }),
    examples: [['Your maximum hand size is ten.', { kind: 'static', mods: [{ rule: { k: 'maxHandSize', who: 'you', n: 10 } }] }]],
  },
  {
    id: 'lands-from-graveyard',
    pattern: 'you may play lands from your graveyard',
    build: () => ({ kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'graveyard', cards: { types: ['land'] }, who: 'you' } }] }),
    examples: [['You may play lands from your graveyard.', { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'graveyard', cards: { types: ['land'] }, who: 'you' } }] }]],
  },
  {
    id: 'cast-self-from-graveyard',
    pattern: 'you may cast ~ from your graveyard',
    build: () => ({ kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'graveyard', cards: { nameIsSelf: true }, who: 'you' } }], zone: 'graveyard' }),
    examples: [['You may cast ~ from your graveyard.', { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'graveyard', cards: { nameIsSelf: true }, who: 'you' } }], zone: 'graveyard' }]],
  },
  {
    id: 'play-from-top',
    pattern: 'you may cast {f:filter} from the top of your library',
    build: (s) => {
      const cards = { ...f(s, 'f') };
      if (cards.zone === 'stack') delete cards.zone;
      return { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'library', cards, who: 'you' } }] };
    },
    examples: [['You may cast creature spells from the top of your library.', { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'library', cards: { types: ['creature'] }, who: 'you' } }] }]],
  },
  {
    // "Play" is lands too (CR 305.1); "cast" is spells only (CR 601.2a).
    id: 'play-cards-from-top',
    pattern: 'you may play {f:filter} from the top of your library',
    build: (s) => {
      const cards = { ...f(s, 'f') };
      if (cards.zone === 'stack') delete cards.zone;
      return { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'library', cards, who: 'you', play: true } }] };
    },
    examples: [['You may play cards from the top of your library.', { kind: 'static', mods: [{ rule: { k: 'castFrom', zone: 'library', cards: {}, who: 'you', play: true } }] }]],
  },
];

export interface CompiledTemplate { t: Template; p: P<Slots>; spec: number }

/** The table, most specific first (the longest literal coverage wins). */
export const COMPILED_TEMPLATES: readonly CompiledTemplate[] = TEMPLATES
  .map((t) => ({ t, p: compilePattern(t.pattern), spec: specificity(t.pattern) }))
  .sort((a, b) => b.spec - a.spec);
