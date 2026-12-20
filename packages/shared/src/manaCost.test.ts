import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { parseManaCost, type CostSymbol } from './manaCost.js';

const generic = (n: number): CostSymbol => ({ kind: 'generic', n });
const color = (c: 'W' | 'U' | 'B' | 'R' | 'G'): CostSymbol => ({ kind: 'color', c });

describe('parseManaCost: Phyrexian hybrid forms', () => {
  it.each([
    ['{G/W/P}', { kind: 'phyrexian', options: ['G', 'W'] }],
    ['{P/G/W}', { kind: 'phyrexian', options: ['G', 'W'] }],
    ['{2/P}', { kind: 'phyrexian', options: [2] }],
    ['{C/P}', { kind: 'phyrexian', options: ['C'] }],
    ['{R/G/P}', { kind: 'phyrexian', options: ['R', 'G'] }],
    ['{W/P}', { kind: 'phyrexian', c: 'W' }],
  ])('reads %s', (text, symbol) => {
    expect(parseManaCost(text)).toEqual([symbol]);
  });

  it('reads the real mixed shapes: a braced Phyrexian hybrid between bare letters', () => {
    expect(parseManaCost('1G{G/W/P}W')).toEqual([generic(1), color('G'), { kind: 'phyrexian', options: ['G', 'W'] }, color('W')]);
  });

  it('reads a hybrid written with slashes but no braces ("C/PC/P", "C/WC/UC/BC/RC/G", "2/W")', () => {
    expect(parseManaCost('8C/PC/P')).toEqual([generic(8), { kind: 'phyrexian', options: ['C'] }, { kind: 'phyrexian', options: ['C'] }]);
    expect(parseManaCost('C/WC/UC/BC/RC/G')).toEqual(
      ['W', 'U', 'B', 'R', 'G'].map((c) => ({ kind: 'hybrid', options: ['C', c] })),
    );
    expect(parseManaCost('2/W2/W')).toEqual([{ kind: 'hybrid', options: [2, 'W'] }, { kind: 'hybrid', options: [2, 'W'] }]);
    expect(parseManaCost('G/W/PW')).toEqual([{ kind: 'phyrexian', options: ['G', 'W'] }, color('W')]);
  });

  it('still refuses letters it does not know, with or without slashes', () => {
    for (const bad of ['4Z', '2L', 'HW', 'C/', '/W', 'W//U', 'W/Z', '{W/Z/P}']) expect(parseManaCost(bad), bad).toBeNull();
  });
});

describe('parseManaCost: bare notation', () => {
  it('reads "1WU" as generic 1, W, U', () => {
    expect(parseManaCost('1WU')).toEqual([generic(1), color('W'), color('U')]);
  });

  it('reads "8U" as generic 8, U', () => {
    expect(parseManaCost('8U')).toEqual([generic(8), color('U')]);
  });

  it('groups digits into one multi-digit generic: "10" is 10, not 1 and 0', () => {
    expect(parseManaCost('10')).toEqual([generic(10)]);
    expect(parseManaCost('12BBBBB')).toEqual([generic(12), color('B'), color('B'), color('B'), color('B'), color('B')]);
    expect(parseManaCost('16')).toEqual([generic(16)]);
  });

  it('reads a bare C as colorless and a bare X as x', () => {
    expect(parseManaCost('5CCCC')).toEqual([generic(5), ...Array(4).fill({ kind: 'colorless' })]);
    expect(parseManaCost('XBGU')).toEqual([{ kind: 'x' }, color('B'), color('G'), color('U')]);
  });

  it('reads every color letter', () => {
    expect(parseManaCost('WUBRG')).toEqual([color('W'), color('U'), color('B'), color('R'), color('G')]);
  });
});

describe('parseManaCost: braced notation', () => {
  it('reads "{B/R}{B/R}" as two hybrids', () => {
    expect(parseManaCost('{B/R}{B/R}')).toEqual([
      { kind: 'hybrid', options: ['B', 'R'] },
      { kind: 'hybrid', options: ['B', 'R'] },
    ]);
  });

  it('reads "{2/W}" as a hybrid of generic 2 or white', () => {
    expect(parseManaCost('{2/W}')).toEqual([{ kind: 'hybrid', options: [2, 'W'] }]);
  });

  it('reads colorless as an option of a hybrid', () => {
    expect(parseManaCost('{C/W}')).toEqual([{ kind: 'hybrid', options: ['C', 'W'] }]);
  });

  it('reads braced single symbols', () => {
    expect(parseManaCost('{W}{U}{B}{R}{G}{C}')).toEqual([
      color('W'),
      color('U'),
      color('B'),
      color('R'),
      color('G'),
      { kind: 'colorless' },
    ]);
  });

  it('reads braced generic, including multi-digit', () => {
    expect(parseManaCost('{3}{W}')).toEqual([generic(3), color('W')]);
    expect(parseManaCost('{12}')).toEqual([generic(12)]);
  });

  it('reads "{S}" as snow', () => {
    expect(parseManaCost('2{S}{S}')).toEqual([generic(2), { kind: 'snow' }, { kind: 'snow' }]);
  });

  it('reads "{X}{X}R" as two x and R', () => {
    expect(parseManaCost('{X}{X}R')).toEqual([{ kind: 'x' }, { kind: 'x' }, color('R')]);
  });

  it('reads a colored Phyrexian "{W/P}" with its color', () => {
    expect(parseManaCost('{W/P}')).toEqual([{ kind: 'phyrexian', c: 'W' }]);
    expect(parseManaCost('{P/G}')).toEqual([{ kind: 'phyrexian', c: 'G' }]);
  });
});

describe('parseManaCost: mixed bare and braced notation', () => {
  it('reads "1WU{U/B}" as generic 1, W, U, hybrid U/B', () => {
    expect(parseManaCost('1WU{U/B}')).toEqual([
      generic(1),
      color('W'),
      color('U'),
      { kind: 'hybrid', options: ['U', 'B'] },
    ]);
  });

  it('reads "1{P}{P}{P}{P}{P}" as generic 1 plus five bare Phyrexian symbols (any color or 2 life)', () => {
    const phyrexian: CostSymbol = { kind: 'phyrexian' };
    expect(parseManaCost('1{P}{P}{P}{P}{P}')).toEqual([generic(1), phyrexian, phyrexian, phyrexian, phyrexian, phyrexian]);
    // The bare Phyrexian symbol carries no color at all, not even an undefined one.
    const [, first] = parseManaCost('1{P}') ?? [];
    expect(first).toStrictEqual({ kind: 'phyrexian' });
  });

  it('gives the same symbols whether a cost is written bare or braced', () => {
    expect(parseManaCost('1WU')).toEqual(parseManaCost('{1}{W}{U}'));
    expect(parseManaCost('8U')).toEqual(parseManaCost('{8}{U}'));
    expect(parseManaCost('XBGU')).toEqual(parseManaCost('{X}{B}{G}{U}'));
    expect(parseManaCost('5W{W/U}')).toEqual(parseManaCost('{5}{W}{W/U}'));
  });

  it('keeps generic parts apart when a braced group separates digits', () => {
    expect(parseManaCost('1{2}')).toEqual([generic(1), generic(2)]);
  });
});

describe('parseManaCost: empty and free costs', () => {
  it('reads "" as an empty cost', () => {
    expect(parseManaCost('')).toEqual([]);
  });

  it('reads "{0}" and a bare "0" as an empty cost', () => {
    expect(parseManaCost('{0}')).toEqual([]);
    expect(parseManaCost('0')).toEqual([]);
  });

  it('drops a zero generic inside a longer cost', () => {
    expect(parseManaCost('{0}{W}')).toEqual([color('W')]);
  });

  it('treats surrounding whitespace as an empty or trimmed cost', () => {
    expect(parseManaCost('  ')).toEqual([]);
    expect(parseManaCost(' 1W\n')).toEqual([generic(1), color('W')]);
  });
});

describe('parseManaCost: unrecognized input', () => {
  it('returns null for "{ZZZ}"', () => {
    expect(parseManaCost('{ZZZ}')).toBeNull();
  });

  it('returns null when only one token among valid ones is unrecognized', () => {
    expect(parseManaCost('1W{ZZZ}')).toBeNull();
    expect(parseManaCost('1WQ')).toBeNull();
    expect(parseManaCost('Q1W')).toBeNull();
  });

  it('returns null for malformed braces', () => {
    for (const bad of ['{', '}', '{W', 'W}', '{}', '{{W}}', '{W}}', '{ }', '{/}', '{W/}', '{/W}', '{W//U}']) {
      expect(parseManaCost(bad), bad).toBeNull();
    }
  });

  it('returns null for a stray slash and for stray punctuation', () => {
    for (const bad of ['W/', '/W', '1 W', '1-W', '1,W', '1.5', '-1', '1W!']) {
      expect(parseManaCost(bad), bad).toBeNull();
    }
  });

  it('returns null for lowercase symbols and for symbols the type cannot hold', () => {
    for (const bad of ['1w', '{w}', '{x}', '{Y}', '{Z}', '{P/P}', '{W/U/P/P}', '{P/X}', '{P/}', '{W/U/}', '{E}', '{T}', '{Q}']) {
      expect(parseManaCost(bad), bad).toBeNull();
    }
  });

  it('returns null rather than a wrong number for an unsafe integer', () => {
    expect(parseManaCost('99999999999999999999')).toBeNull();
  });

  it('never throws, whatever it is given', () => {
    for (const weird of ['\u0000', '{'.repeat(1000), '}'.repeat(1000), '{W/'.repeat(500), '１２', 'é', '\u{1F600}', '{\n}']) {
      expect(() => parseManaCost(weird), weird.slice(0, 10)).not.toThrow();
    }
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('parseManaCost: real Cockatrice data (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const customCards = () => {
    const folder = join(dir, 'customsets');
    const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.toLowerCase().endsWith('.xml')).sort() : [];
    return files.flatMap((file) => parseCardDatabase(readFileSync(join(folder, file), 'utf8')).map((card) => ({ file, card })));
  };
  /** Every cost written on a card; a split or double-faced card writes one per half. */
  const costsOf = (manaCost: string) => manaCost.split(' // ').filter((half) => half.trim() !== '');

  it('parses every non-empty custom-set manaCost', (ctx) => {
    const cards = customCards();
    if (cards.length === 0) return ctx.skip();
    const unparsed = cards
      .filter(({ card }) => costsOf(card.manaCost).some((half) => parseManaCost(half) === null))
      .map(({ file, card }) => `${file}: ${card.name}: ${card.manaCost}`);
    expect(unparsed).toEqual([]);
  });

  it('finds mana costs to parse in the custom sets', (ctx) => {
    const cards = customCards();
    if (cards.length === 0) return ctx.skip();
    expect(cards.filter(({ card }) => card.manaCost !== '').length).toBeGreaterThan(0);
  });

  it('parses nearly every real-card cost, and lists the rest', (ctx) => {
    const file = join(dir, 'cards.xml');
    if (!existsSync(file)) return ctx.skip();
    const unparsed = new Map<string, string>();
    let total = 0;
    for (const card of parseCardDatabase(readFileSync(file, 'utf8'))) {
      for (const half of costsOf(card.manaCost)) {
        total++;
        if (parseManaCost(half) === null && !unparsed.has(half)) unparsed.set(half, card.name);
      }
    }
    // What is left is joke-set symbols and the like: those cards show "check manually".
    if (unparsed.size > 0) {
      console.warn(`${unparsed.size} real-card cost form(s) do not parse (the card shows "check manually"): ${[...unparsed].map(([cost, name]) => `${cost} (${name})`).join('; ')}`);
    }
    expect(total).toBeGreaterThan(0);
    expect(unparsed.size / total).toBeLessThan(0.001);
  }, 120_000);
});
