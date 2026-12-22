// Conditions: an intervening "if" (CR 603.4), "as long as" (CR 611.3a) and "if ..., ..." inside an
// effect (CR 608.2c).
import type { Comparison, ConditionIR, Happening, ObjectFilter, Ref } from '../../ir.js';
import type { P } from './kit.js';
import { alt, lit, map, number, opt, seq, tok, word } from './kit.js';
import { filterPhrase, sortFilter } from './filter.js';
import { keywordName } from './vocab.js';
import { namedCondition } from './named.js';

const atLeast: P<[Comparison, number]> = alt(
  map(seq(number, lit('or more')), ([n]) => ['>=', n] as [Comparison, number]),
  map(seq(lit('at least'), number), ([, n]) => ['>=', n] as [Comparison, number]),
  map(seq(number, lit('or fewer')), ([n]) => ['<=', n] as [Comparison, number]),
);

const cmpWords: P<Comparison> = alt(
  map(alt(lit('or greater'), lit('or more')), () => '>=' as const),
  map(alt(lit('or less'), lit('or fewer')), () => '<=' as const),
);

/** What "is" and "has" say of an object, as the filter it must fit. */
const isA: P<ObjectFilter> = alt<P<ObjectFilter>[]>(
  map(word('tapped'), () => ({ tapped: true })),
  map(word('untapped'), () => ({ tapped: false })),
  map(word('attacking'), () => ({ attacking: true })),
  map(word('blocking'), () => ({ blocking: true })),
  map(lit('a token'), () => ({ token: true })),
  map(word('legendary'), () => ({ supertypes: ['legendary' as const] })),
  // "a land card", "an Equipment", "a legendary creature": the zone a noun implies is not part of what it is.
  map(seq(word('a', 'an'), filterPhrase), ([, f]) => {
    if (f.plural) return null;
    const { zone: _z, ...rest } = f.f;
    return sortFilter(rest);
  }),
);
const hasA: P<ObjectFilter> = alt<P<ObjectFilter>[]>(
  map(keywordName, (kw) => ({ keyword: kw })),
  map(seq(word('power', 'toughness'), number, cmpWords), ([s, n, c]) => (s === 'power' ? { power: [c, n] } : { toughness: [c, n] }) as ObjectFilter),
  map(seq(lit('mana value'), number, cmpWords), ([, n, c]) => ({ manaValue: [c, n] }) as ObjectFilter),
);

const SELF: Ref = { t: 'self' };
const IT: Ref = { t: 'it' };
const counterKind: P<string> = tok((tk) => (tk.k === 'pt' ? tk.p + '/' + tk.t : tk.k === 'word' && !['counter', 'counters', 'a', 'an'].includes(tk.w) && tk.n === undefined ? tk.w : null));
const onIt = seq(word('counter', 'counters'), opt(seq(word('on'), alt(word('it'), lit('~')))));

/** "~ is tapped", "~ has flying", "~ has three or more charge counters on it". */
const aboutSelf: P<ConditionIR> = alt<P<ConditionIR>[]>(
  map(seq(lit('~'), word('is'), isA), ([, , filter]) => ({ c: 'is' as const, what: SELF, filter })),
  map(seq(lit('~ has'), atLeast, counterKind, onIt), ([, n, kind]) => ({ c: 'compare' as const, a: { countersOn: SELF, kind }, cmp: n[0], b: n[1] })),
  map(seq(lit('~ has'), word('a', 'an'), counterKind, onIt), ([, , kind]) => ({ c: 'compare' as const, a: { countersOn: SELF, kind }, cmp: '>=' as const, b: 1 })),
  map(seq(lit('~ has'), hasA), ([, filter]) => ({ c: 'is' as const, what: SELF, filter })),
);

/** "~ has first strike as long as it has a +1/+1 counter on it": in a static ability "it" is the card. */
const aboutSelfAsIt: P<ConditionIR> = alt<P<ConditionIR>[]>(
  map(seq(lit('it has'), atLeast, counterKind, onIt), ([, n, kind]) => ({ c: 'compare' as const, a: { countersOn: SELF, kind }, cmp: n[0], b: n[1] })),
  map(seq(lit('it has'), word('a', 'an'), counterKind, onIt), ([, , kind]) => ({ c: 'compare' as const, a: { countersOn: SELF, kind }, cmp: '>=' as const, b: 1 })),
);

const itWords: P<Ref> = alt<P<Ref>[]>(
  map(seq(word('that'), word('creature', 'card', 'permanent', 'spell', 'land', 'artifact', 'token')), () => IT),
  map(lit('enchanted (creature|permanent|land|artifact)'), () => ({ t: 'enchanted' as const })),
  map(lit('equipped creature'), () => ({ t: 'equipped' as const })),
);

/** "it's an Equipment", "that creature has flying", "it has two or more +1/+1 counters on it": only inside an effect. */
const aboutIt: P<ConditionIR> = alt<P<ConditionIR>[]>(
  // "it's a commander or legendary creature": a commander (CR 903.3), or else what the rest says.
  map(seq(word("it's", 'its'), lit('a commander or'), opt(word('a', 'an')), filterPhrase), ([, , , f]) => (f.plural ? null : {
    c: 'any' as const,
    conds: [{ c: 'is' as const, what: IT, filter: { commander: true } }, { c: 'is' as const, what: IT, filter: sortFilter((({ zone: _z, ...rest }) => rest)(f.f)) }],
  })),
  // "If you discard a nonland card this way", "if a nonland card was discarded this way": the card the instruction before moved.
  map(seq(alt(lit('you discard'), lit('you discarded')), isA, lit('this way')), ([, filter]) => ({ c: 'is' as const, what: IT, filter })),
  map(seq(isA, lit('was discarded this way')), ([filter]) => ({ c: 'is' as const, what: IT, filter })),
  map(seq(word("it's", 'its'), isA), ([, filter]) => ({ c: 'is' as const, what: IT, filter })),
  map(seq(alt(map(lit('it is'), () => IT), map(seq(itWords, word('is', 'was')), ([r]) => r)), isA), ([what, filter]) => ({ c: 'is' as const, what, filter })),
  map(seq(alt(map(lit('it has'), () => IT), map(seq(itWords, word('has', 'had')), ([r]) => r)), atLeast, counterKind, onIt),
    ([what, n, kind]) => ({ c: 'compare' as const, a: { countersOn: what, kind }, cmp: n[0], b: n[1] })),
  map(seq(alt(map(lit('it has'), () => IT), map(seq(itWords, word('has')), ([r]) => r)), hasA), ([what, filter]) => ({ c: 'is' as const, what, filter })),
);

const aOrN = alt(map(seq(atLeast, filterPhrase), ([n, f]) => ({ n, f: f.f })), map(seq(word('a', 'an', 'another'), filterPhrase), ([a, f]) => (f.plural ? null : { n: undefined, f: a === 'another' ? sortFilter({ ...f.f, other: true }) : f.f })));
const controls = (filter: ObjectFilter, n: [Comparison, number] | undefined): ConditionIR => (n ? { c: 'controls', filter, n } : { c: 'controls', filter });
const theirs = (f: ObjectFilter): ObjectFilter => sortFilter({ ...f, controller: 'opponent' });

const ordinal: P<number> = alt(map(word('first'), () => 1), map(word('second'), () => 2), map(word('third'), () => 3), map(word('fourth'), () => 4));
const youHave = alt(lit("you've"), lit('you have'), word('you'));
const spellKind: P<'spell' | 'noncreatureSpell'> = alt(map(lit('noncreature (spell|spells)'), () => 'noncreatureSpell' as const), map(word('spell', 'spells'), () => 'spell' as const));
const once = (what: Happening, who: 'you' | 'opponent' | 'anyone'): ConditionIR => ({ c: 'happened', what, who });

/** What happened earlier this turn (state.ts TurnLog). */
const thisTurn: P<ConditionIR> = alt<P<ConditionIR>[]>(
  map(seq(youHave, word('cast'), word('a', 'an'), spellKind, lit('this turn')), ([, , , what]) => once(what, 'you')),
  map(seq(youHave, word('cast'), atLeast, spellKind, lit('this turn')), ([, , n, what]) => ({ ...once(what, 'you'), n })),
  map(seq(alt(lit("you haven't cast"), lit('you have not cast')), word('a', 'an'), spellKind, lit('this turn')), ([, , what]) => ({ c: 'not' as const, cond: once(what, 'you') })),
  map(seq(lit('an opponent cast'), word('a', 'an'), spellKind, lit('this turn')), ([, , what]) => once(what, 'opponent')),
  map(seq(lit('an opponent'), opt(word('has')), lit('lost life this turn')), () => once('lifeLost', 'opponent')),
  map(seq(youHave, lit('lost life this turn')), () => once('lifeLost', 'you')),
  map(seq(youHave, lit('gained life this turn')), () => once('lifeGained', 'you')),
  map(seq(youHave, word('gained'), atLeast, lit('life this turn')), ([, , n]) => ({ ...once('lifeGained', 'you'), n })),
  map(lit('a creature died this turn'), () => once('creatureDied', 'anyone')),
  map(lit('a creature you (control|controlled) died this turn'), () => once('creatureDied', 'you')),
  map(seq(youHave, word('attacked'), opt(lit('with a creature')), lit('this turn')), () => once('attack', 'you')),
  map(seq(youHave, lit('attacked with'), atLeast, lit('creatures this turn')), ([, , n]) => ({ ...once('attack', 'you'), n })),
  map(lit('no creatures attacked this turn'), () => ({ c: 'not' as const, cond: once('attack', 'anyone') })),
  map(lit('~ attacked this turn'), () => ({ c: 'attacked' as const, what: SELF })),
  map(alt(lit("~ didn't attack this turn"), lit('~ did not attack this turn')), () => ({ c: 'not' as const, cond: { c: 'attacked' as const, what: SELF } })),
);
export { ordinal };

/** The condition itself, after "if" or "as long as". */
export const condition: P<ConditionIR> = alt<P<ConditionIR>[]>(
  // "you control Brass Warden", "you control both Brass Warden and Tin Sentry": cards of the pool by name (named.ts).
  namedCondition,
  // "you control a Forest or an Island": either (CR 608.2c reads "or" as it is written).
  map(seq(lit('you control'), aOrN, word('or'), aOrN), ([, a, , b]) => ({ c: 'any' as const, conds: [controls(a.f, a.n), controls(b.f, b.n)] })),
  map(seq(lit('you control'), atLeast, filterPhrase), ([, n, f]) => ({ c: 'controls' as const, filter: f.f, n })),
  map(seq(lit('you control no'), filterPhrase), ([, f]) => ({ c: 'not' as const, cond: { c: 'controls' as const, filter: f.f } })),
  map(seq(alt(lit("you don't control"), lit('you do not control')), word('a', 'an', 'any'), filterPhrase), ([, , f]) => ({ c: 'not' as const, cond: { c: 'controls' as const, filter: f.f } })),
  map(seq(lit('you control'), word('a', 'an'), filterPhrase), ([, , f]) => ({ c: 'controls' as const, filter: f.f })),
  map(seq(lit('you control another'), filterPhrase), ([, f]) => ({ c: 'controls' as const, filter: sortFilter({ ...f.f, other: true }) })),
  map(seq(lit('you control'), filterPhrase), ([, f]) => (f.plural ? null : { c: 'controls' as const, filter: f.f })),
  map(seq(lit('an opponent controls'), atLeast, filterPhrase), ([, n, f]) => ({ c: 'controls' as const, filter: theirs(f.f), n })),
  map(seq(lit('an opponent controls'), word('a', 'an'), filterPhrase), ([, , f]) => (f.plural ? null : { c: 'controls' as const, filter: theirs(f.f) })),
  map(lit("it's your turn"), () => ({ c: 'yourTurn' as const })),
  map(lit('it is your turn'), () => ({ c: 'yourTurn' as const })),
  map(lit("it's not your turn"), () => ({ c: 'not' as const, cond: { c: 'yourTurn' as const } })),
  map(lit('it is not your turn'), () => ({ c: 'not' as const, cond: { c: 'yourTurn' as const } })),
  map(seq(lit('you have'), number, lit('or more life')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '>=' as const, b: n })),
  map(seq(lit('you have'), number, lit('or less life')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '<=' as const, b: n })),
  map(seq(lit('your life total is'), number, lit('or greater')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '>=' as const, b: n })),
  map(seq(lit('your life total is'), number, lit('or less')), ([, n]) => ({ c: 'compare' as const, a: { lifeOf: 'you' as const }, cmp: '<=' as const, b: n })),
  map(seq(lit('you have'), atLeast, alt(lit('cards in hand'), lit('cards in your hand'))), ([, n]) => ({ c: 'compare' as const, a: { cards: 'hand' as const, of: 'you' as const }, cmp: n[0], b: n[1] })),
  map(seq(lit('there are'), atLeast, lit('cards in your graveyard')), ([, n]) => ({ c: 'compare' as const, a: { cards: 'graveyard' as const, of: 'you' as const }, cmp: n[0], b: n[1] })),
  aboutSelf,
  thisTurn,
);

/** A condition inside an effect, which may also speak of "it" (CR 608.2c). */
export const effectCondition: P<ConditionIR> = alt(condition, aboutIt);

/** "if <condition>" or "as long as <condition>". */
export const ifCond: P<ConditionIR> = map(seq(word('if'), condition), ([, c]) => c);
export const effectIf: P<ConditionIR> = map(seq(word('if'), effectCondition), ([, c]) => c);
export const asLongAs: P<ConditionIR> = map(seq(lit('as long as'), alt(condition, aboutSelfAsIt)), ([, c]) => c);
