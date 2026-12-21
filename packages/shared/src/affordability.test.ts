import { describe, expect, it } from 'vitest';
import { type CastVerdict, evaluateCast } from './affordability.js';
import { type CostSymbol, parseManaCost } from './manaCost.js';
import type { SourceProfile } from './manaSources.js';
import { NONE, UNKNOWN, known } from './testkit.js';

function cost(raw: string): CostSymbol[] {
  const parsed = parseManaCost(raw);
  if (parsed === null) throw new Error(`test cost does not parse: ${raw}`);
  return parsed;
}

/** One source per word: W = Plains-like, "W|U" = a choice, "GG" = two mana in one tap, "C!" = {C} plus an unreadable ability, ? = unknown, - = makes no mana. */
function sources(words: string): SourceProfile[] {
  return words.split(' ').filter(Boolean).map((w) => {
    if (w === '?') return UNKNOWN;
    if (w === '-') return NONE;
    if (w === 'C!') return { kind: 'known', choices: [['C']], partial: true };
    return known(...w.split('|').map((choice) => choice.split('')));
  });
}

/** Expected verdicts: a status, or "ok", "ok life 2", "ok x3", "ok life 2 x3". */
function verdict(want: string): CastVerdict {
  const m = /^ok(?: life (\d+))?(?: x(\d+))?$/.exec(want);
  if (!m) return { status: want } as CastVerdict;
  return { status: 'castable', lifeCost: Number(m[1] ?? 0), ...(m[2] ? { maxX: Number(m[2]) } : {}) };
}

type Row = [cost: string, sources: string, want: string, opts?: { life?: number; tax?: number }];

const GROUPS: Record<string, Row[]> = {
  basics: [
    ['1W', 'W U', 'ok'],
    ['WW', 'W U', 'short-colors'], // enough mana, wrong colors
    ['3', 'W U', 'short-mana'],
    ['1', '', 'short-mana'],
    ['', '', 'ok'], // a free spell needs nothing
    ['{0}', '', 'ok'],
    ['W', '- - W', 'ok'],
    ['W', '- -', 'short-mana'],
    ['WUBRG', 'W U B R G', 'ok'],
    ['WUBRR', 'W U B R G', 'short-colors'],
  ],
  'colorless and generic': [
    ['3', 'W U C', 'ok'],
    ['C', 'W', 'short-colors'],
    ['C', 'W C', 'ok'],
    ['CC', 'C G', 'short-colors'],
    ['W', 'C', 'short-colors'],
  ],
  'sources that choose': [
    ...['W', 'U', 'B', 'R', 'G'].map((c): Row => [c, 'W|U|B|R|G', 'ok']),
    ['WU', 'W|U|B|R|G', 'short-mana'], // one choice per tap
    ['WU', 'W|U|B|R|G W|U|B|R|G', 'ok'],
    ['GG', 'GG', 'ok'],
    ['GGG', 'GG', 'short-mana'],
    ['GGG', 'GG G', 'ok'],
    ['2', 'GG', 'ok'],
    ['WU', 'W|U W|U', 'ok'], // backtracking: the first dual must be W
    ['WUB', 'W|U U|B B', 'ok'],
    ['WWB', 'W|U U|B B', 'short-colors'],
    ['WU', 'W|U', 'short-mana'], // a source is not counted twice
  ],
  'hybrid costs': [
    ['{U/B}', 'B', 'ok'],
    ['{U/B}', 'U', 'ok'],
    ['{U/B}', 'W', 'short-colors'],
    ['{B/R}{B/R}', 'B R', 'ok'],
    ['{B/R}{B/R}', 'B B', 'ok'],
    ['{B/R}{B/R}', 'B G', 'short-colors'],
    ['{2/W}', 'W', 'ok'],
    ['{2/W}', 'U U', 'ok'],
    ['{2/W}', 'U', 'short-colors'], // one Island is enough mana for the cheaper option but not its color
    ['{2/W}', '', 'short-mana'],
    ['{2/W}{2/W}', 'W U U', 'ok'],
    ['{W/U}{W}', 'W U', 'ok'], // the Plains pays {W}, the Island the hybrid
    ['{W/U}{W}', 'U B', 'short-colors'],
    ['{C/W}', 'C', 'ok'],
    ['{C/W}', 'W', 'ok'],
  ],
  snow: [
    ['SS', 'U R', 'ok'], // {S} is generic
    ['SS', 'U', 'short-mana'],
  ],
  'Phyrexian mana': [
    ['{P}', '', 'ok life 2', { life: 2 }], // exactly all its life
    ['{P}', '', 'ok life 2'],
    ['{P}', '', 'short-mana', { life: 1 }],
    ['{P}', '', 'short-mana', { life: 0 }],
    ['{P}', 'U', 'ok'], // mana before life
    ['{W/P}', 'W', 'ok'],
    ['{W/P}', 'U', 'ok life 2'],
    ['{G/W/P}', 'G', 'ok'],
    ['{G/W/P}', 'W', 'ok'],
    ['{G/W/P}', 'U', 'ok life 2'],
    ['{G/W/P}', 'U', 'short-colors', { life: 1 }],
    ['{G/W/P}', '', 'short-mana', { life: 1 }],
    ['{2/P}', 'U B', 'ok'],
    ['{2/P}', 'U', 'ok life 2'],
    ['{C/P}', 'C', 'ok'],
    ['{C/P}', 'W', 'ok life 2'],
    ['1G{G/W/P}W', 'G G W U', 'ok'], // the hybrid takes the spare green, or life
    ['1G{G/W/P}W', 'G W U', 'ok life 2'],
    ['{P}{P}{P}', 'U', 'ok life 4'], // life only for what mana cannot cover
    ['{P}{P}{P}', 'U U', 'ok life 2'],
    ['{P}{P}{P}', 'U U U', 'ok'],
    ['{P}{P}{P}', 'U', 'short-mana', { life: 3 }],
    ['{P}{P}{P}', 'U', 'ok life 4', { life: 4 }],
    ['1{P}{P}{P}{P}{P}', 'R', 'ok life 10'], // life cannot pay the generic {1}, the land does
    ['1{P}{P}{P}{P}{P}', 'R R', 'ok life 8'],
    ['{W/P}{W/P}', 'W', 'ok life 2'],
    ['3{W/P}', 'C C C', 'ok life 2'],
    ['W{W/P}{W/P}', 'U U', 'short-colors'], // life cannot supply the one real W
  ],
  'X costs': [
    ['{X}{R}', 'R R R R', 'ok x3'],
    ['{X}{R}', 'R', 'ok x0'],
    ['{X}{X}{R}', 'R R R R R', 'ok x2'], // spare mana divided by the number of X symbols
    ['X', 'W U B', 'ok x3'],
    ['{X}{G}', 'GG', 'ok x1'], // a multi-mana choice counts in full
    ['{X}{R}', 'W W', 'short-colors'],
    ['R', 'R R', 'ok'], // no maxX without an X
  ],
  'commander tax (extraGeneric)': [
    ['W', 'W W W', 'ok', { tax: 2 }],
    ['W', 'W W', 'short-mana', { tax: 2 }],
    ['1W', 'W W W W', 'ok', { tax: 2 }],
    ['1W', 'W W W', 'short-mana', { tax: 2 }],
    ['W', 'U U U', 'short-colors', { tax: 2 }], // the tax is generic, colors stay strict
    ['W', 'W', 'ok', { tax: 0 }],
    ['{X}', 'W W W W', 'ok x3', { tax: 1 }],
  ],
  'life of zero or less is no life to spend, not "cannot tell"': [0, -1, -20].flatMap((life): Row[] => [
    ['1W', 'W U', 'ok', { life }],
    ['3', 'W', 'short-mana', { life }],
    ['WW', 'W U', 'short-colors', { life }],
    ['{P}', '', 'short-mana', { life }],
    ['{P}', 'W', 'ok', { life }],
  ]),
  'a source with an ability it could not read (partial): check, not a missing color': [
    ['1', 'C! W', 'ok'],
    ['WW', 'C! W', 'check'],
    ['3', 'C!', 'check'],
    ['WW', 'C W', 'short-colors'],
  ],
  'unknown sources: check, never a shortfall': [
    ['1W', 'W ?', 'check'],
    ['WU', 'W ?', 'check'],
    ['WW', 'U ?', 'check'], // an unknown source can be a land that makes {W}{W}
    ['4', 'G ?', 'check'],
    ['3', 'W ?', 'check'],
    ['9', 'W ?', 'check'], // no amount of mana is ruled out
    ['3', 'W ? ?', 'check'],
    ['WW', 'U ? ?', 'check'],
    ['C', '?', 'check'],
    ['1W', 'W U ?', 'ok'], // known sources already pay
    ['{P}', '?', 'ok life 2'],
    ['{X}{R}', 'R R ?', 'ok x1'], // unknown sources stay out of maxX
    ['WW', 'U', 'short-mana'], // the same costs without the unknown source
    ['WW', 'U U', 'short-colors'],
    ['4', 'G', 'short-mana'],
  ],
};

describe.each(Object.entries(GROUPS))('evaluateCast: %s', (_group, rows) => {
  it.each(rows.map((r) => [`${r[0] || '(free)'} with [${r[1]}] -> ${r[2]}${r[3] ? ` ${JSON.stringify(r[3])}` : ''}`, r] as const))(
    '%s',
    (_title, [raw, words, want, opts]) => {
      const got = evaluateCast({ cost: cost(raw), sources: sources(words), life: opts?.life ?? 20, extraGeneric: opts?.tax });
      expect(got).toStrictEqual(verdict(want));
    },
  );
});

describe('evaluateCast: other inputs', () => {
  it('answers check for an unparseable cost', () => {
    expect(evaluateCast({ cost: null, sources: sources('W'), life: 20 })).toEqual({ status: 'check' });
    expect(evaluateCast({ cost: null, sources: [], life: 20 })).toEqual({ status: 'check' });
  });

  it('does not depend on the order of the sources', () => {
    const list = sources('U W|B G RR W');
    for (const raw of ['WWRR', 'UBGR', 'WWW', 'GG1', 'RRRR', '{W/B}{G/U}']) {
      const forward = evaluateCast({ cost: cost(raw), sources: list, life: 20 });
      expect(evaluateCast({ cost: cost(raw), sources: [...list].reverse(), life: 20 }), raw).toEqual(forward);
    }
  });

  it('copes with a huge generic cost without exploding', () => {
    expect(evaluateCast({ cost: cost('99999999'), sources: sources('W U'), life: 20 })).toEqual({ status: 'short-mana' });
  });

  it('does not change its inputs', () => {
    const c = cost('1{W/U}{P}');
    const list = sources('W W|U');
    const before = JSON.stringify([c, list]);
    evaluateCast({ cost: c, sources: list, life: 20 });
    expect(JSON.stringify([c, list])).toBe(before);
  });
});

describe('evaluateCast: performance', () => {
  /** Best of a few runs, so one slow tick (GC, a cold JIT) does not fail the test. */
  function bestOf(runs: number, fn: () => void): number {
    let best = Infinity;
    for (let i = 0; i < runs; i++) {
      const start = performance.now();
      fn();
      best = Math.min(best, performance.now() - start);
    }
    return best;
  }
  const any = (n: number): string => Array(n).fill('W|U|B|R|G').join(' ');

  it.each([
    ['40 any-color sources against 10 symbols', '{W}{W}{U}{U}{B}{B}{R}{R}{G}{G}', any(40), 'castable'],
    ['an unpayable cost, so every combination is explored ({C} is never made)', '{W}{W}{U}{U}{B}{B}{R}{R}{G}{C}', any(40), 'short-colors'],
    ['hybrids, Phyrexian mana and X together', '{X}{W/U}{B/R}{G/W}{U/B}{R/G}{W/P}{U/P}{2/B}{C}', `${any(20)} ${Array(10).fill('W|U').join(' ')} C`, 'castable'],
  ])('answers %s without trying every combination', (_name, raw, words, status) => {
    const run = (): CastVerdict => evaluateCast({ cost: cost(raw), sources: sources(words), life: 20 });
    expect(run().status).toBe(status);
    // A few ms alone. The bound only catches the search going exponential, not a busy machine.
    expect(bestOf(5, run)).toBeLessThan(1000);
  });
});

describe('evaluateCast: agrees with an exhaustive search', () => {
  // A deliberately naive reference: try every way each source can tap, then every way to pay each symbol.
  type Pool = Record<string, number>;

  function bruteForce(
    symbols: CostSymbol[],
    sources: SourceProfile[],
    life: number,
    extraGeneric: number,
  ): { lifeCost: number; spare: number } | null {
    const lands = sources.flatMap((s) => (s.kind === 'known' && s.choices.length > 0 ? [s.choices] : []));
    let best: { lifeCost: number; spare: number } | null = null;

    const consider = (lifeCost: number, spare: number): void => {
      if (best === null || lifeCost < best.lifeCost || (lifeCost === best.lifeCost && spare > best.spare)) {
        best = { lifeCost, spare };
      }
    };

    const pay = (index: number, pool: Pool, generic: number, spent: number): void => {
      if (spent > life) return;
      if (index === symbols.length) {
        const total = Object.values(pool).reduce((a, b) => a + b, 0);
        if (total >= generic) consider(spent, total - generic);
        return;
      }
      const symbol = symbols[index];
      if (symbol === undefined) return;
      const withMana = (type: string): void => {
        if ((pool[type] ?? 0) > 0) pay(index + 1, { ...pool, [type]: (pool[type] ?? 0) - 1 }, generic, spent);
      };
      switch (symbol.kind) {
        case 'generic':
          pay(index + 1, pool, generic + symbol.n, spent);
          break;
        case 'snow':
          pay(index + 1, pool, generic + 1, spent);
          break;
        case 'x':
          pay(index + 1, pool, generic, spent);
          break;
        case 'color':
          withMana(symbol.c);
          break;
        case 'colorless':
          withMana('C');
          break;
        case 'hybrid':
          for (const option of symbol.options) {
            if (typeof option === 'number') pay(index + 1, pool, generic + option, spent);
            else withMana(option);
          }
          break;
        case 'phyrexian':
          if (symbol.c === undefined) pay(index + 1, pool, generic + 1, spent);
          else withMana(symbol.c);
          pay(index + 1, pool, generic, spent + 2);
          break;
      }
    };

    const tap = (index: number, pool: Pool): void => {
      if (index === lands.length) {
        pay(0, pool, extraGeneric, 0);
        return;
      }
      for (const choice of lands[index] ?? []) {
        const next = { ...pool };
        for (const mana of choice) next[mana] = (next[mana] ?? 0) + 1;
        tap(index + 1, next);
      }
    };
    tap(0, {});
    return best;
  }

  /** A small deterministic generator, so a failure can be reproduced from its seed. */
  function random(seed: number): () => number {
    let a = seed;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const COLORS = ['W', 'U', 'B', 'R', 'G'] as const;

  it('matches on 400 random small cases (castable, life paid, and spare mana for X)', () => {
    const rand = random(20260101);
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)] as T;
    const int = (lo: number, hi: number): number => lo + Math.floor(rand() * (hi - lo + 1));

    let payable = 0;
    let unpayable = 0;
    let paidLife = 0;
    for (let round = 0; round < 400; round++) {
      const sources: SourceProfile[] = Array.from({ length: int(0, 6) }, () => {
        const shape = int(0, 6);
        if (shape === 0) return NONE;
        if (shape === 1) return UNKNOWN;
        if (shape === 2) return known([pick(COLORS)], [pick(COLORS)]);
        if (shape === 3) return known([pick(COLORS), pick(COLORS)]);
        if (shape === 4) return known([pick(COLORS)], ['C']);
        return known([pick([...COLORS, 'C'])]);
      });
      const symbols: CostSymbol[] = Array.from({ length: int(0, 5) }, (): CostSymbol => {
        switch (int(0, 8)) {
          case 0:
            return { kind: 'generic', n: int(1, 3) };
          case 1:
            return { kind: 'colorless' };
          case 2:
            return { kind: 'hybrid', options: [pick(COLORS), pick(COLORS)] };
          case 3:
            return { kind: 'hybrid', options: [2, pick(COLORS)] };
          case 4:
            return { kind: 'phyrexian', c: pick(COLORS) };
          case 5:
            return { kind: 'phyrexian' };
          case 6:
            return { kind: 'snow' };
          case 7:
            return { kind: 'x' };
          default:
            return { kind: 'color', c: pick(COLORS) };
        }
      });
      const life = int(0, 6);
      const extraGeneric = int(0, 2);
      const xCount = symbols.filter((s) => s.kind === 'x').length;

      const expected = bruteForce(symbols, sources, life, extraGeneric);
      const verdict = evaluateCast({ cost: symbols, sources, life, extraGeneric });
      const label = `round ${round}: ${JSON.stringify({ symbols, sources, life, extraGeneric })}`;

      if (expected !== null) {
        payable++;
        if (expected.lifeCost > 0) paidLife++;
        const want: CastVerdict =
          xCount > 0
            ? { status: 'castable', lifeCost: expected.lifeCost, maxX: Math.floor(expected.spare / xCount) }
            : { status: 'castable', lifeCost: expected.lifeCost };
        expect(verdict, label).toEqual(want);
      } else {
        // Unpayable with the known sources: short-*, or check when unknown sources could rescue it.
        unpayable++;
        expect(verdict.status, label).not.toBe('castable');
        // An unknown source turns every shortfall into check; without one, check never appears.
        const hasUnknown = sources.some((s) => s.kind === 'unknown');
        expect(verdict.status === 'check', label).toBe(hasUnknown);
      }
    }
    // The generator must reach both sides and the life path, or the comparison proves little.
    expect(payable).toBeGreaterThan(80);
    expect(unpayable).toBeGreaterThan(80);
    expect(paidLife).toBeGreaterThan(20);
  });
});
