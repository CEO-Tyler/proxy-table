// What the ability IR (ir.ts) cannot yet express, or the text reader cannot yet reach. Each entry:
// what is missing, an invented example of the wording, about how many of the group's abilities use
// it (from the survey of 1,482 abilities on 665 homemade cards; after Stage 4 the counts are
// estimates of what is left of each family), and what the compiler does with it today. Until a
// gap is closed the ability compiles as partial (the unread clause becomes a step the players
// carry out) or as unread, never as a guess. Closed in Stage 4: payments inside an effect, enters
// tapped unless a condition, activation conditions and limits, trigger limits, looking at the top
// cards, playing exiled cards, one-shot rule changes on objects, the attached creature as a
// trigger's subject, two types at once in a filter, token copies, transform, sacrifices chosen by
// a player, "can't be countered", fixed additional costs, and several trigger events.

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
    id: 'group-payments',
    what: 'A payment by a group, or one with a choice in it: "each opponent may pay {2}", "any player may pay", "pay {X}" inside an effect (CR 118.12). StepIR pay names one player and a fixed cost.',
    example: 'When ~ enters, each opponent may pay {2}. If no one does, draw a card.',
    survey: 6,
    compiledAs: 'partial: the payment is a manual step',
  },
  {
    id: 'conditional-replacement',
    what: 'A replacement whose "unless" is an action or a choice, not a state of the game: "~ enters tapped unless you pay 2 life", "unless you reveal a card" (CR 614.1c). ReplacementIR.unless is a condition.',
    example: '~ enters tapped unless you reveal a Forest card from your hand.',
    survey: 9,
    compiledAs: 'partial: entersTapped is kept out and the whole line is a manual replacement',
  },
  {
    id: 'activation-conditions',
    what: 'Activation restrictions about what happened earlier in the turn or about a step: "Activate only if you attacked this turn", "only during combat" (CR 602.5). ConditionIR has no history.',
    example: '{T}: Draw a card. Activate only if you attacked with a creature this turn.',
    survey: 12,
    compiledAs: 'partial: the restriction sentence is a manual step',
  },
  {
    id: 'trigger-limit',
    what: 'A trigger on the first, second or Nth event of a turn ("your first card each turn", "your second spell each turn", CR 603.2h). The sentence "This ability triggers only once each turn" is read.',
    example: 'Whenever you draw your first card each turn, scry 1.',
    survey: 14,
    compiledAs: 'unread',
  },
  {
    id: 'library-look',
    spell: true,
    what: 'Revealing cards until one of a kind turns up, and looking at an opponent\'s library or hand. dig and impulse cover a fixed number from the top of your own library.',
    example: 'Reveal cards from the top of your library until you reveal a creature card. Put that card into your hand and the rest on the bottom of your library in a random order.',
    survey: 8,
    compiledAs: 'unread, or partial when other clauses are read',
  },
  {
    id: 'one-shot-rules',
    spell: true,
    what: 'Rule changes about players made by a resolving effect: "players can\'t gain life this turn", "you may play an additional land this turn". StepIR rule covers objects (can\'t block, can\'t be blocked, doesn\'t untap).',
    example: "Players can't gain life this turn.",
    survey: 5,
    compiledAs: 'unread or partial: manual step',
  },
  {
    id: 'copy',
    spell: true,
    what: 'Copying a spell or ability (CR 707.10) and copies with changes ("except it\'s a 1/1"). A plain token copy of an object is read (TokenSpec.copyOf).',
    example: 'Copy target instant or sorcery spell. You may choose new targets for the copy.',
    survey: 8,
    compiledAs: 'unread or partial',
  },
  {
    id: 'keyword-actions',
    what: 'Keyword actions with no step: proliferate, explore, connive, amass, populate, adapt and similar (CR 701). Transform has a step.',
    example: 'Whenever ~ attacks, proliferate.',
    survey: 10,
    compiledAs: 'partial: manual step',
  },
  {
    id: 'other-cr-keywords',
    what: 'CR keyword abilities not in KeywordId: riot, melee, storm, kicker, suspend, escape, renown, vanishing, spectacle, ascend, crew, cascade and others (CR 702).',
    example: 'Riot',
    survey: 10,
    compiledAs: 'unread, with why naming the keyword',
  },
  {
    id: 'other-trigger-events',
    what: 'Trigger events with no TriggerIR.ev or two at once: "blocks or becomes blocked", "enters or dies", a creature dealt damage by the source dying, "whenever you sacrifice", "whenever a counter is put on". (Enters-or-attacks, becomes blocked, attacks alone, "whenever you attack", "one or more" and the attached creature as subject are read.)',
    example: 'Whenever you sacrifice a permanent, put a +1/+1 counter on ~.',
    survey: 14,
    compiledAs: 'unread',
  },
  {
    id: 'chosen-object-ref',
    what: 'An object a player chooses as the effect resolves without targeting ("choose a creature an opponent controls", "a creature of your choice"): Ref has no chosen-by-a-player object. Sacrifices chosen by a player are read (playerSacrifices).',
    example: 'When ~ enters, choose a creature an opponent controls. Destroy it.',
    survey: 5,
    compiledAs: 'partial: manual step',
  },
  {
    id: 'additional-cost-choices',
    spell: true,
    what: 'Additional and alternative costs with a choice in them ("sacrifice a creature or pay 3 life", "you may pay {0} rather than pay this spell\'s mana cost", CR 118.9, 601.2b). A fixed additional cost and "can\'t be countered" are read.',
    example: 'As an additional cost to cast ~, reveal a Dragon card from your hand or pay {1}.',
    survey: 5,
    compiledAs: 'unread: none of it is read, so a cost is never mistaken for an effect',
  },
  {
    id: 'prevent-damage',
    spell: true,
    what: 'Preventing damage as a one-shot step or shield (CR 615). A static "prevent all damage that would be dealt to ~" is read; no step creates a prevention shield for a duration.',
    example: 'Prevent all combat damage that would be dealt this turn.',
    survey: 15,
    compiledAs: 'partial or unread',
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
    id: 'defending-player-filter',
    what: 'A filter on what the defending player controls ("creatures defending player controls"): ObjectFilter.controller is you, opponent or any.',
    example: "Whenever ~ attacks, tap target creature defending player controls.",
    survey: 8,
    compiledAs: 'none (an unread target)',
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
