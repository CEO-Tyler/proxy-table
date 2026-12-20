import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { parseManaCost, type CostSymbol } from './manaCost.js';

const generic = (n: number): CostSymbol => ({ kind: 'generic', n });
const color = (c: 'W' | 'U' | 'B' | 'R' | 'G'): CostSymbol => ({ kind: 'color', c });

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

  it('returns null for slash notation outside braces and for stray punctuation', () => {
    for (const bad of ['W/U', '1 W', '1-W', '1,W', '1.5', '-1', '1W!']) {
      expect(parseManaCost(bad), bad).toBeNull();
    }
  });

  it('returns null for lowercase symbols and for symbols the type cannot hold', () => {
    for (const bad of ['1w', '{w}', '{x}', '{Y}', '{Z}', '{C/P}', '{W/U/P}', '{P/P}', '{E}', '{T}', '{Q}']) {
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

describe.skipIf(!cockatriceDir)('parseManaCost: real Cockatrice custom sets (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';

  for (const set of ['Tupelo', 'Maple', 'Aspen']) {
    it(`parses every non-empty ${set} manaCost`, () => {
      const cards = parseCardDatabase(readFileSync(join(dir, 'customsets', `${set}.xml`), 'utf8'));
      const unparsed = cards
        .filter((card) => card.manaCost !== '' && parseManaCost(card.manaCost) === null)
        .map((card) => `${card.name}: ${card.manaCost}`);
      expect(unparsed).toEqual([]);
    });
  }

  it('finds mana costs to parse in the custom sets', () => {
    let nonEmpty = 0;
    for (const set of ['Tupelo', 'Maple', 'Aspen']) {
      const cards = parseCardDatabase(readFileSync(join(dir, 'customsets', `${set}.xml`), 'utf8'));
      nonEmpty += cards.filter((card) => card.manaCost !== '').length;
    }
    expect(nonEmpty).toBeGreaterThan(0);
  });
});
