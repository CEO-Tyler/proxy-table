import { describe, expect, it } from 'vitest';
import { type CastVerdict, evaluateCast } from './affordability.js';
import { type CostSymbol, parseManaCost } from './manaCost.js';
import type { ManaChoice, SourceProfile } from './manaSources.js';

/** A cost written the way the card database writes it. */
function cost(raw: string): CostSymbol[] {
  const parsed = parseManaCost(raw);
  if (parsed === null) throw new Error(`test cost does not parse: ${raw}`);
  return parsed;
}

function known(...choices: string[][]): SourceProfile {
  return { kind: 'known', choices: choices as ManaChoice[] };
}

const plains = known(['W']);
const island = known(['U']);
const swamp = known(['B']);
const mountain = known(['R']);
const forest = known(['G']);
const wastes = known(['C']);
const anyColor = known(['W'], ['U'], ['B'], ['R'], ['G']);
const unknown: SourceProfile = { kind: 'unknown' };
const none: SourceProfile = { kind: 'none' };

const castable = (lifeCost = 0): CastVerdict => ({ status: 'castable', lifeCost });

describe('evaluateCast: life below zero', () => {
  it('treats a life total of zero or less as no life to spend, not as "cannot tell"', () => {
    for (const life of [0, -1, -20]) {
      expect(evaluateCast({ cost: cost('1W'), sources: [plains, island], life }), `life ${life}`).toEqual(castable());
      expect(evaluateCast({ cost: cost('3'), sources: [plains], life }), `life ${life}`).toEqual({ status: 'short-mana' });
      expect(evaluateCast({ cost: cost('WW'), sources: [plains, island], life }), `life ${life}`).toEqual({ status: 'short-colors' });
      expect(evaluateCast({ cost: cost('{P}'), sources: [], life }), `life ${life}`).toEqual({ status: 'short-mana' });
      expect(evaluateCast({ cost: cost('{P}'), sources: [plains], life }), `life ${life}`).toEqual(castable());
    }
  });
});

describe('evaluateCast: a source with another ability it could not read (partial)', () => {
  const mysticGate: SourceProfile = { kind: 'known', choices: [['C']], partial: true };

  it('still casts what its known mana pays for', () => {
    expect(evaluateCast({ cost: cost('1'), sources: [mysticGate, plains], life: 20 })).toEqual(castable());
  });

  it('is check, not a missing color, when the known mana is not enough', () => {
    expect(evaluateCast({ cost: cost('WW'), sources: [mysticGate, plains], life: 20 })).toEqual({ status: 'check' });
    expect(evaluateCast({ cost: cost('3'), sources: [mysticGate], life: 20 })).toEqual({ status: 'check' });
  });

  it('is a plain shortfall again without it', () => {
    expect(evaluateCast({ cost: cost('WW'), sources: [wastes, plains], life: 20 })).toEqual({ status: 'short-colors' });
  });
});

describe('evaluateCast: basics', () => {
  it('casts {1}{W} with a Plains and an Island', () => {
    expect(evaluateCast({ cost: cost('1W'), sources: [plains, island], life: 20 })).toEqual(castable());
  });

  it('is short-colors for {W}{W} with a Plains and an Island: enough mana, wrong colors', () => {
    expect(evaluateCast({ cost: cost('WW'), sources: [plains, island], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('is short-mana for {3} with two lands', () => {
    expect(evaluateCast({ cost: cost('3'), sources: [plains, island], life: 20 })).toEqual({
      status: 'short-mana',
    });
  });

  it('is short-mana with no sources at all', () => {
    expect(evaluateCast({ cost: cost('1'), sources: [], life: 20 })).toEqual({ status: 'short-mana' });
  });

  it('casts a free spell (empty cost) with nothing on the table', () => {
    expect(evaluateCast({ cost: cost(''), sources: [], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{0}'), sources: [], life: 20 })).toEqual(castable());
  });

  it('ignores sources that make no mana', () => {
    expect(evaluateCast({ cost: cost('W'), sources: [none, none, plains], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('W'), sources: [none, none], life: 20 })).toEqual({
      status: 'short-mana',
    });
  });

  it('uses all five colors, each only for itself', () => {
    const lands = [plains, island, swamp, mountain, forest];
    expect(evaluateCast({ cost: cost('WUBRG'), sources: lands, life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('WUBRR'), sources: lands, life: 20 })).toEqual({
      status: 'short-colors',
    });
  });
});

describe('evaluateCast: colored and colorless mana', () => {
  it('lets generic cost be paid by any mana, colored or not', () => {
    expect(evaluateCast({ cost: cost('3'), sources: [plains, island, wastes], life: 20 })).toEqual(castable());
  });

  it('needs real colorless mana for {C}: colored mana does not pay it', () => {
    expect(evaluateCast({ cost: cost('C'), sources: [plains], life: 20 })).toEqual({ status: 'short-colors' });
    expect(evaluateCast({ cost: cost('C'), sources: [plains, wastes], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('CC'), sources: [wastes, forest], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('keeps colorless mana out of colored costs', () => {
    expect(evaluateCast({ cost: cost('W'), sources: [wastes], life: 20 })).toEqual({ status: 'short-colors' });
  });
});

describe('evaluateCast: sources that choose', () => {
  it('lets an any-color source pay any single color', () => {
    for (const c of ['W', 'U', 'B', 'R', 'G']) {
      expect(evaluateCast({ cost: cost(c), sources: [anyColor], life: 20 })).toEqual(castable());
    }
  });

  it('lets a source pick only one choice per tap', () => {
    expect(evaluateCast({ cost: cost('WU'), sources: [anyColor], life: 20 })).toEqual({ status: 'short-mana' });
    expect(evaluateCast({ cost: cost('WU'), sources: [anyColor, anyColor], life: 20 })).toEqual(castable());
  });

  it('lets a source whose choice makes two mana pay {G}{G}', () => {
    expect(evaluateCast({ cost: cost('GG'), sources: [known(['G', 'G'])], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('GGG'), sources: [known(['G', 'G'])], life: 20 })).toEqual({
      status: 'short-mana',
    });
    expect(evaluateCast({ cost: cost('GGG'), sources: [known(['G', 'G']), forest], life: 20 })).toEqual(
      castable(),
    );
  });

  it('spends a two-mana choice on generic cost too', () => {
    expect(evaluateCast({ cost: cost('2'), sources: [known(['G', 'G'])], life: 20 })).toEqual(castable());
  });

  it('assigns dual lands so that every color is covered (backtracking)', () => {
    const wu = known(['W'], ['U']);
    const ub = known(['U'], ['B']);
    // The first dual must be W and the second U, even though both could make U.
    expect(evaluateCast({ cost: cost('WU'), sources: [wu, wu], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('WUB'), sources: [wu, ub, swamp], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('WWB'), sources: [wu, ub, swamp], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('keeps a source from being counted twice', () => {
    const wu = known(['W'], ['U']);
    expect(evaluateCast({ cost: cost('WU'), sources: [wu], life: 20 })).toEqual({ status: 'short-mana' });
  });
});

describe('evaluateCast: hybrid costs', () => {
  it('pays {U/B} with a Swamp, an Island, or either of two', () => {
    expect(evaluateCast({ cost: cost('{U/B}'), sources: [swamp], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{U/B}'), sources: [island], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{U/B}'), sources: [plains], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('pays {B/R}{B/R} with one of each, two of one, but not off-color lands', () => {
    expect(evaluateCast({ cost: cost('{B/R}{B/R}'), sources: [swamp, mountain], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{B/R}{B/R}'), sources: [swamp, swamp], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{B/R}{B/R}'), sources: [swamp, forest], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('pays a two-generic hybrid {2/W} with one W or two of anything', () => {
    expect(evaluateCast({ cost: cost('{2/W}'), sources: [plains], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{2/W}'), sources: [island, island], life: 20 })).toEqual(castable());
    // One Island is enough mana for the cheaper option, but not the right color for it.
    expect(evaluateCast({ cost: cost('{2/W}'), sources: [island], life: 20 })).toEqual({
      status: 'short-colors',
    });
    expect(evaluateCast({ cost: cost('{2/W}'), sources: [], life: 20 })).toEqual({ status: 'short-mana' });
  });

  it('lets {2/W}{2/W} mix: one paid with W, the other with two generic', () => {
    expect(
      evaluateCast({ cost: cost('{2/W}{2/W}'), sources: [plains, island, island], life: 20 }),
    ).toEqual(castable());
  });

  it('shares one source between hybrid and colored symbols correctly', () => {
    // {W/U}{W}: the Plains must pay {W}, the Island the hybrid.
    expect(evaluateCast({ cost: cost('{W/U}{W}'), sources: [plains, island], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{W/U}{W}'), sources: [island, swamp], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('reads a {C/W} hybrid as colorless or white', () => {
    expect(evaluateCast({ cost: cost('{C/W}'), sources: [wastes], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('{C/W}'), sources: [plains], life: 20 })).toEqual(castable());
  });
});

describe('evaluateCast: snow', () => {
  it('treats {S} as generic mana', () => {
    expect(evaluateCast({ cost: cost('SS'), sources: [island, mountain], life: 20 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('SS'), sources: [island], life: 20 })).toEqual({ status: 'short-mana' });
  });
});

describe('evaluateCast: Phyrexian mana', () => {
  it('pays a bare {P} with 2 life when there is no mana', () => {
    expect(evaluateCast({ cost: cost('{P}'), sources: [], life: 20 })).toEqual(castable(2));
  });

  it('is short-mana when the player cannot afford the 2 life', () => {
    expect(evaluateCast({ cost: cost('{P}'), sources: [], life: 1 })).toEqual({ status: 'short-mana' });
    expect(evaluateCast({ cost: cost('{P}'), sources: [], life: 0 })).toEqual({ status: 'short-mana' });
  });

  it('can pay exactly all of its life', () => {
    expect(evaluateCast({ cost: cost('{P}'), sources: [], life: 2 })).toEqual(castable(2));
  });

  it('prefers mana over life', () => {
    expect(evaluateCast({ cost: cost('{P}'), sources: [island], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: cost('{W/P}'), sources: [plains], life: 20 })).toEqual(castable(0));
  });

  it('pays {G/W/P} with green or white mana, else 2 life', () => {
    const symbol = cost('{G/W/P}');
    expect(evaluateCast({ cost: symbol, sources: [forest], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: symbol, sources: [plains], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: symbol, sources: [island], life: 20 })).toEqual(castable(2));
    expect(evaluateCast({ cost: symbol, sources: [island], life: 1 })).toEqual({ status: 'short-colors' });
    expect(evaluateCast({ cost: symbol, sources: [], life: 1 })).toEqual({ status: 'short-mana' });
  });

  it('pays {2/P} with two mana of any kind, else 2 life', () => {
    const symbol = cost('{2/P}');
    expect(evaluateCast({ cost: symbol, sources: [island, swamp], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: symbol, sources: [island], life: 20 })).toEqual(castable(2));
  });

  it('pays {C/P} with colorless mana only, else 2 life', () => {
    const symbol = cost('{C/P}');
    expect(evaluateCast({ cost: symbol, sources: [wastes], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: symbol, sources: [plains], life: 20 })).toEqual(castable(2));
  });

  it('pays the real shape 1G{G/W/P}W: the hybrid takes the spare green, or life', () => {
    const real = cost('1G{G/W/P}W');
    expect(evaluateCast({ cost: real, sources: [forest, forest, plains, island], life: 20 })).toEqual(castable(0));
    expect(evaluateCast({ cost: real, sources: [forest, plains, island], life: 20 })).toEqual(castable(2));
  });

  it('pays {W/P} with life when it has no white mana, even with other mana around', () => {
    expect(evaluateCast({ cost: cost('{W/P}'), sources: [island], life: 20 })).toEqual(castable(2));
  });

  it('uses life only for the symbols mana cannot cover', () => {
    expect(evaluateCast({ cost: cost('{P}{P}{P}'), sources: [island], life: 20 })).toEqual(castable(4));
    expect(evaluateCast({ cost: cost('{P}{P}{P}'), sources: [island, island], life: 20 })).toEqual(castable(2));
    expect(evaluateCast({ cost: cost('{P}{P}{P}'), sources: [island, island, island], life: 20 })).toEqual(
      castable(0),
    );
  });

  it('reports short-mana when life runs out before the mana does', () => {
    expect(evaluateCast({ cost: cost('{P}{P}{P}'), sources: [island], life: 3 })).toEqual({
      status: 'short-mana',
    });
    expect(evaluateCast({ cost: cost('{P}{P}{P}'), sources: [island], life: 4 })).toEqual(castable(4));
  });

  it('pays the real card shape 1{P}{P}{P}{P}{P} with the one land on the generic and life for the rest', () => {
    // Life cannot pay the generic {1}, so the Mountain goes there and all five {P} cost 2 life each.
    expect(evaluateCast({ cost: cost('1{P}{P}{P}{P}{P}'), sources: [mountain], life: 20 })).toEqual(
      castable(10),
    );
    expect(evaluateCast({ cost: cost('1{P}{P}{P}{P}{P}'), sources: [mountain, mountain], life: 20 })).toEqual(
      castable(8),
    );
  });

  it('mixes mana and life across colored Phyrexian symbols', () => {
    // {W/P}{W/P}: one W from the Plains, the other paid with 2 life.
    expect(evaluateCast({ cost: cost('{W/P}{W/P}'), sources: [plains], life: 20 })).toEqual(castable(2));
  });

  it('lets life stand in for a missing color, leaving the rest to mana', () => {
    expect(evaluateCast({ cost: cost('3{W/P}'), sources: [wastes, wastes, wastes], life: 20 })).toEqual(
      castable(2),
    );
  });

  it('is short-colors when life cannot cover a color gap', () => {
    // {W}{W/P}{W/P}: one real W needed; Islands make the rest of the mana but not W.
    expect(evaluateCast({ cost: cost('W{W/P}{W/P}'), sources: [island, island], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });
});

describe('evaluateCast: X costs', () => {
  it('reports the largest X: {X}{R} with four Mountains', () => {
    expect(evaluateCast({ cost: cost('{X}{R}'), sources: [mountain, mountain, mountain, mountain], life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 3,
    });
  });

  it('reports maxX 0 when only the rest of the cost is affordable', () => {
    expect(evaluateCast({ cost: cost('{X}{R}'), sources: [mountain], life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 0,
    });
  });

  it('divides the spare mana by the number of X symbols', () => {
    const five = [mountain, mountain, mountain, mountain, mountain];
    expect(evaluateCast({ cost: cost('{X}{X}{R}'), sources: five, life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 2,
    });
  });

  it('counts mana of any color toward X', () => {
    expect(evaluateCast({ cost: cost('X'), sources: [plains, island, swamp], life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 3,
    });
  });

  it('counts all the mana of a multi-mana choice toward X', () => {
    expect(evaluateCast({ cost: cost('{X}{G}'), sources: [known(['G', 'G'])], life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 1,
    });
  });

  it('keeps the rest of the cost unpaid-for when X is zero: not castable without the colors', () => {
    expect(evaluateCast({ cost: cost('{X}{R}'), sources: [plains, plains], life: 20 })).toEqual({
      status: 'short-colors',
    });
  });

  it('omits maxX when the cost has no X', () => {
    const verdict = evaluateCast({ cost: cost('R'), sources: [mountain, mountain], life: 20 });
    expect(verdict).toEqual({ status: 'castable', lifeCost: 0 });
    expect('maxX' in verdict).toBe(false);
  });
});

describe('evaluateCast: commander tax (extraGeneric)', () => {
  it('adds the tax to {W}: castable with three Plains, not with two', () => {
    expect(evaluateCast({ cost: cost('W'), sources: [plains, plains, plains], life: 20, extraGeneric: 2 })).toEqual(
      castable(),
    );
    expect(evaluateCast({ cost: cost('W'), sources: [plains, plains], life: 20, extraGeneric: 2 })).toEqual({
      status: 'short-mana',
    });
  });

  it('adds the tax to {1}{W}: four mana in all, so four Plains pay and three do not', () => {
    const plainsList = (n: number): SourceProfile[] => Array.from({ length: n }, () => plains);
    expect(evaluateCast({ cost: cost('1W'), sources: plainsList(4), life: 20, extraGeneric: 2 })).toEqual(castable());
    expect(evaluateCast({ cost: cost('1W'), sources: plainsList(3), life: 20, extraGeneric: 2 })).toEqual({
      status: 'short-mana',
    });
  });

  it('keeps colors strict while the tax is generic', () => {
    expect(evaluateCast({ cost: cost('W'), sources: [island, island, island], life: 20, extraGeneric: 2 })).toEqual({
      status: 'short-colors',
    });
  });

  it('treats an absent or zero tax as nothing', () => {
    expect(evaluateCast({ cost: cost('W'), sources: [plains], life: 20, extraGeneric: 0 })).toEqual(castable());
  });

  it('lets the tax take part in the X spare-mana count', () => {
    expect(
      evaluateCast({ cost: cost('{X}'), sources: [plains, plains, plains, plains], life: 20, extraGeneric: 1 }),
    ).toEqual({ status: 'castable', lifeCost: 0, maxX: 3 });
  });
});

describe('evaluateCast: unknown sources and unparseable costs', () => {
  it('answers check for an unparseable cost', () => {
    expect(evaluateCast({ cost: null, sources: [plains], life: 20 })).toEqual({ status: 'check' });
    expect(evaluateCast({ cost: null, sources: [], life: 20 })).toEqual({ status: 'check' });
  });

  it('answers check when the cost is unpayable but an unknown source might fix it', () => {
    expect(evaluateCast({ cost: cost('1W'), sources: [plains, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    expect(evaluateCast({ cost: cost('WU'), sources: [plains, unknown], life: 20 })).toEqual({
      status: 'check',
    });
  });

  it('answers check, never a shortfall, when an unknown source might make several mana', () => {
    // An unknown source can be anything, including a land that makes {W}{W} or {C}{C} in one tap.
    expect(evaluateCast({ cost: cost('WW'), sources: [island, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    expect(evaluateCast({ cost: cost('4'), sources: [forest, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    // The same costs without the unknown source are real shortfalls.
    expect(evaluateCast({ cost: cost('WW'), sources: [island], life: 20 })).toEqual({ status: 'short-mana' });
    expect(evaluateCast({ cost: cost('WW'), sources: [island, island], life: 20 })).toEqual({
      status: 'short-colors',
    });
    expect(evaluateCast({ cost: cost('4'), sources: [forest], life: 20 })).toEqual({ status: 'short-mana' });
  });

  it('answers castable, not check, when the known sources already pay', () => {
    expect(evaluateCast({ cost: cost('1W'), sources: [plains, island, unknown], life: 20 })).toEqual(castable());
  });

  it('answers check however far the known sources fall short', () => {
    // No amount of mana is ruled out for an unknown source, so even {9} is a check.
    expect(evaluateCast({ cost: cost('3'), sources: [plains, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    expect(evaluateCast({ cost: cost('9'), sources: [plains, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    expect(evaluateCast({ cost: cost('3'), sources: [plains], life: 20 })).toEqual({ status: 'short-mana' });
  });

  it('answers check with several unknown sources too', () => {
    expect(evaluateCast({ cost: cost('3'), sources: [plains, unknown, unknown], life: 20 })).toEqual({
      status: 'check',
    });
    expect(evaluateCast({ cost: cost('4'), sources: [plains, unknown, unknown], life: 20 })).toEqual({
      status: 'check',
    });
  });

  it('lets several unknown sources cover a color gap together', () => {
    expect(evaluateCast({ cost: cost('WW'), sources: [island, unknown, unknown], life: 20 })).toEqual({
      status: 'check',
    });
  });

  it('keeps unknown sources out of the maxX count', () => {
    expect(evaluateCast({ cost: cost('{X}{R}'), sources: [mountain, mountain, unknown], life: 20 })).toEqual({
      status: 'castable',
      lifeCost: 0,
      maxX: 1,
    });
  });

  it('answers check when only unknown sources could cover a {C} cost', () => {
    expect(evaluateCast({ cost: cost('C'), sources: [unknown], life: 20 })).toEqual({ status: 'check' });
  });

  it('answers normally, paying life, when the cost is payable without the unknown source', () => {
    expect(evaluateCast({ cost: cost('{P}'), sources: [unknown], life: 20 })).toEqual(castable(2));
  });
});

describe('evaluateCast: robustness', () => {
  it('does not depend on the order of the sources', () => {
    const sources = [island, known(['W'], ['B']), forest, known(['R', 'R']), plains];
    const reversed = [...sources].reverse();
    for (const raw of ['WWRR', 'UBGR', 'WWW', 'GG1', 'RRRR', '{W/B}{G/U}']) {
      const a = evaluateCast({ cost: cost(raw), sources, life: 20 });
      const b = evaluateCast({ cost: cost(raw), sources: reversed, life: 20 });
      expect(b).toEqual(a);
    }
  });

  it('copes with a huge generic cost without exploding', () => {
    expect(evaluateCast({ cost: cost('99999999'), sources: [plains, island], life: 20 })).toEqual({
      status: 'short-mana',
    });
  });

  it('does not change its inputs', () => {
    const c = cost('1{W/U}{P}');
    const sources = [plains, known(['W'], ['U'])];
    const costBefore = JSON.stringify(c);
    const sourcesBefore = JSON.stringify(sources);
    evaluateCast({ cost: c, sources, life: 20 });
    expect(JSON.stringify(c)).toBe(costBefore);
    expect(JSON.stringify(sources)).toBe(sourcesBefore);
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

  const forty = Array.from({ length: 40 }, () => anyColor);

  it('answers 40 any-color sources against a 10-symbol cost in under 50 ms', () => {
    const tenSymbols = cost('{W}{W}{U}{U}{B}{B}{R}{R}{G}{G}');
    expect(tenSymbols).toHaveLength(10);
    expect(evaluateCast({ cost: tenSymbols, sources: forty, life: 20 }).status).toBe('castable');
    const ms = bestOf(5, () => evaluateCast({ cost: tenSymbols, sources: forty, life: 20 }));
    expect(ms).toBeLessThan(50);
  });

  it('stays under 50 ms when the cost cannot be paid and every combination is explored', () => {
    // Any-color sources never make colorless mana, so {C} forces the full search.
    const impossible = cost('{W}{W}{U}{U}{B}{B}{R}{R}{G}{C}');
    expect(evaluateCast({ cost: impossible, sources: forty, life: 20 }).status).toBe('short-colors');
    const ms = bestOf(5, () => evaluateCast({ cost: impossible, sources: forty, life: 20 }));
    expect(ms).toBeLessThan(50);
  });

  it('stays under 50 ms with hybrids, Phyrexian mana and X in the mix', () => {
    const busy = cost('{X}{W/U}{B/R}{G/W}{U/B}{R/G}{W/P}{U/P}{2/B}{C}');
    const mixed = [...Array.from({ length: 20 }, () => anyColor), ...Array.from({ length: 10 }, () => known(['W'], ['U'])), wastes];
    expect(evaluateCast({ cost: busy, sources: mixed, life: 20 }).status).toBe('castable');
    const ms = bestOf(5, () => evaluateCast({ cost: busy, sources: mixed, life: 20 }));
    expect(ms).toBeLessThan(50);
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
        if (shape === 0) return none;
        if (shape === 1) return unknown;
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
