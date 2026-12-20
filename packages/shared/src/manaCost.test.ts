import { describe, expect, it } from 'vitest';
import { type CostSymbol, parseManaCost } from './manaCost.js';
import { parseCardDatabase } from './cockatriceXml.js';
import { COCKATRICE_DIR, realData } from './testkit.js';

const generic = (n: number): CostSymbol => ({ kind: 'generic', n });
const color = (c: 'W' | 'U' | 'B' | 'R' | 'G'): CostSymbol => ({ kind: 'color', c });
const hybrid = (...options: (string | number)[]): CostSymbol => ({ kind: 'hybrid', options }) as CostSymbol;
const phy = (...options: (string | number)[]): CostSymbol => ({ kind: 'phyrexian', options }) as CostSymbol;
const C: CostSymbol = { kind: 'colorless' };
const X: CostSymbol = { kind: 'x' };
const SNOW: CostSymbol = { kind: 'snow' };

describe('parseManaCost: reads', () => {
  it.each<[string, string, CostSymbol[]]>([
    ['bare: generic and colors', '1WU', [generic(1), color('W'), color('U')]],
    ['bare: every color letter', 'WUBRG', [color('W'), color('U'), color('B'), color('R'), color('G')]],
    ['bare: digits group into one generic', '12BBBBB', [generic(12), ...Array(5).fill(color('B'))]],
    ['bare: "10" is ten, not 1 and 0', '10', [generic(10)]],
    ['bare: C and X', '5CCCC', [generic(5), C, C, C, C]],
    ['bare: X first', 'XBGU', [X, color('B'), color('G'), color('U')]],
    ['braced: two hybrids', '{B/R}{B/R}', [hybrid('B', 'R'), hybrid('B', 'R')]],
    ['braced: generic hybrid', '{2/W}', [hybrid(2, 'W')]],
    ['braced: colorless hybrid', '{C/W}', [hybrid('C', 'W')]],
    ['braced: single symbols', '{W}{U}{B}{R}{G}{C}', [color('W'), color('U'), color('B'), color('R'), color('G'), C]],
    ['braced: multi-digit generic', '{12}', [generic(12)]],
    ['braced: snow', '2{S}{S}', [generic(2), SNOW, SNOW]],
    ['braced: two X', '{X}{X}R', [X, X, color('R')]],
    ['mixed: bare then braced hybrid', '1WU{U/B}', [generic(1), color('W'), color('U'), hybrid('U', 'B')]],
    ['mixed: a braced group splits digits', '1{2}', [generic(1), generic(2)]],
    ['Phyrexian: colored', '{W/P}', [{ kind: 'phyrexian', c: 'W' }]],
    ['Phyrexian: colored, P first', '{P/G}', [{ kind: 'phyrexian', c: 'G' }]],
    ['Phyrexian: two colors', '{G/W/P}', [phy('G', 'W')]],
    ['Phyrexian: P first', '{P/G/W}', [phy('G', 'W')]],
    ['Phyrexian: generic', '{2/P}', [phy(2)]],
    ['Phyrexian: colorless', '{C/P}', [phy('C')]],
    ['Phyrexian: other colors', '{R/G/P}', [phy('R', 'G')]],
    ['Phyrexian between bare letters', '1G{G/W/P}W', [generic(1), color('G'), phy('G', 'W'), color('W')]],
    ['Phyrexian: bare symbols carry no color', '1{P}{P}', [generic(1), { kind: 'phyrexian' }, { kind: 'phyrexian' }]],
    ['slashes without braces: Phyrexian colorless', '8C/PC/P', [generic(8), phy('C'), phy('C')]],
    ['slashes without braces: colorless hybrids', 'C/WC/UC/BC/RC/G', ['W', 'U', 'B', 'R', 'G'].map((c) => hybrid('C', c))],
    ['slashes without braces: generic hybrids', '2/W2/W', [hybrid(2, 'W'), hybrid(2, 'W')]],
    ['slashes without braces: before a bare letter', 'G/W/PW', [phy('G', 'W'), color('W')]],
    ['empty', '', []],
    ['{0}', '{0}', []],
    ['bare 0', '0', []],
    ['a zero generic inside a cost', '{0}{W}', [color('W')]],
    ['whitespace only', '  ', []],
    ['surrounding whitespace', ' 1W\n', [generic(1), color('W')]],
  ])('%s: %s', (_label, text, symbols) => {
    expect(parseManaCost(text)).toStrictEqual(symbols);
  });

  it('gives the same symbols whether a cost is written bare or braced', () => {
    for (const [bare, braced] of [['1WU', '{1}{W}{U}'], ['8U', '{8}{U}'], ['XBGU', '{X}{B}{G}{U}'], ['5W{W/U}', '{5}{W}{W/U}']]) {
      expect(parseManaCost(bare as string), bare).toEqual(parseManaCost(braced as string));
    }
  });
});

describe('parseManaCost: refuses', () => {
  it.each([
    '{ZZZ}', '1W{ZZZ}', '1WQ', 'Q1W', '4Z', '2L', 'HW', // unknown letters
    '{', '}', '{W', 'W}', '{}', '{{W}}', '{W}}', '{ }', '{/}', '{W/}', '{/W}', '{W//U}', 'C/', '/W', 'W//U', 'W/Z', '{W/Z/P}', // malformed
    'W/', '1 W', '1-W', '1,W', '1.5', '-1', '1W!', // stray punctuation
    '1w', '{w}', '{x}', '{Y}', '{Z}', '{P/P}', '{W/U/P/P}', '{P/X}', '{P/}', '{W/U/}', '{E}', '{T}', '{Q}', // symbols the type cannot hold
    '99999999999999999999', // an unsafe integer must not become a wrong number
  ])('returns null for %j', (bad) => {
    expect(parseManaCost(bad)).toBeNull();
  });

  it('never throws, whatever it is given', () => {
    for (const weird of ['\x00', '{'.repeat(1000), '}'.repeat(1000), '{W/'.repeat(500), '１２', 'é', String.fromCodePoint(0x1f600), '{\n}']) {
      expect(() => parseManaCost(weird), weird.slice(0, 10)).not.toThrow();
    }
  });
});

describe.skipIf(!COCKATRICE_DIR)('parseManaCost: real Cockatrice data (COCKATRICE_DIR)', () => {
  /** Every cost written on a card; a split or double-faced card writes one per half. */
  const costsOf = (manaCost: string): string[] => manaCost.split(' // ').filter((half) => half.trim() !== '');

  it('parses every non-empty custom-set manaCost', (ctx) => {
    const cards = realData.customCards();
    if (cards.length === 0) return ctx.skip();
    expect(cards.filter(({ card }) => card.manaCost !== '').length).toBeGreaterThan(0);
    const unparsed = cards
      .filter(({ card }) => costsOf(card.manaCost).some((half) => parseManaCost(half) === null))
      .map(({ file, card }) => `${file}: ${card.name}: ${card.manaCost}`);
    expect(unparsed).toEqual([]);
  });

  it('parses nearly every real-card cost, and lists the rest', (ctx) => {
    if (!realData.has('cards.xml')) return ctx.skip();
    const unparsed = new Map<string, string>();
    let total = 0;
    for (const card of parseCardDatabase(realData.read('cards.xml'))) {
      for (const half of costsOf(card.manaCost)) {
        total++;
        if (parseManaCost(half) === null && !unparsed.has(half)) unparsed.set(half, card.name);
      }
    }
    // What is left is joke-set symbols and the like: those cards show "check manually".
    if (unparsed.size > 0) console.warn(`${unparsed.size} real-card cost form(s) do not parse: ${[...unparsed].map(([cost, name]) => `${cost} (${name})`).join('; ')}`);
    expect(total).toBeGreaterThan(0);
    expect(unparsed.size / total).toBeLessThan(0.001);
  }, 120_000);
});
