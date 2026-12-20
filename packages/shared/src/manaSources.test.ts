import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { type ManaChoice, type SourceProfile, parseManaSource } from './manaSources.js';
import type { Card } from './types.js';

/** A card with just the fields that matter here; the rest are neutral. */
function card(text: string, typeLine = 'Land', name = 'Test Card'): Card {
  return {
    name,
    text,
    typeLine,
    mainType: typeLine.split(' — ')[0] ?? '',
    manaCost: '',
    cmc: 0,
    colors: [],
    colorIdentity: [],
    layout: 'normal',
    side: 'front',
    isToken: false,
    related: [],
    printings: [],
  };
}

function known(...choices: string[][]): SourceProfile {
  return { kind: 'known', choices: choices as ManaChoice[] };
}

const ANY_COLOR = [['W'], ['U'], ['B'], ['R'], ['G']];
const UNKNOWN: SourceProfile = { kind: 'unknown' };
const NONE: SourceProfile = { kind: 'none' };
/** A plain {C} tap next to a mana ability the parser could not model. */
const PARTIAL_C: SourceProfile = { kind: 'known', choices: [['C']], partial: true };

describe('parseManaSource: basic land types', () => {
  it('gives a land its type\'s color, and a non-land with a land word in its types nothing', () => {
    expect(parseManaSource(card('', 'Land — Forest'))).toEqual(known(['G']));
    expect(parseManaSource(card('', 'Artifact Land — Plains Island'))).toEqual(known(['W'], ['U']));
    expect(parseManaSource(card('', 'Creature — Forest Giant'))).toEqual(NONE);
    expect(parseManaSource(card('', 'Enchantment — Swamp Aura'))).toEqual(NONE);
  });
});

describe('parseManaSource: "Tap ~" wordings', () => {
  it.each([
    ['Tap ~ for {G}.', [['G']]],
    ['Tap ~ for {G} or {W}.', [['G'], ['W']]],
    ['Tap this land for {G}.', [['G']]],
    ['{T}, Sacrifice ~: Add {R}.', [['R']]],
    ['Tap ~: Add {C}.', [['C']]],
    ['Tap: Add {U}.', [['U']]],
  ])('reads %s', (text, choices) => {
    expect(parseManaSource(card(text, 'Land'))).toEqual(known(...choices));
  });

  it('does not read "Tap ~ for" followed by a restriction as plain', () => {
    expect(parseManaSource(card('Tap ~ for {G}. Spend this mana only to cast creature spells.', 'Land'))).toEqual(UNKNOWN);
  });
});

describe('parseManaSource: the plan cases', () => {
  it('reads "{T}: Add {C}." as one colorless mana', () => {
    expect(parseManaSource(card('{T}: Add {C}.'))).toEqual(known(['C']));
  });

  it('keeps two mana from one tap together: "{T}: Add {G}{G}."', () => {
    expect(parseManaSource(card('{T}: Add {G}{G}.'))).toEqual(known(['G', 'G']));
  });

  it('reads "{T}: Add {W} or {U}." as a choice of two', () => {
    expect(parseManaSource(card('{T}: Add {W} or {U}.'))).toEqual(known(['W'], ['U']));
  });

  it('reads "one mana of any color" as the five single-color choices', () => {
    expect(parseManaSource(card('{T}: Add one mana of any color.'))).toEqual(known(...ANY_COLOR));
  });

  it('marks commander color identity as unknown', () => {
    expect(
      parseManaSource(card("{T}: Add one mana of any color in your commander's color identity.")),
    ).toEqual(UNKNOWN);
  });

  it('ignores extra abilities on other lines', () => {
    const text = '{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.';
    expect(parseManaSource(card(text))).toEqual(known(['C']));
  });

  it('returns none for text without a {T}: Add ability', () => {
    expect(parseManaSource(card('Flying, haste', 'Creature — Dragon'))).toEqual(NONE);
    expect(parseManaSource(card('{T}: Draw a card.', 'Artifact'))).toEqual(NONE);
    expect(parseManaSource(card('Draw two cards.', 'Sorcery'))).toEqual(NONE);
  });

  it('reads a basic land type with empty text as that color', () => {
    expect(parseManaSource(card('', 'Basic Land — Forest'))).toEqual(known(['G']));
  });
});

describe('parseManaSource: basic land types', () => {
  it.each([
    ['Basic Land — Plains', 'W'],
    ['Basic Land — Island', 'U'],
    ['Basic Land — Swamp', 'B'],
    ['Basic Land — Mountain', 'R'],
    ['Basic Land — Forest', 'G'],
    ['Basic Land — Wastes', 'C'],
    ['Basic Lands — Plains', 'W'],
    ['Legendary Land — Mountain', 'R'],
  ])('%s with no text taps for %s', (typeLine, color) => {
    expect(parseManaSource(card('', typeLine))).toEqual(known([color]));
  });

  it('gives a dual land type one choice per type, in type-line order', () => {
    expect(parseManaSource(card('', 'Land — Forest Plains'))).toEqual(known(['G'], ['W']));
    expect(parseManaSource(card('', 'Land — Island Swamp'))).toEqual(known(['U'], ['B']));
  });

  it('does not double up when the text repeats what the land types give', () => {
    expect(parseManaSource(card('{T}: Add {U} or {R}.\nThis land enters tapped.', 'Land — Island Mountain'))).toEqual(
      known(['U'], ['R']),
    );
    expect(parseManaSource(card('{T}: Add {G}.', 'Basic Land — Forest'))).toEqual(known(['G']));
  });

  it('ignores the reminder text printed on dual lands (the types already say it)', () => {
    const text = '({T}: Add {G} or {W}.)\nThis land enters tapped.\nWhen this land enters, choose one:\n• Go for the Chicken — Create a Food token.';
    expect(parseManaSource(card(text, 'Land — Forest Plains'))).toEqual(known(['G'], ['W']));
  });

  it('treats a Land with no mana text and no basic type as none', () => {
    expect(parseManaSource(card('', 'Land'))).toEqual(NONE);
    expect(parseManaSource(card('If a creature you control would die, exile it instead.', 'Legendary Land'))).toEqual(NONE);
  });
});

describe('parseManaSource: phrasings seen in the real custom sets', () => {
  it.each([
    ['no period', '{T}: Add {R}', [['R']]],
    ['no colon', '{T} Add {R}', [['R']]],
    ['no colon, list with "or"', '{T} Add {R}, {W}, or {U}\nThis land enters tapped.', [['R'], ['W'], ['U']]],
    ['no colon, no space', '{T}Add {W}, {U}, {R}\nThis land enters tapped.', [['W'], ['U'], ['R']]],
    ['"{T} for"', '{T} for {B}', [['B']]],
    ['"tap for" with two mana', 'Tap for {W}{U}', [['W', 'U']]],
    ['"tap this land for"', 'Tap this land for {G}.', [['G']]],
    ['lowercase add', '{T}: add {B}\n{T}: Sacrifice a creature. Target creature an opponent control\'s gets -X/-X until end of turn.', [['B']]],
    ['lowercase braces', '{t}: add {w}', [['W']]],
    ['bare letters', '{T}: Add G or W.', [['G'], ['W']]],
    ['missing space before "or"', '{T}: Add {W}, {U}or {B}. Staples Center enters the battlefield tapped.', [['W'], ['U'], ['B']]],
    ['slash between symbols', '{T}: Add {R}/{G}.', [['R'], ['G']]],
    ['"Tap:" as the cost', 'Tap: Add {G}.', [['G']]],
    ['two-mana options', '{T}: Add {R}{W}, {W}{U} or {U}{R}', [['R', 'W'], ['W', 'U'], ['U', 'R']]],
    ['"and" joins one option', '{T}: Add {W} and {U}.', [['W', 'U']]],
    ['generic mana is colorless', '{T}: Add {1} to your mana pool.', [['C']]],
    ['two generic mana', '{T}: Add {2}.', [['C', 'C']]],
    ['"to your mana pool" on colored mana', '{T}: Add {U}{R} to your mana pool.', [['U', 'R']]],
    ['all five colors listed', '{T}: Add {W}, {U}, {B}, {R}, or {G}.', ANY_COLOR],
    ['tapped-land clause after the ability', '{T}: Add {W}, {U}, or {B}. Chase Center enters the battlefield tapped unless you control a creature with power 4 or greater.', [['W'], ['U'], ['B']]],
    ['rider that does not change the mana', '{T}: Add {C}. If you spend this mana to cast an instant or a sorcery spell, you may transform Oracle Arena.', [['C']]],
    ['extra sentence after the mana', '{T}: Add {W}. You gain 1 life.', [['W']]],
    ['"any one color"', '{T}: Add one mana of any one color.', ANY_COLOR],
    ['bare "mana of any color"', '{T}: Add mana of any color.', ANY_COLOR],
    ['two mana of one color', '{T}: Add two mana of any one color.', [['W', 'W'], ['U', 'U'], ['B', 'B'], ['R', 'R'], ['G', 'G']]],
    ['"one" before a symbol', '{T}: Add one {G}.', [['G']]],
    ['"mana" after the symbols', '{T}: Add {G} or {W} mana.', [['G'], ['W']]],
    ['a dash after the tap symbol', '{T} — Add {G}.', [['G']]],
    ['CRLF line endings', '{T}: Add {C}.\r\n{1}, {T}: Draw a card.', [['C']]],
    ['modal bullet', 'Gambling—Choose one.\n• {T} Add {R}, {W} or {U}\n• {T} Create a treasure token.', [['R'], ['W'], ['U']]],
  ])('%s', (_label, text, choices) => {
    expect(parseManaSource(card(text))).toEqual(known(...choices));
  });

  it('merges every plain tap ability on the card into one choice list', () => {
    expect(
      parseManaSource(card('{T}: Add {C}.\n{T}: Add {W}, {G} or {B}. TD Garden enters the battlefield tapped unless you control a creature with power 4 or greater.')),
    ).toEqual(known(['C'], ['W'], ['G'], ['B']));
    expect(parseManaSource(card('{T}: Add {W}.\n{T}: Add {U} or {R}. Madison Square Garden enters tapped.'))).toEqual(
      known(['W'], ['U'], ['R']),
    );
  });

  it('removes duplicates across abilities', () => {
    expect(parseManaSource(card('{T}: Add {C}.\n{T}: Add {C}.'))).toEqual(known(['C']));
    expect(parseManaSource(card('{T}: Add {W}{U}.\n{T}: Add {U}{W}.'))).toEqual(known(['W', 'U']));
  });
});

describe('parseManaSource: creatures and artifacts', () => {
  it('reads Sol Ring', () => {
    expect(parseManaSource(card('{T}: Add {C}{C}.', 'Artifact', 'Sol Ring'))).toEqual(known(['C', 'C']));
  });

  it('reads a mana dork', () => {
    expect(
      parseManaSource(card('{T}: Add {G}.', 'Creature — Elf Druid', 'Llanowar Elves')),
    ).toEqual(known(['G']));
  });

  it('reads a mana rock that has other abilities', () => {
    expect(
      parseManaSource(card('{T}: Add {C}.\n{2}, {T}: Target creature you control gains your choice of flying, vigilance, or lifelink until end of turn.', 'Artifact')),
    ).toEqual(known(['C']));
  });

  it('reads an ETB-tapped mana rock', () => {
    expect(parseManaSource(card('Cerberus Listening Post enters the battlefield tapped.\n{T}: Add {B}.', 'Artifact'))).toEqual(
      known(['B']),
    );
  });

  it('reads a Treasure-like source that sacrifices itself, by "this artifact" or by name', () => {
    expect(parseManaSource(card('{T}, Sacrifice this artifact: Add one mana of any color.', 'Artifact'))).toEqual(
      known(...ANY_COLOR),
    );
    expect(
      parseManaSource(
        card('When Aetherium Shard enters the battlefield, draw a card.\n{T}, Sacrifice Aetherium Shard: Add one mana of any color.', 'Artifact', 'Aetherium Shard'),
      ),
    ).toEqual(known(...ANY_COLOR));
  });

  it('reads a self-sacrifice written with a long card name shortened in the text', () => {
    expect(
      parseManaSource(card('{T}, Sacrifice Grand Canyon: Add {R} or {G}.', 'Land', 'Grand Canyon_ Sunset Awakened')),
    ).toEqual(known(['R'], ['G']));
  });

  it('does not count a card that only makes a Treasure token (its reminder text is not its ability)', () => {
    const text = 'When Bandit enters the battlefield, create a Treasure token. (It\'s an artifact with "{T}, Sacrifice this token: Add one mana of any color.")\nWhenever you sacrifice a Treasure, Bandit gets +1/+0 until end of turn.';
    expect(parseManaSource(card(text, 'Creature — Human Bandit'))).toEqual(NONE);
  });

  it('does not count mana abilities granted to another permanent (quoted)', () => {
    expect(parseManaSource(card('Enchant creature you control\nEnchanted creature has haste and "{T}: Add {R}{R}."', 'Enchantment — Aura'))).toEqual(NONE);
    expect(parseManaSource(card('Lands you control have "{T}: Add {G}."', 'Enchantment'))).toEqual(NONE);
  });

  it('does not count a granted ability even when the closing quote is missing', () => {
    const text = 'Enchant creature you control\nEnchanted creature has haste and "{T}: Add {R}{R}. Spend this mana only to cast instant or sorcery spells.';
    expect(parseManaSource(card(text, 'Enchantment — Aura'))).toEqual(NONE);
  });

  it('does not count mana added by a trigger on a nonland card', () => {
    expect(
      parseManaSource(card('Flying\nWhenever you cast a card from exile, add {B} or {R} to your mana pool.', 'Legendary Creature — Zombie Wizard')),
    ).toEqual(NONE);
    expect(
      parseManaSource(card('Landfall — Whenever a land you control enters, add {R}{G}{W}{U}.', 'Legendary Creature — Elemental')),
    ).toEqual(NONE);
  });

  it('does not treat a ritual spell as a source', () => {
    expect(parseManaSource(card('Add {B}{B}{B}.', 'Instant'))).toEqual(NONE);
    expect(parseManaSource(card('Add {R}{R}{R}.', 'Sorcery'))).toEqual(NONE);
  });

  it('does not mistake "add" in other rules text for mana', () => {
    expect(parseManaSource(card('{X}{X}{X}: Add X +1 +1 counters on Fire Dragon.', 'Creature — Dragon'))).toEqual(NONE);
    expect(parseManaSource(card('When this enters, draw an additional card. Add a lore counter.', 'Enchantment'))).toEqual(NONE);
    expect(parseManaSource(card('Add 5 1/1 humans and exile this card.', 'Instant'))).toEqual(NONE);
  });
});

describe('parseManaSource: unknown (check manually)', () => {
  it.each<[string, string, string, string?]>([
    ['commander color identity, typographic apostrophe', '{T}: Add one mana of any color in your commander’s color identity.', 'Artifact'],
    ['a color chosen as the land enters', 'This land enters tapped.\nAs this land enters, choose a color.\n{T}: Add one mana of the chosen color.', 'Snow Land'],
    ['mana that scales with permanents', '{T}: Add {G} or {W} for each creature token you control.', 'Creature — Human Noble'],
    ['mana that scales with counters', 'Sacrifice Champagne: Add {R} for each pressure counter on Champagne.', 'Artifact'],
    ['a conditional upgrade ("instead")', '{T}: Add {C}. If you control a creature with power 6 or greater, add {C}{C} instead.', 'Artifact'],
    ['mana that costs mana', '{2}: Add {R} or {B}.', 'Legendary Land'],
    ['mana that costs life and a filter', '{1}{T}: Pay 2 life. Add {W} or {U}; Destroy one creature an opponent controls.', 'Land'],
    ['restricted mana only', '{T}: Add {R}{R}. Spend this mana only to cast instant or sorcery spells.', 'Artifact'],
    ['restricted any-color mana only', '{T}: Add mana of any color. Use this mana only to cast Shout, Dragonborn or Dragon spells.', 'Land'],
    ['mana that sacrifices another permanent', '{T}, Sacrifice a creature: Add {B}{B}.', 'Land'],
    ['mana that sacrifices the enchanted creature', '{T}, Sacrifice enchanted creature: Add {B}{B}.', 'Artifact'],
    ['mana that sacrifices the enchanted land', '{T}, Sacrifice enchanted land: Add {G}.', 'Artifact'],
    ['mana that sacrifices the equipped creature', '{T}, Sacrifice equipped creature: Add {R}.', 'Artifact — Equipment'],
    ['mana that sacrifices "the" something', '{T}, Sacrifice the creature: Add {R}.', 'Artifact'],
    ['mana that sacrifices "that" something', '{T}, Sacrifice that permanent: Add {R}.', 'Artifact'],
    ['mana that sacrifices a plural', '{T}, Sacrifice creatures you control: Add {G}.', 'Artifact'],
    ['mana that sacrifices bare Treasures', '{T}, Sacrifice Treasures: Add {C}{C}.', 'Artifact'],
    ['mana that sacrifices an unnamed noun', '{T}, Sacrifice a Food: Add {G}.', 'Artifact'],
    ['a self-sacrifice that also sacrifices another permanent', '{T}, Sacrifice this artifact and a creature: Add {B}{B}.', 'Artifact'],
    ['a self-sacrifice that also sacrifices another permanent (or)', '{T}, Sacrifice this land or a creature: Add {B}{B}.', 'Land'],
    ['a sacrifice of a short name that is only the start of the card name', '{T}, Sacrifice Food: Add {G}.', 'Legendary Enchantment', 'Food Chain'],
    ['a sacrifice of a longer phrase that starts with the card name', '{T}, Sacrifice Goblin tokens: Add {R}.', 'Creature — Goblin', 'Goblin'],
    ['a restriction written "can not be spent"', '{T}: Add {C}. This mana can not be spent to cast creature spells.', 'Artifact'],
    ['a restriction written "can not be used"', '{T}: Add {C}. This mana can not be used to activate abilities.', 'Artifact'],
    ['an activation restriction ("Activate only if")', '{T}: Add {R}. Activate only if you control a Mountain.', 'Land'],
    ['an activation restriction ("Activate only during")', '{T}: Add {C}. Activate only during your turn.', 'Artifact'],
    ['an activation restriction (once each turn)', '{T}: Add {C}. Activate this ability only once each turn.', 'Artifact'],
    ['an activation restriction ("Activate no more")', '{T}: Add {C}. Activate no more than twice each turn.', 'Artifact'],
    ['a restriction on what the mana can pay for', "{T}: Add {C}. This mana can't be spent to cast creature spells.", 'Artifact'],
    ['a restriction on what the mana can pay for (curly apostrophe)', '{T}: Add {C}. This mana can’t be spent to cast creature spells.', 'Artifact'],
    ['a restriction on what the mana can pay for ("cannot")', '{T}: Add {C}. This mana cannot be used to activate abilities.', 'Artifact'],
    ['a trigger that adds mana on a land', 'landfall -- Whenever a land enters under you control, add {C}.', 'Legendary Land'],
    ['a saga chapter that adds mana', '(As this saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI — Apocrypha gains "{T}: Add {W}, {U}, {R}, or {G}." and becomes tapped.\nIV — Add {W}, {U}, {R}, or {G} to your mana pool.', 'Legendary Enchantment Land — Saga'],
    ['a loyalty ability that adds mana', '+1: Add {G}{G}.', 'Planeswalker — Test'],
    ['add buried in a longer effect', '{T}, Sacrifice this artifact: When target creature would die this turn, exile it instead and add {B}{B} to your mana pool.', 'Token Artifact'],
    ['a bare "Add" line on a permanent', 'Add {16} x {2} to your mana pool.', 'Artifact'],
    ['an unreadable symbol', '{T}: Add {W/U}.', 'Land'],
    ['a snow symbol', '{T}: Add {S}.', 'Land'],
    ['a symbol that is not mana', '{T}: Add {X}.', 'Land'],
    ['an enormous generic amount', '{T}: Add {999999999}.', 'Artifact'],
    ['a list that mixes "and" with alternatives', '{T}: Add {R}, {G} and {W}.', 'Land'],
    ['an ability with a trailing effect', '{T}: Add {W} and gain 1 life.', 'Land'],
  ])('%s', (label, text, typeLine, name) => {
    expect(parseManaSource(card(text, typeLine, name)), label).toEqual(UNKNOWN);
  });

  it('still reads a self-sacrifice with the card name shortened at its title break', () => {
    expect(parseManaSource(card('{T}, Sacrifice Jace: Add {U}.', 'Land', 'Jace, the Mind Sculptor'))).toEqual(known(['U']));
    expect(parseManaSource(card('{T}, Sacrifice Food Chain: Add {G}.', 'Artifact', 'Food Chain'))).toEqual(known(['G']));
  });

  it('keeps the dependable tap next to a mana ability that sacrifices another permanent or is restricted', () => {
    expect(parseManaSource(card('{T}: Add {C}.\n{T}, Sacrifice enchanted creature: Add {B}{B}.', 'Artifact'))).toEqual(
      PARTIAL_C,
    );
    expect(parseManaSource(card('{T}: Add {C}.\n{T}: Add {R}. Activate only if you control a Mountain.', 'Artifact'))).toEqual(
      PARTIAL_C,
    );
  });

  it('still reads a self-sacrifice written as "this", "~", "it" or the card name', () => {
    for (const object of ['this artifact', 'this creature', 'this token', '~', 'it', 'Test Card', 'test card']) {
      expect(parseManaSource(card(`{T}, Sacrifice ${object}: Add {G}.`, 'Artifact', 'Test Card')), object).toEqual(
        known(['G']),
      );
    }
  });

  it('keeps the dependable tap when an extra, unmodelled mana ability sits next to it', () => {
    expect(
      parseManaSource(
        card('{T}: Add {C}.\n{T}: Add mana of any color. Use this mana only to cast Shout, Dragonborn or Dragon spells.\n{6}, {T}: Search your library for a Shout card.'),
      ),
    ).toEqual(PARTIAL_C);
    expect(parseManaSource(card('{T}: Add {C}.\n{T}, Sacrifice a creature: Add {B}{B}.'))).toEqual(PARTIAL_C);
    expect(
      parseManaSource(card('{T}: Add {1} to your mana pool.\n{T}, Sacrifice a Food token: Add {U}{R} to your mana pool. Return Sonic to its owner’s hand.')),
    ).toEqual(PARTIAL_C);
  });

  it('marks a source whose other mana ability it could not read as partial, and a clean one as not', () => {
    // Mystic Gate: a plain {C} tap, and a second ability that costs mana.
    const gate = card('{T}: Add {C}.\n{W/U}, {T}: Add {W}{W}, {U}{U}, or {W}{U}.', 'Land');
    expect(parseManaSource(gate)).toEqual(PARTIAL_C);
    expect(parseManaSource(card('{T}: Add {C}.', 'Land'))).toEqual(known(['C']));
    expect('partial' in parseManaSource(card('{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search your library for a basic land card.', 'Land'))).toBe(false);
  });

  it('lets the basic land types stand even when the printed text is unreadable', () => {
    expect(
      parseManaSource(card("{T}: Add one mana of any color in your commander's color identity.", 'Land — Forest')),
    ).toEqual({ ...known(['G']), partial: true });
  });
});

describe('parseManaSource: robustness', () => {
  it('never throws, whatever it is given', () => {
    const weird = [
      '',
      '\u0000',
      '{',
      '}',
      '{'.repeat(2000),
      '{T}: Add ' + '{W}'.repeat(2000),
      '{T}: Add ' + '{W} or '.repeat(2000),
      '(' .repeat(500) + '{T}: Add {C}',
      '"'.repeat(501),
      ':'.repeat(500),
      '{T}: ',
      '{T}: Add',
      '{T}: Add {',
      '{T}: Add {}',
      '{T}: Add {1',
      'Add\n\n\nadd {C}',
      '{T}: Add {C}'.repeat(200),
      '\u{1F600}{T}: Add \u{1F600}',
    ];
    for (const text of weird) {
      for (const typeLine of ['', 'Land', 'Basic Land — Forest', 'Artifact', 'Instant']) {
        expect(() => parseManaSource(card(text, typeLine)), `${typeLine} / ${text.slice(0, 20)}`).not.toThrow();
      }
    }
  });

  it('always returns a well-formed profile', () => {
    const samples = ['{T}: Add {C}.', '{T}: Add {W} or {U}', '', 'nonsense', '{T}: Add {C}{C}{C}{C}{C}{C}{C}{C}{C}{C}'];
    for (const text of samples) {
      const profile = parseManaSource(card(text));
      if (profile.kind === 'known') {
        expect(profile.choices.length).toBeGreaterThan(0);
        for (const choice of profile.choices) {
          expect(choice.length).toBeGreaterThan(0);
          for (const symbol of choice) expect(['W', 'U', 'B', 'R', 'G', 'C']).toContain(symbol);
        }
      } else {
        expect(['unknown', 'none']).toContain(profile.kind);
      }
    }
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('parseManaSource: real Cockatrice custom sets (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const isLand = (c: Card): boolean => /\blands?\b/i.test(c.typeLine);
  let cards: Card[] = [];
  let lands: Card[] = [];
  let nonLands: Card[] = [];

  beforeAll(() => {
    cards = [];
    const folder = join(dir, 'customsets');
    const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.toLowerCase().endsWith('.xml')).sort() : [];
    for (const file of files) cards.push(...parseCardDatabase(readFileSync(join(folder, file), 'utf8')));
    lands = cards.filter(isLand);
    nonLands = cards.filter((c) => !isLand(c));
  });

  function tally(list: Card[]): { known: number; unknown: Card[]; none: number } {
    const result = { known: 0, unknown: [] as Card[], none: 0 };
    for (const c of list) {
      const kind = parseManaSource(c).kind;
      if (kind === 'known') result.known++;
      else if (kind === 'unknown') result.unknown.push(c);
      else result.none++;
    }
    return result;
  }

  /** The text lines that mention adding mana: why a card was flagged, for the person reviewing the list. */
  function manaLines(c: Card): string {
    const lines = c.text.split('\n').filter((l) => /\badd\b/i.test(l));
    return lines.length > 0 ? lines.join(' / ') : '(no "add" line)';
  }

  it('leaves less than 25% of the custom lands as unknown, and lists them', (ctx) => {
    if (lands.length === 0) return ctx.skip();
    const t = tally(lands);
    const pct = (t.unknown.length / lands.length) * 100;
    const report = [
      `lands: ${lands.length} total, ${t.known} known, ${t.unknown.length} unknown (${pct.toFixed(1)}%), ${t.none} none`,
      ...t.unknown.map((c) => `  unknown land: ${c.name} | ${c.typeLine} | ${manaLines(c)}`),
    ];
    console.log(report.join('\n'));
    expect(pct).toBeLessThan(25);
  });

  it('lists the non-land cards that are known or unknown sources', () => {
    const t = tally(nonLands);
    const knownCards = nonLands.filter((c) => parseManaSource(c).kind === 'known');
    const report = [
      `non-lands: ${nonLands.length} total, ${t.known} known, ${t.unknown.length} unknown, ${t.none} none`,
      ...knownCards.map((c) => `  known: ${c.name} | ${c.typeLine}`),
      ...t.unknown.map((c) => `  unknown: ${c.name} | ${c.typeLine} | ${manaLines(c)}`),
    ];
    console.log(report.join('\n'));
    expect(t.known + t.unknown.length + t.none).toBe(nonLands.length);
  });

  it('never calls a land "none" when its text talks about adding mana', () => {
    const silent = lands
      .filter((c) => parseManaSource(c).kind === 'none' && /\badd\b/i.test(c.text))
      .map((c) => c.name);
    expect(silent).toEqual([]);
  });

  it('gives every basic land a source', () => {
    const missing = cards
      .filter((c) => /\bBasic Lands?\b/i.test(c.typeLine) && parseManaSource(c).kind !== 'known')
      .map((c) => `${c.name} | ${c.typeLine}`);
    expect(missing).toEqual([]);
  });

  it('gives each basic land the color of its type', () => {
    const colors: Record<string, string> = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G', Wastes: 'C' };
    const wrong: string[] = [];
    for (const c of cards) {
      const m = /\bBasic Lands? — (Plains|Island|Swamp|Mountain|Forest|Wastes)$/.exec(c.typeLine);
      if (!m) continue;
      const profile = parseManaSource(c);
      const color = colors[m[1] ?? ''];
      if (profile.kind !== 'known' || !profile.choices.some((ch) => ch.length === 1 && ch[0] === color)) {
        wrong.push(`${c.name} | ${c.typeLine}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
