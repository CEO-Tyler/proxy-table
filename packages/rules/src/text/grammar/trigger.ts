// Trigger conditions: "When ~ enters", "Whenever a creature you control dies", "At the beginning
// of your upkeep" (CR 603.1, 603.2, 603.6, 603.10, 700.4).
import type { ObjectFilter, TriggerIR } from '../../ir.js';
import type { Step } from '../../state.js';
import type { P } from './kit.js';
import { alt, lit, map, opt, seq, word } from './kit.js';
import { filterPhrase, sortFilter } from './filter.js';
import { ordinal } from './condition.js';

const SELF: ObjectFilter = { nameIsSelf: true };

/** The object a trigger is about: "~", or "a(nother) <filter>". */
const subject: P<ObjectFilter> = alt<P<ObjectFilter>[]>(
  map(lit('~'), () => SELF),
  map(seq(word('a', 'an'), filterPhrase), ([, f]) => (f.plural ? null : f.f)),
  map(seq(word('another'), filterPhrase), ([, f]) => (f.plural ? null : sortFilter({ ...f.f, other: true }))),
);

const underYourControl = opt(lit('under your control'));
const theBattlefield = opt(lit('the battlefield'));

const withController = (f: ObjectFilter, yours: unknown): ObjectFilter =>
  (yours === undefined ? f : sortFilter({ ...f, controller: 'you' }));

/** What an event is about, as the part of the trigger it fills in. */
type About = Pick<TriggerIR, 'filter' | 'oneOrMore' | 'subject'>;

/** "equipped creature", "enchanted creature": whatever the source is attached to. */
const attachedSubject: P<About> = map(alt(lit('equipped creature'), lit('enchanted (creature|permanent|land|artifact)')), () => ({ subject: 'attached' as const }));

/** "one or more creatures you control": once however many did it at the same time (CR 603.2c). */
const groupSubject: P<About> = map(seq(lit('one or more'), filterPhrase), ([, f]) => ({ filter: f.f, oneOrMore: true as const }));

/** Events whose subject is the attached permanent or a group; the verbs may be plural. */
const aboutEvent: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(seq(alt(attachedSubject, groupSubject), word('enters', 'enter'), theBattlefield, underYourControl), ([a, , , y]) =>
    (a.subject ? null : { ev: 'enters' as const, ...a, ...(y === undefined || !a.filter ? {} : { filter: withController(a.filter, y) }) })),
  map(seq(alt(attachedSubject, groupSubject), word('dies', 'die')), ([a]) => ({ ev: 'dies' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), lit('(attacks|attack) alone')), ([a]) => (a.oneOrMore ? null : { ev: 'attacks' as const, ...a, alone: true as const })),
  map(seq(alt(attachedSubject, groupSubject), word('attacks', 'attack')), ([a]) => ({ ev: 'attacks' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), word('blocks', 'block')), ([a]) => ({ ev: 'blocks' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), lit('(becomes|become) blocked')), ([a]) => ({ ev: 'becomesBlocked' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), lit('(becomes|become) tapped')), ([a]) => ({ ev: 'tapped' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), lit('(deals|deal) combat damage to a player')), ([a]) => ({ ev: 'dealsDamage' as const, ...a, whose: 'each' as const, combat: true as const })),
  map(seq(alt(attachedSubject, groupSubject), lit('(deals|deal) combat damage to an opponent')), ([a]) => ({ ev: 'dealsDamage' as const, ...a, whose: 'opponent' as const, combat: true as const })),
  map(seq(alt(attachedSubject, groupSubject), lit('(deals|deal) combat damage')), ([a]) => ({ ev: 'dealsDamage' as const, ...a, combat: true as const })),
  map(seq(alt(attachedSubject, groupSubject), lit('(deals|deal) damage')), ([a]) => ({ ev: 'dealsDamage' as const, ...a })),
  map(seq(alt(attachedSubject, groupSubject), lit('is dealt damage')), ([a]) => ({ ev: 'dealtDamage' as const, ...a })),
  // "Whenever you attack": one or more creatures you control attack (CR 508.1).
  map(alt(lit('you attack with one or more creatures'), lit('you attack')), () => ({ ev: 'attacks' as const, filter: { types: ['creature' as const], controller: 'you' as const }, oneOrMore: true as const })),
);

/** "~ enters", "a creature dies", "another Soldier you control attacks" and the like. */
const objectEvent: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(seq(subject, lit('attacks alone')), ([f]) => ({ ev: 'attacks' as const, filter: f, alone: true as const })),
  map(seq(subject, lit('becomes blocked')), ([f]) => ({ ev: 'becomesBlocked' as const, filter: f })),
  map(seq(subject, lit('becomes untapped')), ([f]) => ({ ev: 'untapped' as const, filter: f })),
  map(seq(subject, word('transforms')), ([f]) => ({ ev: 'transforms' as const, filter: f })),
  map(seq(subject, word('enters'), theBattlefield, underYourControl), ([f, , , y]) => ({ ev: 'enters' as const, filter: withController(f, y) })),
  map(seq(subject, word('dies')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  // "a creature dealt damage by ~ this turn dies" (CR 603.10a looks back at the turn).
  map(seq(word('a', 'an'), filterPhrase, lit('dealt damage by'), alt(map(lit('~'), () => 'self' as const), map(lit('(equipped|enchanted) creature'), () => 'attached' as const)), lit('this turn dies')),
    ([, f, , by]) => (f.plural ? null : { ev: 'dies' as const, filter: sortFilter((({ zone: _z, ...rest }) => rest)(f.f)), damagedBy: by })),
  map(seq(subject, lit('is put into a graveyard from the battlefield')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  map(seq(subject, lit('is put into your graveyard from the battlefield')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  map(seq(subject, lit('leaves the battlefield')), ([f]) => ({ ev: 'leaves' as const, filter: f })),
  map(seq(subject, word('attacks')), ([f]) => ({ ev: 'attacks' as const, filter: f })),
  map(seq(subject, word('blocks')), ([f]) => ({ ev: 'blocks' as const, filter: f })),
  map(seq(subject, lit('deals combat damage to a player')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, whose: 'each' as const, combat: true as const })),
  // "deals (combat) damage to a creature": what was dealt the damage.
  map(seq(subject, lit('deals'), opt(word('combat')), lit('damage to'), word('a', 'an'), filterPhrase), ([f, , combat, , , v]) => {
    if (v.plural) return null;
    const { zone: _z, ...victim } = v.f;
    return { ev: 'dealsDamage' as const, filter: f, ...(combat ? { combat: true as const } : {}), victim: sortFilter(victim) };
  }),
  map(seq(subject, lit('deals combat damage to an opponent')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, whose: 'opponent' as const, combat: true as const })),
  map(seq(subject, lit('deals combat damage')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, combat: true as const })),
  map(seq(subject, lit('deals damage to a player')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, whose: 'each' as const })),
  map(seq(subject, lit('deals damage to an opponent')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, whose: 'opponent' as const })),
  map(seq(subject, lit('deals damage')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f })),
  map(seq(subject, lit('is dealt damage')), ([f]) => ({ ev: 'dealtDamage' as const, filter: f })),
  map(seq(subject, lit('becomes the target of a spell or ability')), ([f]) => ({ ev: 'becomesTarget' as const, filter: f })),
  map(seq(subject, lit('becomes tapped')), ([f]) => ({ ev: 'tapped' as const, filter: f })),
);

const whoseWord: P<'your' | 'opponent' | 'each'> = alt(
  map(word('you'), () => 'your' as const),
  map(lit('an opponent'), () => 'opponent' as const),
  map(lit('a player'), () => 'each' as const),
);

/** "you cast an instant or sorcery spell", "an opponent draws a card", "you gain life". */
const playerEvent: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(lit('you cast ~'), () => ({ ev: 'cast' as const, filter: SELF, whose: 'your' as const })),
  map(seq(whoseWord, word('cast', 'casts'), word('a', 'an'), filterPhrase), ([w, , , f]) => {
    const filter: ObjectFilter = { ...f.f };
    if (filter.zone !== 'stack') return null;
    delete filter.zone;
    return Object.keys(filter).length === 0 ? { ev: 'cast' as const, whose: w } : { ev: 'cast' as const, filter: sortFilter(filter), whose: w };
  }),
  // "you cast your second spell each turn", "an opponent casts their first spell each turn".
  map(seq(whoseWord, word('cast', 'casts', 'play', 'plays'), word('your', 'their'), ordinal, word('spell'), alt(lit('each turn'), lit('in a turn'), lit('of a turn'), lit('of the turn'), lit('this turn'))),
    ([w, , , nth]) => ({ ev: 'cast' as const, whose: w, nth })),
  map(seq(whoseWord, word('draw', 'draws'), lit('a card')), ([w]) => ({ ev: 'draws' as const, whose: w })),
  // "you mill one or more land cards": once for the cards milled together (CR 603.2c, 701.17).
  map(seq(whoseWord, word('mill', 'mills'), lit('one or more'), filterPhrase), ([w, , , f]) => {
    if (!f.plural) return null;
    const { zone: _zone, ...kind } = f.f;
    return { ev: 'mills' as const, whose: w, oneOrMore: true as const, ...(Object.keys(kind).length > 0 ? { filter: kind } : {}) };
  }),
  map(seq(whoseWord, word('gain', 'gains'), word('life')), ([w]) => ({ ev: 'gainsLife' as const, whose: w })),
);

const stepName: P<Step> = alt<P<Step>[]>(
  map(word('upkeep'), () => 'upkeep' as const),
  map(lit('draw step'), () => 'draw' as const),
  map(lit('end step'), () => 'end' as const),
  map(lit('precombat main phase'), () => 'main1' as const),
  map(lit('first main phase'), () => 'main1' as const),
  map(lit('postcombat main phase'), () => 'main2' as const),
);

const whoseStep: P<'your' | 'each' | 'opponent'> = alt(
  map(lit("each player's"), () => 'each' as const),
  map(lit("each opponent's"), () => 'opponent' as const),
  map(lit('each opponent'), () => 'opponent' as const),
  map(lit("an opponent's"), () => 'opponent' as const),
  map(word('your'), () => 'your' as const),
  map(word('each'), () => 'each' as const),
  map(word('the'), () => 'each' as const),
);

/** "the beginning of your upkeep", "the beginning of combat on your turn", "the end of combat". */
const stepEvent: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(seq(lit('the beginning of'), whoseStep, stepName), ([, w, s]) => ({ ev: 'step' as const, step: s, whose: w })),
  map(lit('the beginning of combat on your turn'), () => ({ ev: 'step' as const, step: 'beginCombat' as const, whose: 'your' as const })),
  map(lit('the beginning of each combat'), () => ({ ev: 'step' as const, step: 'beginCombat' as const, whose: 'each' as const })),
  map(lit('the end of combat'), () => ({ ev: 'step' as const, step: 'endCombat' as const, whose: 'each' as const })),
);

/** The whole trigger: "When/Whenever <event>" or "At <step>", without the comma. */
export const trigger: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(seq(word('when', 'whenever'), alt(aboutEvent, objectEvent, playerEvent)), ([, e]) => e),
  map(seq(word('at'), stepEvent), ([, e]) => e),
);
