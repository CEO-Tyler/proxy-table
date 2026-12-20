import { beforeAll, describe, expect, it } from 'vitest';
import { parseManaSource } from './manaSources.js';
import { ANY_COLOR, COCKATRICE_DIR, NONE, UNKNOWN, card, known, realData } from './testkit.js';
import type { Card } from './types.js';

/** A card with just the fields that matter here. */
function c(text: string, typeLine = 'Land', name = 'Test Card'): Card {
  return card({ name, text, typeLine, mainType: typeLine.split(' — ')[0] ?? '' });
}

/** A plain {C} tap next to a mana ability the parser could not model. */
const PARTIAL_C = { kind: 'known', choices: [['C']], partial: true };
const TWO_EACH = [['W', 'W'], ['U', 'U'], ['B', 'B'], ['R', 'R'], ['G', 'G']];

type Reads = [label: string, text: string, choices: string[][], typeLine?: string, name?: string];

describe('parseManaSource: reads', () => {
  it.each<Reads>([
    // Land types alone, with no text
    ['basic Plains', '', [['W']], 'Basic Land — Plains'],
    ['basic Island', '', [['U']], 'Basic Land — Island'],
    ['basic Swamp', '', [['B']], 'Basic Land — Swamp'],
    ['basic Mountain', '', [['R']], 'Basic Land — Mountain'],
    ['basic Forest', '', [['G']], 'Basic Land — Forest'],
    ['basic Wastes', '', [['C']], 'Basic Land — Wastes'],
    ['plural "Basic Lands"', '', [['W']], 'Basic Lands — Plains'],
    ['legendary land type', '', [['R']], 'Legendary Land — Mountain'],
    ['dual types, in type-line order', '', [['G'], ['W']], 'Land — Forest Plains'],
    ['a land type on an artifact land', '', [['W'], ['U']], 'Artifact Land — Plains Island'],
    ['text that repeats the land types', '{T}: Add {U} or {R}.\nThis land enters tapped.', [['U'], ['R']], 'Land — Island Mountain'],
    ['text that repeats a basic type', '{T}: Add {G}.', [['G']], 'Basic Land — Forest'],
    ['reminder text on a dual land', '({T}: Add {G} or {W}.)\nThis land enters tapped.\nWhen this land enters, choose one:\n• Go for the Chicken — Create a Food token.', [['G'], ['W']], 'Land — Forest Plains'],
    // "Tap ~" wordings
    ['Tap ~ for', 'Tap ~ for {G}.', [['G']]],
    ['Tap ~ for two colors', 'Tap ~ for {G} or {W}.', [['G'], ['W']]],
    ['Tap this land for', 'Tap this land for {G}.', [['G']]],
    ['sacrificing itself', '{T}, Sacrifice ~: Add {R}.', [['R']]],
    ['Tap: as the cost', 'Tap: Add {U}.', [['U']]],
    ['"{T} for"', '{T} for {B}', [['B']]],
    ['"tap for" with two mana', 'Tap for {W}{U}', [['W', 'U']]],
    // Phrasings seen in real custom sets
    ['plain colorless', '{T}: Add {C}.', [['C']]],
    ['two mana from one tap', '{T}: Add {G}{G}.', [['G', 'G']]],
    ['a choice of two', '{T}: Add {W} or {U}.', [['W'], ['U']]],
    ['any color', '{T}: Add one mana of any color.', ANY_COLOR],
    ['no period', '{T}: Add {R}', [['R']]],
    ['no colon', '{T} Add {R}', [['R']]],
    ['no colon, list with "or"', '{T} Add {R}, {W}, or {U}\nThis land enters tapped.', [['R'], ['W'], ['U']]],
    ['no colon, no space', '{T}Add {W}, {U}, {R}\nThis land enters tapped.', [['W'], ['U'], ['R']]],
    ['lowercase add', "{T}: add {B}\n{T}: Sacrifice a creature. Target creature an opponent control's gets -X/-X until end of turn.", [['B']]],
    ['lowercase braces', '{t}: add {w}', [['W']]],
    ['bare letters', '{T}: Add G or W.', [['G'], ['W']]],
    ['missing space before "or"', '{T}: Add {W}, {U}or {B}. Staples Center enters the battlefield tapped.', [['W'], ['U'], ['B']]],
    ['slash between symbols', '{T}: Add {R}/{G}.', [['R'], ['G']]],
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
    ['two mana of one color', '{T}: Add two mana of any one color.', TWO_EACH],
    ['"one" before a symbol', '{T}: Add one {G}.', [['G']]],
    ['"mana" after the symbols', '{T}: Add {G} or {W} mana.', [['G'], ['W']]],
    ['a dash after the tap symbol', '{T} — Add {G}.', [['G']]],
    ['CRLF line endings', '{T}: Add {C}.\r\n{1}, {T}: Draw a card.', [['C']]],
    ['modal bullet', 'Gambling—Choose one.\n• {T} Add {R}, {W} or {U}\n• {T} Create a treasure token.', [['R'], ['W'], ['U']]],
    ['other abilities on other lines', '{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.', [['C']]],
    ['every plain tap ability, merged', '{T}: Add {C}.\n{T}: Add {W}, {G} or {B}. TD Garden enters the battlefield tapped unless you control a creature with power 4 or greater.', [['C'], ['W'], ['G'], ['B']]],
    ['merged abilities, another wording', '{T}: Add {W}.\n{T}: Add {U} or {R}. Madison Square Garden enters tapped.', [['W'], ['U'], ['R']]],
    ['duplicates across abilities', '{T}: Add {C}.\n{T}: Add {C}.', [['C']]],
    ['duplicate multi-mana options', '{T}: Add {W}{U}.\n{T}: Add {U}{W}.', [['W', 'U']]],
    // Creatures and artifacts
    ['a mana rock', '{T}: Add {C}{C}.', [['C', 'C']], 'Artifact', 'Sol Ring'],
    ['a mana dork', '{T}: Add {G}.', [['G']], 'Creature — Elf Druid'],
    ['a rock with other abilities', '{T}: Add {C}.\n{2}, {T}: Target creature you control gains your choice of flying, vigilance, or lifelink until end of turn.', [['C']], 'Artifact'],
    ['an ETB-tapped rock', 'Cerberus Listening Post enters the battlefield tapped.\n{T}: Add {B}.', [['B']], 'Artifact'],
    ['a self-sacrifice by "this artifact"', '{T}, Sacrifice this artifact: Add one mana of any color.', ANY_COLOR, 'Artifact'],
    ['a self-sacrifice by name', 'When Aetherium Shard enters the battlefield, draw a card.\n{T}, Sacrifice Aetherium Shard: Add one mana of any color.', ANY_COLOR, 'Artifact', 'Aetherium Shard'],
    ['a self-sacrifice by a shortened long name', '{T}, Sacrifice Grand Canyon: Add {R} or {G}.', [['R'], ['G']], 'Land', 'Grand Canyon_ Sunset Awakened'],
    ['a self-sacrifice by a name cut at its comma', '{T}, Sacrifice Jace: Add {U}.', [['U']], 'Land', 'Jace, the Mind Sculptor'],
    ['a self-sacrifice by a name cut at its space', '{T}, Sacrifice Food Chain: Add {G}.', [['G']], 'Artifact', 'Food Chain'],
    ...['this artifact', 'this creature', 'this token', '~', 'it', 'Test Card', 'test card'].map(
      (object): Reads => [`a self-sacrifice by "${object}"`, `{T}, Sacrifice ${object}: Add {G}.`, [['G']], 'Artifact'],
    ),
  ])('%s', (_label, text, choices, typeLine, name) => {
    expect(parseManaSource(c(text, typeLine, name))).toEqual(known(...choices));
  });
});

describe('parseManaSource: none', () => {
  it.each<[string, string, string]>([
    ['a land with no mana text and no basic type', '', 'Land'],
    ['a legendary land with unrelated text', 'If a creature you control would die, exile it instead.', 'Legendary Land'],
    ['a land type on a nonland (creature)', '', 'Creature — Forest Giant'],
    ['a land type on a nonland (aura)', '', 'Enchantment — Swamp Aura'],
    ['no mana ability (creature)', 'Flying, haste', 'Creature — Dragon'],
    ['no mana ability (artifact)', '{T}: Draw a card.', 'Artifact'],
    ['no mana ability (sorcery)', 'Draw two cards.', 'Sorcery'],
    ['a Treasure only created, whose reminder text is not its ability', 'When Bandit enters the battlefield, create a Treasure token. (It\'s an artifact with "{T}, Sacrifice this token: Add one mana of any color.")\nWhenever you sacrifice a Treasure, Bandit gets +1/+0 until end of turn.', 'Creature — Human Bandit'],
    ['an ability granted to a creature (quoted)', 'Enchant creature you control\nEnchanted creature has haste and "{T}: Add {R}{R}."', 'Enchantment — Aura'],
    ['an ability granted to lands (quoted)', 'Lands you control have "{T}: Add {G}."', 'Enchantment'],
    ['a granted ability with the closing quote missing', 'Enchant creature you control\nEnchanted creature has haste and "{T}: Add {R}{R}. Spend this mana only to cast instant or sorcery spells.', 'Enchantment — Aura'],
    ['a trigger that adds mana on a creature', 'Flying\nWhenever you cast a card from exile, add {B} or {R} to your mana pool.', 'Legendary Creature — Zombie Wizard'],
    ['a landfall trigger on a creature', 'Landfall — Whenever a land you control enters, add {R}{G}{W}{U}.', 'Legendary Creature — Elemental'],
    ['a ritual instant', 'Add {B}{B}{B}.', 'Instant'],
    ['a ritual sorcery', 'Add {R}{R}{R}.', 'Sorcery'],
    ['"Add" counters', '{X}{X}{X}: Add X +1 +1 counters on Fire Dragon.', 'Creature — Dragon'],
    ['"add a lore counter"', 'When this enters, draw an additional card. Add a lore counter.', 'Enchantment'],
    ['"Add 5 1/1 humans"', 'Add 5 1/1 humans and exile this card.', 'Instant'],
  ])('%s', (_label, text, typeLine) => {
    expect(parseManaSource(c(text, typeLine))).toEqual(NONE);
  });
});

describe('parseManaSource: unknown (check manually)', () => {
  it.each<[string, string, string, string?]>([
    ['"Tap ~ for" followed by a restriction', 'Tap ~ for {G}. Spend this mana only to cast creature spells.', 'Land'],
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
    expect(parseManaSource(c(text, typeLine, name)), label).toEqual(UNKNOWN);
  });
});

describe('parseManaSource: partial (a dependable tap next to an ability it could not read)', () => {
  it.each([
    ['sacrificing another permanent', '{T}: Add {C}.\n{T}, Sacrifice enchanted creature: Add {B}{B}.', 'Artifact'],
    ['sacrificing a creature', '{T}: Add {C}.\n{T}, Sacrifice a creature: Add {B}{B}.', 'Land'],
    ['an activation restriction', '{T}: Add {C}.\n{T}: Add {R}. Activate only if you control a Mountain.', 'Artifact'],
    ['a restricted any-color ability', '{T}: Add {C}.\n{T}: Add mana of any color. Use this mana only to cast Shout, Dragonborn or Dragon spells.\n{6}, {T}: Search your library for a Shout card.', 'Land'],
    ['sacrificing a Food', '{T}: Add {1} to your mana pool.\n{T}, Sacrifice a Food token: Add {U}{R} to your mana pool. Return Sonic to its owner’s hand.', 'Land'],
    ['an ability that costs mana', '{T}: Add {C}.\n{W/U}, {T}: Add {W}{W}, {U}{U}, or {W}{U}.', 'Land'],
  ])('%s', (_label, text, typeLine) => {
    expect(parseManaSource(c(text, typeLine))).toEqual(PARTIAL_C);
  });

  it('is not partial when the extra ability is something else', () => {
    const profile = parseManaSource(c('{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Search your library for a basic land card.'));
    expect('partial' in profile).toBe(false);
  });

  it('lets the basic land types stand when the printed text is unreadable', () => {
    expect(parseManaSource(c("{T}: Add one mana of any color in your commander's color identity.", 'Land — Forest'))).toEqual({ ...known(['G']), partial: true });
  });
});

describe('parseManaSource: robustness', () => {
  it('never throws and always returns a well-formed profile', () => {
    const weird = ['', '\x00', '{', '}', '{'.repeat(2000), '{T}: Add ' + '{W}'.repeat(2000), '{T}: Add ' + '{W} or '.repeat(2000), '('.repeat(500) + '{T}: Add {C}', '"'.repeat(501), ':'.repeat(500), '{T}: ', '{T}: Add', '{T}: Add {', '{T}: Add {}', '{T}: Add {1', 'Add\n\n\nadd {C}', '{T}: Add {C}'.repeat(200), `${String.fromCodePoint(0x1f600)}{T}: Add`, '{T}: Add {W} or {U}'];
    for (const text of weird) {
      for (const typeLine of ['', 'Land', 'Basic Land — Forest', 'Artifact', 'Instant']) {
        const profile = parseManaSource(c(text, typeLine));
        if (profile.kind !== 'known') continue;
        expect(profile.choices.length).toBeGreaterThan(0);
        for (const choice of profile.choices) {
          expect(choice.length).toBeGreaterThan(0);
          for (const symbol of choice) expect(['W', 'U', 'B', 'R', 'G', 'C']).toContain(symbol);
        }
      }
    }
  });
});

describe.skipIf(!COCKATRICE_DIR)('parseManaSource: real Cockatrice custom sets (COCKATRICE_DIR)', () => {
  const isLand = (x: Card): boolean => /\blands?\b/i.test(x.typeLine);
  let cards: Card[] = [];

  beforeAll(() => {
    cards = realData.customCards().map((r) => r.card);
  });

  it('leaves less than 25% of the custom lands as unknown, and lists them', (ctx) => {
    const lands = cards.filter(isLand);
    if (lands.length === 0) return ctx.skip();
    const unknown = lands.filter((x) => parseManaSource(x).kind === 'unknown');
    const pct = (unknown.length / lands.length) * 100;
    // The add lines say why a card was flagged, for the person reviewing the list.
    const why = (x: Card): string => x.text.split('\n').filter((l) => /\badd\b/i.test(l)).join(' / ') || '(no "add" line)';
    console.log([`lands: ${lands.length} total, ${unknown.length} unknown (${pct.toFixed(1)}%)`, ...unknown.map((x) => `  unknown land: ${x.name} | ${x.typeLine} | ${why(x)}`)].join('\n'));
    expect(pct).toBeLessThan(25);
  });

  it('never calls a land "none" when its text talks about adding mana', () => {
    const silent = cards.filter((x) => isLand(x) && parseManaSource(x).kind === 'none' && /\badd\b/i.test(x.text));
    expect(silent.map((x) => x.name)).toEqual([]);
  });

  it('gives every basic land a source of the color of its type', () => {
    const colors: Record<string, string> = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G', Wastes: 'C' };
    const wrong = cards.filter((x) => {
      if (!/\bBasic Lands?\b/i.test(x.typeLine)) return false;
      const profile = parseManaSource(x);
      const type = /\bBasic Lands? — (Plains|Island|Swamp|Mountain|Forest|Wastes)$/.exec(x.typeLine)?.[1] ?? '';
      if (type === '') return profile.kind !== 'known';
      return profile.kind !== 'known' || !profile.choices.some((ch) => ch.length === 1 && ch[0] === colors[type]);
    });
    expect(wrong.map((x) => `${x.name} | ${x.typeLine}`)).toEqual([]);
  });
});
