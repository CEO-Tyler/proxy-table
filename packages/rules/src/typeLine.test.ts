import { describe, expect, it } from 'vitest';
import { parseLoyalty, parsePT, parseTypeLine } from './typeLine.js';

const EM = '\u{2014}';
const EN = '\u{2013}';
const MINUS = '\u{2212}';

describe('parseTypeLine (CR 205)', () => {
  // [label, line, supertypes, types, subtypes, unknown]
  it.each<[string, string, string[], string[], string[], string[]]>([
    ['legendary creature, two subtypes', 'Legendary Creature ' + EM + ' Bird Witch', ['legendary'], ['creature'], ['Bird', 'Witch'], []],
    ['basic land', 'Basic Land ' + EM + ' Mountain', ['basic'], ['land'], ['Mountain'], []],
    ['artifact subtype', 'Artifact ' + EM + ' Equipment', [], ['artifact'], ['Equipment'], []],
    ['no subtypes', 'Instant', [], ['instant'], [], []],
    ['two card types', 'Artifact Creature ' + EM + ' Golem', [], ['artifact', 'creature'], ['Golem'], []],
    ['two supertypes', 'Legendary Snow Creature ' + EM + ' Yeti', ['legendary', 'snow'], ['creature'], ['Yeti'], []],
    ['en dash', 'Creature ' + EN + ' Elf Druid', [], ['creature'], ['Elf', 'Druid'], []],
    ['minus sign as dash', 'Creature ' + MINUS + ' Elf', [], ['creature'], ['Elf'], []],
    ['hyphen with spaces', 'Creature - Goblin Scout', [], ['creature'], ['Goblin', 'Scout'], []],
    ['double hyphen', 'Creature -- Goblin', [], ['creature'], ['Goblin'], []],
    ['double hyphen, no spaces', 'Creature--Goblin', [], ['creature'], ['Goblin'], []],
    ['hyphen with a space on one side', 'Creature -Goblin', [], ['creature'], ['Goblin'], []],
    ['hyphen with a space after', 'Creature- Goblin', [], ['creature'], ['Goblin'], []],
    ['long dash without spaces', 'Creature' + EM + 'Bear', [], ['creature'], ['Bear'], []],
    ['extra spacing', '  Legendary   Creature  ' + EM + '   Bird   Witch  ', ['legendary'], ['creature'], ['Bird', 'Witch'], []],
    ['lower case', 'legendary creature ' + EM + ' bird witch', ['legendary'], ['creature'], ['Bird', 'Witch'], []],
    ['upper case', 'BASIC LAND ' + EM + ' FOREST', ['basic'], ['land'], ['Forest'], []],
    ['a hyphenated subtype stays whole', 'Artifact Creature ' + EM + ' Assembly-Worker', [], ['artifact', 'creature'], ['Assembly-Worker'], []],
    ['a hyphenated land type after a hyphen dash', 'Land - Power-Plant', [], ['land'], ['Power-Plant'], []],
    ['an apostrophe subtype', 'Land ' + EM + ' Urza\u{2019}s Tower', [], ['land'], ["Urza's", 'Tower'], []],
    ['the two-word creature type (205.3m)', 'Creature ' + EM + ' Time Lord Doctor', [], ['creature'], ['Time Lord', 'Doctor'], []],
    ['Time without Lord is its own word', 'Creature ' + EM + ' Time Wizard', [], ['creature'], ['Time', 'Wizard'], []],
    ['planeswalker type', 'Legendary Planeswalker ' + EM + ' Quill', ['legendary'], ['planeswalker'], ['Quill'], []],
    ['kindred', 'Kindred Instant ' + EM + ' Goblin', [], ['kindred', 'instant'], ['Goblin'], []],
    ['Tribal is the old word for kindred', 'Tribal Sorcery ' + EM + ' Elf', [], ['kindred', 'sorcery'], ['Elf'], []],
    ['enchantment creature', 'Enchantment Creature ' + EM + ' God', [], ['enchantment', 'creature'], ['God'], []],
    ['a repeated subtype counts once', 'Creature ' + EM + ' Bear bear', [], ['creature'], ['Bear'], []],
    ['a missing dash: words after the type are subtypes', 'Legendary Creature Bird Witch', ['legendary'], ['creature'], ['Bird', 'Witch'], []],
    ['an unknown word before the dash', 'Token Creature ' + EM + ' Soldier', [], ['creature'], ['Soldier'], ['Token']],
    ['an unknown word before the type, no dash', 'Elite Creature', [], ['creature'], [], ['Elite']],
    ['a two-faced line reads the first face', 'Creature ' + EM + ' Human // Creature ' + EM + ' Wolf', [], ['creature'], ['Human'], []],
    ['a trailing dash', 'Creature ' + EM, [], ['creature'], [], []],
    ['commas between subtypes', 'Creature ' + EM + ' Elf, Druid', [], ['creature'], ['Elf', 'Druid'], []],
    ['empty', '', [], [], [], []],
  ])('%s', (_label, line, supertypes, types, subtypes, unknown) => {
    expect(parseTypeLine(line)).toStrictEqual({ supertypes, types, subtypes, unknown });
  });

  it.each<[string, string, string | undefined, string[]]>([
    ['the line wins when it names a type', 'Creature ' + EM + ' Bear', 'Land', ['creature']],
    ['mainType fills in when the line names none', 'Bear', 'Creature', ['creature']],
    ['mainType may be two words', '', 'Artifact Creature', ['artifact', 'creature']],
    ['an unknown mainType adds nothing', 'Bear', 'Thing', []],
    ['no mainType', 'Bear', undefined, []],
  ])('mainType: %s', (_label, line, mainType, types) => {
    expect(parseTypeLine(line, mainType).types).toStrictEqual(types);
  });
});

describe('parsePT (CR 208)', () => {
  const v = (n: number, star = false): { n: number; star: boolean } => ({ n, star });

  it.each<[string, string, [number, boolean], [number, boolean]]>([
    ['plain', '2/3', [2, false], [3, false]],
    ['zero power', '0/4', [0, false], [4, false]],
    ['two digits', '10/12', [10, false], [12, false]],
    ['spaces', ' 2 / 3 ', [2, false], [3, false]],
    ['negative power', '-1/2', [-1, false], [2, false]],
    ['a minus sign', MINUS + '1/2', [-1, false], [2, false]],
    ['stars (208.2)', '*/*', [0, true], [0, true]],
    ['star and a fixed part', '*/1+*', [0, true], [1, true]],
    ['fixed part first on both sides', '1+*/1+*', [1, true], [1, true]],
    ['star first', '*+1/*+1', [1, true], [1, true]],
    ['star with spaces', '* / 1 + *', [0, true], [1, true]],
    ['X is a star', 'X/X', [0, true], [0, true]],
    ['lower-case x', 'x/1', [0, true], [1, false]],
    ['fixed minus star', '7-*/7-*', [7, true], [7, true]],
  ])('%s: %s', (_label, text, power, toughness) => {
    expect(parsePT(text)).toStrictEqual({ power: v(...power), toughness: v(...toughness) });
  });

  it.each<[string, string | undefined | null]>([
    ['missing', undefined],
    ['null', null],
    ['empty', ''],
    ['spaces', '   '],
    ['one number', '3'],
    ['three parts', '1/2/3'],
    ['words', 'big/small'],
    ['half a box', '2/'],
    ['a fraction', '1.5/2'],
  ])('unreadable: %s', (_label, text) => {
    expect(parsePT(text)).toBeNull();
  });
});

describe('parseLoyalty (CR 209)', () => {
  it.each<[string, string | undefined | null, { n: number; star: boolean } | null]>([
    ['a number', '4', { n: 4, star: false }],
    ['zero', '0', { n: 0, star: false }],
    ['spaces', ' 5 ', { n: 5, star: false }],
    ['X', 'X', { n: 0, star: true }],
    ['a star', '*', { n: 0, star: true }],
    ['missing', undefined, null],
    ['null', null, null],
    ['empty', '', null],
    ['negative', '-2', null],
    ['words', 'lots', null],
  ])('%s', (_label, text, expected) => {
    expect(parseLoyalty(text)).toStrictEqual(expected);
  });
});
