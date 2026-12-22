import { describe, expect, it } from 'vitest';
import type { KeywordId } from './ir.js';
import { STAGE1_KEYWORDS, STAGE4_KEYWORDS } from './ir.js';
import {
  cantAttack, damageSteps, evasionAllows, hasDeathtouch, hasLifelink, hasTrample, ignoresSummoningSickness, isIndestructible,
  KEYWORD_RULES, KEYWORDS, minBlockers, rulesOf, tapsToAttack,
} from './keywords.js';

describe('KEYWORD_RULES (CR 702)', () => {
  it('has a row for each Stage 1 keyword and none for Stage 4', () => {
    expect(Object.keys(KEYWORD_RULES).sort()).toStrictEqual([...STAGE1_KEYWORDS].sort());
    for (const id of STAGE4_KEYWORDS) expect(Object.hasOwn(KEYWORD_RULES, id)).toBe(false);
    for (const id of STAGE1_KEYWORDS) expect(KEYWORDS[id].stage).toBe(1);
  });

  it('ignores repeated instances and Stage 4 keywords', () => {
    expect(rulesOf(['flying', 'flying', 'hexproof'])).toHaveLength(1);
    expect(rulesOf([])).toStrictEqual([]);
  });
});

describe('evasion (CR 509.1b)', () => {
  it.each<[string, KeywordId[], KeywordId[], boolean]>([
    ['ground attacker, ground blocker', [], [], true],
    ['flying attacker, ground blocker', ['flying'], [], false],
    ['flying attacker, flying blocker', ['flying'], ['flying'], true],
    ['flying attacker, reach blocker', ['flying'], ['reach'], true],
    ['ground attacker, flying blocker', [], ['flying'], true],
    ['reach attacker, ground blocker', ['reach'], [], true],
    ['menace alone is not per-blocker evasion', ['menace'], [], true],
    ['flying and menace, reach blocker', ['flying', 'menace'], ['reach'], true],
  ])('%s', (_label, attacker, blocker, ok) => {
    expect(evasionAllows(attacker, blocker)).toBe(ok);
  });

  it.each<[KeywordId[], number]>([[[], 1], [['menace'], 2], [['menace', 'menace', 'flying'], 2]])('minBlockers(%j) = %i', (kws, n) => {
    expect(minBlockers(kws)).toBe(n);
  });
});

describe('attack rules and damage modifiers', () => {
  it.each<[string, (k: KeywordId[]) => boolean, KeywordId, boolean]>([
    ['defender cannot attack', cantAttack, 'defender', true],
    ['haste ignores summoning sickness', ignoresSummoningSickness, 'haste', true],
    ['vigilance does not tap', (k) => !tapsToAttack(k), 'vigilance', true],
    ['deathtouch', hasDeathtouch, 'deathtouch', true],
    ['lifelink', hasLifelink, 'lifelink', true],
    ['trample', hasTrample, 'trample', true],
    ['indestructible', isIndestructible, 'indestructible', true],
  ])('%s', (_label, test, kw, expected) => {
    expect(test([kw])).toBe(expected);
    expect(test([])).toBe(!expected);
  });

  it.each<[KeywordId[], { first: boolean; regular: boolean }]>([
    [[], { first: false, regular: true }],
    [['firstStrike'], { first: true, regular: false }],
    [['doubleStrike'], { first: true, regular: true }],
    [['firstStrike', 'doubleStrike'], { first: true, regular: true }],
  ])('damageSteps(%j)', (kws, steps) => {
    expect(damageSteps(kws)).toStrictEqual(steps);
  });
});
