// What the ability IR (ir.ts) cannot yet express, found while building the text compiler. Each
// entry: what is missing, an invented example of the wording, how often the group's cards use it
// (the survey of 1,482 abilities on 665 homemade cards; counts are of abilities whose text shows the
// wording, so they are approximate), and what the compiler does with it today. The engine core
// owns ir.ts; this list is the request. Until a gap is closed the ability compiles as partial (the
// unread clause becomes a step the players carry out) or as unread, never as a guess.

export interface IrGap {
  id: string;
  what: string;
  /** Invented wording that shows the gap. */
  example: string;
  /** Abilities in the survey that use it (approximate). */
  survey: number;
  /** What the compiler produces meanwhile. */
  compiledAs: string;
  /** The example is an instant's or sorcery's text. */
  spell?: true;
}

export const IR_GAPS: readonly IrGap[] = [
  {
    id: 'player-subject',
    what: 'A player found by the event or by a target as the subject of a step: "that player", "that opponent", "target opponent", "defending player" doing something (draws, discards, sacrifices). PlayerRef has targetPlayer and defendingPlayer for a few ops but no bound player ("that player") and no "target opponent" (a player target restricted to opponents).',
    example: 'Whenever ~ deals combat damage to a player, that player discards a card.',
    survey: 40,
    compiledAs: 'partial: the clause is a manual step',
  },
  {
    id: 'pay-unless',
    what: 'An optional or forced payment inside an effect: "you may pay {2}. If you do, ...", "... unless that player pays {1}" (CR 118.12). No StepIR pays a cost.',
    example: 'When ~ enters, you may pay {1}{G}. If you do, create a Treasure token.',
    survey: 35,
    compiledAs: 'partial: "pay ..." is a manual step inside the may',
  },
  {
    id: 'conditional-replacement',
    what: 'A condition on a replacement effect, chiefly "~ enters tapped unless you control ..." (CR 614.1c, 614.12). ReplacementIR has no condition.',
    example: '~ enters tapped unless you control two or more other lands.',
    survey: 28,
    compiledAs: 'partial: entersTapped is kept out and the whole line is a manual replacement',
  },
  {
    id: 'activation-conditions',
    what: 'Activation restrictions other than sorcery timing and once per turn: "Activate only if ...", "Activate only during your turn", "only once each turn and only as a sorcery" combined with a condition (CR 602.5).',
    example: '{T}: Draw a card. Activate only if you control three or more artifacts.',
    survey: 28,
    compiledAs: 'partial: the restriction sentence is a manual step',
  },
  {
    id: 'trigger-limit',
    what: 'A trigger that fires only once each turn, or only on the first spell or card each turn (CR 603.2h).',
    example: 'Whenever you draw your first card each turn, scry 1. This ability triggers only once each turn.',
    survey: 30,
    compiledAs: 'unread when the trigger names the first card or spell; partial (a manual step) for the limit sentence',
  },
  {
    id: 'library-look',
    spell: true,
    what: 'Looking at, revealing or exiling the top N cards of a library and choosing among them; "exile the top card, you may play it this turn" (impulse draw).',
    example: 'Look at the top three cards of your library. Put one of them into your hand and the rest on the bottom in any order.',
    survey: 26,
    compiledAs: 'unread, or partial when other clauses are read',
  },
  {
    id: 'one-shot-rules',
    spell: true,
    what: 'Rule changes made by a resolving effect for a duration: "target creature can\'t block this turn", "it doesn\'t untap during its controller\'s next untap step". RuleModIR exists only as a static ability, with no duration step.',
    example: "Tap target creature. It doesn't untap during its controller's next untap step.",
    survey: 17,
    compiledAs: 'partial: manual step',
  },
  {
    id: 'attached-trigger-subject',
    what: 'A trigger whose subject is the equipped or enchanted creature ("Whenever equipped creature attacks"). TriggerIR.filter cannot say "the permanent this is attached to".',
    example: 'Whenever equipped creature deals combat damage to a player, draw a card.',
    survey: 17,
    compiledAs: 'unread',
  },
  {
    id: 'prevent-damage',
    spell: true,
    what: 'Preventing damage as a one-shot step or shield (CR 615). ReplacementIR has prevent, but no step creates a prevention shield for a duration.',
    example: 'Prevent all combat damage that would be dealt this turn.',
    survey: 15,
    compiledAs: 'partial or unread',
  },
  {
    id: 'two-types-in-filter',
    what: 'A filter needing all of several card types or subtypes at once ("artifact creature", "Human Soldier"): ObjectFilter.types and subtypes are alternatives (any of).',
    example: 'Other artifact creatures you control get +1/+1.',
    survey: 14,
    compiledAs: 'the filter is refused, so the ability is unread or partial',
  },
  {
    id: 'copy',
    what: 'Copying a spell or a permanent, token copies (CR 707).',
    example: 'When ~ enters, create a token that\'s a copy of target creature you control.',
    survey: 14,
    compiledAs: 'none (an unread target) or partial',
  },
  {
    id: 'keyword-actions',
    what: 'Keyword actions with no step: proliferate, transform, explore, connive, amass, populate, adapt and similar (CR 701).',
    example: 'Whenever ~ attacks, proliferate.',
    survey: 12,
    compiledAs: 'partial: manual step',
  },
  {
    id: 'other-cr-keywords',
    what: 'CR keyword abilities not in KeywordId: riot, devoid, horsemanship, melee, storm, kicker, suspend, cycling, escape, renown, vanishing, spectacle, ascend and others (CR 702).',
    example: 'Riot',
    survey: 13,
    compiledAs: 'unread, with why naming the keyword',
  },
  {
    id: 'blocked-and-other-trigger-events',
    what: 'Trigger events with no TriggerIR.ev: becomes blocked, becomes untapped, "whenever you attack", "one or more creatures attack", "kills a creature", "enters or attacks" (two events in one trigger).',
    example: 'Whenever ~ becomes blocked, it gets +2/+0 until end of turn.',
    survey: 30,
    compiledAs: 'unread',
  },
  {
    id: 'where-x',
    spell: true,
    what: 'X defined in a later clause ("where X is ...") and amounts multiplied by a count other than one ("two damage for each ..."): Quantity has no product and no forward definition.',
    example: 'Create X 1/1 green Saproling creature tokens, where X is the number of lands you control.',
    survey: 18,
    compiledAs: 'partial: the definition is a manual step',
  },
  {
    id: 'chosen-object-ref',
    what: 'An object a player chooses as the effect resolves ("each opponent sacrifices a creature", "choose a creature an opponent controls"): Ref has no chosen-by-a-player object.',
    example: 'When ~ enters, each opponent sacrifices a creature.',
    survey: 7,
    compiledAs: 'partial: manual step',
  },
  {
    id: 'defending-player-filter',
    what: 'A filter on what the defending player controls ("creatures defending player controls"): ObjectFilter.controller is you, opponent or any.',
    example: "Whenever ~ attacks, tap target creature defending player controls.",
    survey: 8,
    compiledAs: 'none (an unread target)',
  },
  {
    id: 'cant-be-countered-and-additional-costs',
    spell: true,
    what: '"This spell can\'t be countered" and additional costs to cast ("As an additional cost to cast ~, sacrifice a creature", CR 601.2b, 601.2f).',
    example: 'As an additional cost to cast ~, discard a card.',
    survey: 12,
    compiledAs: 'unread: none of it is read, so a cost is never mistaken for an effect',
  },
  {
    id: 'mana-that-lasts',
    what: 'Mana that does not empty between steps (CR 106.4): AddMana has no persistence flag.',
    example: "{T}: Add {R}. You don't lose this mana as steps and phases end.",
    survey: 6,
    compiledAs: 'partial (the addMana step is read, the rest manual)',
  },
  {
    id: 'sagas',
    what: 'Saga chapters (CR 714): lore counters and chapter abilities.',
    example: 'I — Create a 1/1 white Soldier creature token.',
    survey: 5,
    compiledAs: 'unread',
  },
  {
    id: 'enchant-player',
    what: '"Enchant player" and "hexproof from"/"protection from everything": the keyword filter is an ObjectFilter and cannot name players or all things.',
    example: 'Enchant player',
    survey: 3,
    compiledAs: 'unread',
  },
  {
    id: 'random-and-choice',
    spell: true,
    what: 'Random results (coin flips, dice, "at random") and "your choice of" grants.',
    example: 'Flip a coin. If you win the flip, draw two cards.',
    survey: 13,
    compiledAs: 'partial or unread',
  },
];
