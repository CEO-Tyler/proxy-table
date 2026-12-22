import { describe, expect, it } from 'vitest';
import type { TriggerIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { lex } from '../lexer.js';
import { PLAIN_CTX } from './kit.js';
import { trigger } from './trigger.js';

const self = { nameIsSelf: true as const };

describe('trigger conditions (CR 603.1, 603.6, 603.10)', () => {
  it.each<[string, TriggerIR | null]>([
    ['When ~ enters', { ev: 'enters', filter: self }],
    ['When ~ enters the battlefield', { ev: 'enters', filter: self }],
    ['Whenever another creature you control enters', { ev: 'enters', filter: { types: ['creature'], controller: 'you', other: true } }],
    ['Whenever a land enters under your control', { ev: 'enters', filter: { types: ['land'], controller: 'you' } }],
    ['When ~ dies', { ev: 'dies', filter: self }],
    ['Whenever a creature dies', { ev: 'dies', filter: { types: ['creature'] } }],
    ['Whenever another creature dies', { ev: 'dies', filter: { types: ['creature'], other: true } }],
    ['Whenever an artifact you control is put into a graveyard from the battlefield', { ev: 'dies', filter: { types: ['artifact'], controller: 'you' } }],
    ['Whenever ~ attacks', { ev: 'attacks', filter: self }],
    ['Whenever ~ blocks', { ev: 'blocks', filter: self }],
    ['Whenever ~ deals combat damage to a player', { ev: 'dealsDamage', filter: self, whose: 'each', combat: true }],
    ['Whenever ~ becomes tapped', { ev: 'tapped', filter: self }],
    ['Whenever you cast a spell', { ev: 'cast', whose: 'your' }],
    ['Whenever you cast an instant or sorcery spell', { ev: 'cast', filter: { types: ['instant', 'sorcery'] }, whose: 'your' }],
    ['Whenever an opponent casts a creature spell', { ev: 'cast', filter: { types: ['creature'] }, whose: 'opponent' }],
    ['Whenever you gain life', { ev: 'gainsLife', whose: 'your' }],
    ['At the beginning of your upkeep', { ev: 'step', step: 'upkeep', whose: 'your' }],
    ["At the beginning of each opponent's upkeep", { ev: 'step', step: 'upkeep', whose: 'opponent' }],
    ['At the beginning of each end step', { ev: 'step', step: 'end', whose: 'each' }],
    ['At the beginning of your end step', { ev: 'step', step: 'end', whose: 'your' }],
    ['At the beginning of combat on your turn', { ev: 'step', step: 'beginCombat', whose: 'your' }],
    ['Whenever the moon rises', null],
    // Wordings of events the engine already has.
    ['Whenever a spell or ability an opponent controls targets a permanent you control', { ev: 'becomesTarget', filter: { controller: 'you', zone: 'battlefield' }, whose: 'opponent', oneOrMore: true }],
    ['Whenever a spell or an ability an opponent controls targets a creature you control', { ev: 'becomesTarget', filter: { types: ['creature'], controller: 'you' }, whose: 'opponent', oneOrMore: true }],
    ['Whenever a spell or ability targets ~', { ev: 'becomesTarget', filter: self, oneOrMore: true }],
    ['Whenever a spell or ability an opponent controls targets creatures you control', null],
    ['Whenever ~ becomes the target of a spell or ability', { ev: 'becomesTarget', filter: self }],
    ['Whenever ~ becomes the target of a spell or ability an opponent controls', { ev: 'becomesTarget', filter: self, whose: 'opponent' }],
    ['Whenever a creature you control becomes the target of a spell or ability you control', { ev: 'becomesTarget', filter: { types: ['creature'], controller: 'you' }, whose: 'your' }],
    ['Whenever ~ becomes blocked', { ev: 'becomesBlocked', filter: self }],
    ['Whenever ~ becomes blocked by a creature', { ev: 'becomesBlocked', filter: self, opposing: { types: ['creature'] } }],
    ['Whenever ~ becomes blocked by a creature with power 2 or less', { ev: 'becomesBlocked', filter: self, opposing: { types: ['creature'], power: ['<=', 2] } }],
    ['Whenever ~ blocks a creature', { ev: 'blocks', filter: self, opposing: { types: ['creature'] } }],
    ['Whenever ~ blocks a creature with flying', { ev: 'blocks', filter: self, opposing: { types: ['creature'], keyword: 'flying' } }],
    // What "blocks or becomes blocked by a creature" becomes when its two events are read apart.
    ['Whenever ~ blocks by a creature', { ev: 'blocks', filter: self, opposing: { types: ['creature'] } }],
    ['Whenever ~ blocks creatures', null],
    ['Whenever ~ blocks a Zombie', { ev: 'blocks', filter: self, opposing: { subtypes: ['Zombie'] } }],
    ['Whenever ~ blocks alone', { ev: 'blocks', filter: self, alone: true }],
    ['Whenever equipped creature blocks alone', { ev: 'blocks', subject: 'attached', alone: true }],
    ['Whenever equipped creature attacks alone', { ev: 'attacks', subject: 'attached', alone: true }],
    ['Whenever one or more creatures you control block alone', null],
    ['Whenever another creature untaps', { ev: 'untapped', filter: { types: ['creature'], other: true } }],
    ['Whenever ~ becomes untapped', { ev: 'untapped', filter: self }],
    ['Whenever you mill a creature card with power 4 or greater', { ev: 'mills', whose: 'your', filter: { types: ['creature'], power: ['>=', 4] } }],
    ['When you mill a creature with power 4 or greater', { ev: 'mills', whose: 'your', filter: { types: ['creature'], power: ['>=', 4] } }],
    ['Whenever an opponent mills a land card', { ev: 'mills', whose: 'opponent', filter: { types: ['land'] } }],
    ['Whenever you mill a card', { ev: 'mills', whose: 'your' }],
    ['Whenever you mill one or more creature cards', { ev: 'mills', whose: 'your', oneOrMore: true, filter: { types: ['creature'] } }],
    ['Whenever a creature dealt damage by ~ this turn dies', { ev: 'dies', filter: { types: ['creature'] }, damagedBy: 'self' }],
    ['Whenever a creature dealt combat damage by ~ this turn dies', { ev: 'dies', filter: { types: ['creature'] }, damagedBy: 'self', damagedInCombat: true }],
    ['Whenever a creature dealt combat damage by equipped creature this turn dies', { ev: 'dies', filter: { types: ['creature'] }, damagedBy: 'attached', damagedInCombat: true }],
  ])('%s', (text, expected) => expect(parseWith(trigger, text)).toStrictEqual(expected));

  // The creature on the other side is only read where "that creature" can mean nothing else.
  it.each<[string, TriggerIR]>([
    ['Whenever ~ blocks a creature, tap that creature and put a stun counter on it.', { ev: 'blocks', filter: self, opposing: { types: ['creature'] } }],
    ['Whenever ~ blocks a creature, you gain 1 life.', { ev: 'blocks', filter: self, opposing: { types: ['creature'] } }],
    // "it" first: this creature, or the one it blocks? Only "blocks" is read; the rest is left to the players.
    ['Whenever ~ blocks a creature, it gets -1/-1 until end of turn.', { ev: 'blocks', filter: self }],
    ['Whenever ~ becomes blocked by a creature, put a +1/+1 counter on it.', { ev: 'becomesBlocked', filter: self }],
    // A creature type that is not a common one may be a group's word for several: not read as a filter.
    ['Whenever ~ blocks a Gloomkin creature, you gain 1 life.', { ev: 'blocks', filter: self }],
    ['Whenever ~ becomes blocked by a Gloomkin, you gain 1 life.', { ev: 'becomesBlocked', filter: self }],
  ])('the trigger of: %s', (text, expected) => expect(trigger(lex(text), 0, PLAIN_CTX)?.v).toStrictEqual(expected));

  // Another card of the pool as the subject (named.ts): only a name the pool has, of two words or more.
  const pool = { ...PLAIN_CTX, names: ['Brass Warden', 'Mara, the Quiet', 'Ruin'] };
  it.each<[string, TriggerIR | null]>([
    ['When Brass Warden enters', { ev: 'enters', filter: { name: 'Brass Warden' } }],
    ['When Brass Warden enters the battlefield', { ev: 'enters', filter: { name: 'Brass Warden' } }],
    ['Whenever Mara, the Quiet attacks', { ev: 'attacks', filter: { name: 'Mara, the Quiet' } }],
    ['Whenever a creature named Mara, the Quiet dies', { ev: 'dies', filter: { types: ['creature'], name: 'Mara, the Quiet' } }],
    ['Whenever a creature named Ruin dies', { ev: 'dies', filter: { types: ['creature'], name: 'Ruin' } }],
    ['When Ruin enters', null],
    ['When Tin Sentry enters', null],
    ['Whenever a creature named Tin Sentry dies', null],
  ])('with the names of the pool: %s', (text, expected) => expect(parseWith(trigger, text, pool)).toStrictEqual(expected));
});
