// Trigger conditions: "When ~ enters", "Whenever a creature you control dies", "At the beginning
// of your upkeep" (CR 603.1, 603.2, 603.6, 603.10, 700.4).
import type { ObjectFilter, TriggerIR } from '../../ir.js';
import type { Step } from '../../state.js';
import type { P } from './kit.js';
import { alt, lit, map, opt, seq, word } from './kit.js';
import { filterPhrase, sortFilter } from './filter.js';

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

/** "~ enters", "a creature dies", "another Soldier you control attacks" and the like. */
const objectEvent: P<TriggerIR> = alt<P<TriggerIR>[]>(
  map(seq(subject, word('enters'), theBattlefield, underYourControl), ([f, , , y]) => ({ ev: 'enters' as const, filter: withController(f, y) })),
  map(seq(subject, word('dies')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  map(seq(subject, lit('is put into a graveyard from the battlefield')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  map(seq(subject, lit('is put into your graveyard from the battlefield')), ([f]) => ({ ev: 'dies' as const, filter: f })),
  map(seq(subject, lit('leaves the battlefield')), ([f]) => ({ ev: 'leaves' as const, filter: f })),
  map(seq(subject, word('attacks')), ([f]) => ({ ev: 'attacks' as const, filter: f })),
  map(seq(subject, word('blocks')), ([f]) => ({ ev: 'blocks' as const, filter: f })),
  map(seq(subject, lit('deals combat damage to a player')), ([f]) => ({ ev: 'dealsDamage' as const, filter: f, whose: 'each' as const, combat: true as const })),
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
  map(seq(whoseWord, word('draw', 'draws'), lit('a card')), ([w]) => ({ ev: 'draws' as const, whose: w })),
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
  map(seq(word('when', 'whenever'), alt(objectEvent, playerEvent)), ([, e]) => e),
  map(seq(word('at'), stepEvent), ([, e]) => e),
);
